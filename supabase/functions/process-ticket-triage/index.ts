import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@4.6.7";
import { triageAttemptsExhausted, triageRetryDelaySeconds } from "../_shared/triage-queue.ts";
import { shouldRequireHumanReview } from "../_shared/support-policy.ts";

const schema = z.object({
  category: z.enum(["Technical Support","Account & Login","Billing & Payments","Subscription","Bug Report","Feature Request","General Inquiry","Security Issue","Other"]),
  priority: z.enum(["Critical","High","Medium","Low"]),
  sentiment: z.enum(["Positive","Neutral","Negative","Frustrated","Angry"]),
  department: z.enum(["Technical Support","Billing Team","Account Support","Security Team","Product Team","General Support"]),
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().min(1).max(1000),
  summary: z.string().trim().min(1).max(500),
  draft_response: z.string().trim().min(1).max(4000),
  recommended_action: z.enum(["draft_for_agent_review","escalate_to_human","request_more_information"]),
  requires_human_review: z.boolean(),
  security_flag: z.boolean(),
  security_reason: z.string().max(500).nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10)
});
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-triage-worker-secret","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers:cors});
function equalSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", {headers:cors});
  if (request.method !== "POST") return json({error:"Method not allowed."},405);
  const expected = Deno.env.get("TRIAGE_WORKER_SECRET") ?? "";
  const supplied = request.headers.get("x-triage-worker-secret") ?? "";
  if (expected.length < 32 || !equalSecret(expected, supplied)) return json({error:"Unauthorized."},401);

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const agentUrl = Deno.env.get("RUST_AGENT_URL");
  const agentToken = Deno.env.get("RUST_AGENT_TOKEN");
  if (!url || !service || !agentUrl || !agentToken) return json({error:"Worker configuration is incomplete."},500);

  const db = createClient(url, service, {auth:{persistSession:false,autoRefreshToken:false}});
  const {data:jobs,error:claimError} = await db.rpc("claim_ticket_triage_jobs",{p_limit:2});
  if (claimError) return json({error:"Could not claim triage jobs."},500);

  let completed = 0, retried = 0, failed = 0;
  for (const job of jobs ?? []) {
    const {data:ticket,error:ticketError} = await db.from("tickets").select("id,subject,message,status").eq("id",job.ticket_id).maybeSingle();
    let failure = ticketError ? "ticket_lookup_failed" : "";
    if (!failure && !ticket) failure = "ticket_not_found";
    if (!failure && ticket && ticket.status !== "triage_pending") {
      await db.from("ticket_triage_jobs").update({status:"completed",locked_at:null,last_error:"ticket_status_changed_before_triage",updated_at:new Date().toISOString()}).eq("id",job.id);
      completed++;
      continue;
    }
    let result: z.infer<typeof schema> | null = null;
    if (!failure) {
      try {
        const target = new URL("/v1/triage",agentUrl);
        if (target.protocol !== "https:" && target.hostname !== "localhost" && target.hostname !== "127.0.0.1") throw new Error("invalid_agent_url");
        const response = await fetch(target, {
          method:"POST",
          headers:{"Content-Type":"application/json","Authorization":"Bearer "+agentToken},
          body:JSON.stringify({subject:ticket!.subject,message:ticket!.message}),
          signal:AbortSignal.timeout(45000)
        });
        if (!response.ok) throw new Error("agent_http_"+response.status);
        const parsed = schema.safeParse(await response.json());
        if (!parsed.success) throw new Error("invalid_agent_response");
        result = parsed.data;
      } catch (error) {
        failure = error instanceof Error && /^agent_http_/.test(error.message) ? error.message : "agent_request_failed";
      }
    }

    if (result) {
      const security = result.security_flag || result.category === "Security Issue";
      const human = shouldRequireHumanReview(result.confidence, result.requires_human_review, security, result.priority);
      const {data:updatedTicket,error:updateError} = await db.from("tickets").update({
        category: security ? "Security Issue" : result.category,
        priority: result.priority,
        sentiment: result.sentiment,
        department: security ? "Security Team" : result.department,
        confidence: result.confidence,
        ai_reason: result.reason,
        draft_response: result.draft_response,
        ai_action: security || result.priority === "Critical" ? "escalate_to_human" : result.recommended_action,
        status: human ? "awaiting_human_triage" : "awaiting_review",
        review_status: human ? "awaiting_human_triage" : "pending"
      }).eq("id",job.ticket_id).eq("status","triage_pending").select("id").maybeSingle();
      if (!updateError && !updatedTicket) {
        await db.from("ticket_triage_jobs").update({status:"completed",locked_at:null,last_error:"ticket_status_changed_during_triage",updated_at:new Date().toISOString()}).eq("id",job.id);
        completed++;
        continue;
      }
      if (!updateError) {
        await db.from("ticket_events").insert({ticket_id:job.ticket_id,event_type:"ai_triage_completed",details:{category:security?"Security Issue":result.category,priority:result.priority,confidence:result.confidence,requires_human_review:human,security_flag:security}});
        await db.from("ticket_triage_jobs").update({status:"completed",locked_at:null,last_error:null,updated_at:new Date().toISOString()}).eq("id",job.id);
        completed++;
        continue;
      }
      failure = "ticket_update_failed";
    }

    const exhausted = triageAttemptsExhausted(Number(job.attempts), Number(job.max_attempts));
    if (exhausted) {
      await db.from("ticket_triage_jobs").update({status:"failed",locked_at:null,last_error:failure || "triage_failed",updated_at:new Date().toISOString()}).eq("id",job.id);
      await db.from("tickets").update({status:"awaiting_human_triage",review_status:"awaiting_human_triage"}).eq("id",job.ticket_id).eq("status","triage_pending");
      await db.from("ticket_events").insert({ticket_id:job.ticket_id,event_type:"triage_failed",details:{reason:"retry_limit_reached"}});
      failed++;
    } else {
      const delaySeconds = triageRetryDelaySeconds(Number(job.attempts));
      await db.from("ticket_triage_jobs").update({status:"queued",locked_at:null,last_error:failure || "triage_failed",next_attempt_at:new Date(Date.now()+delaySeconds*1000).toISOString(),updated_at:new Date().toISOString()}).eq("id",job.id);
      retried++;
    }
  }
  return json({claimed:(jobs??[]).length,completed,retried,failed});
});
