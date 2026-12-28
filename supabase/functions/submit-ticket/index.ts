import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@4.6.7";
import { Ratelimit } from "npm:@upstash/ratelimit@1.1.2";
import { Redis } from "npm:@upstash/redis@1.41.1";
const ticketInputSchema=z.object({subject:z.string().trim().min(4).max(180),message:z.string().trim().min(10).max(10000)});
const corsHeaders = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
Deno.serve(async(request:Request)=>{
 if(request.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return json({error:"Server configuration is incomplete."},500);
 const authorization=request.headers.get("Authorization")??"",token=authorization.replace(/^Bearer\s+/i,"");
 if(!token||token===authorization)return json({error:"Sign in is required."},401);
 const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}}});
 const {data:authData,error:authError}=await authClient.auth.getUser(token);
 if(authError||!authData.user)return json({error:"Your session is invalid or expired."},401);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),user=authData.user;
 const {data:profile}=await admin.from("profiles").select("role").eq("id",user.id).maybeSingle();
 if(!profile)return json({error:"Your account profile is not ready."},403);
 let body:Record<string,unknown>;try{body=await request.json()}catch{return json({error:"Invalid JSON body."},400)}
 if(body.action==="create_ticket"){
  if(profile.role!=="customer")return json({error:"Only customer accounts can submit tickets."},403);
  const redisUrl=Deno.env.get("UPSTASH_REDIS_REST_URL"),redisToken=Deno.env.get("UPSTASH_REDIS_REST_TOKEN");
  if(redisUrl&&redisToken){
   try{
    const limiter=new Ratelimit({redis:new Redis({url:redisUrl,token:redisToken}),limiter:Ratelimit.slidingWindow(10,"1 m"),prefix:"acme:ticket-submit"});
    const limit=await limiter.limit(user.id);
    if(!limit.success)return json({error:"Too many ticket submissions. Please try again shortly."},429);
   }catch{return json({error:"Ticket protection is temporarily unavailable. Please retry shortly."},503)}
  }
  const parsed=ticketInputSchema.safeParse({subject:body.subject,message:body.message});
  if(!parsed.success)return json({error:"Enter a subject (4–180 characters) and message (10–10,000 characters)."},400);
  const {subject,message}=parsed.data;
  const idempotencyKey=typeof body.idempotency_key==="string"?body.idempotency_key:"";
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey))return json({error:"A valid idempotency key is required. Retry the same submission with the same key."},400);
  const {data:existing,error:lookupError}=await admin.from("tickets").select("*").eq("created_by",user.id).eq("idempotency_key",idempotencyKey).maybeSingle();
  if(lookupError)return json({error:"Ticket submission could not be checked safely. Please retry."},500);
  if(existing)return json({message:"This ticket was already submitted. It is queued for support.",ticket:existing},202);
  const {data:ticket,error:insertError}=await admin.from("tickets").insert({subject,message,customer_email:user.email??null,created_by:user.id,idempotency_key:idempotencyKey,status:"triage_pending",review_status:"pending"}).select("*").single();
  if(insertError||!ticket){
   const {data:duplicate}=await admin.from("tickets").select("*").eq("created_by",user.id).eq("idempotency_key",idempotencyKey).maybeSingle();
   if(duplicate)return json({message:"This ticket was already submitted. It is queued for support.",ticket:duplicate},202);
   return json({error:"Ticket could not be created."},500);
  }
  await admin.from("ticket_events").insert({ticket_id:ticket.id,actor_id:user.id,event_type:"ticket_created",details:{source:"customer_portal"}});
  const {error:jobError}=await admin.from("ticket_triage_jobs").insert({ticket_id:ticket.id,status:"queued"});
  if(jobError){
   await admin.from("tickets").update({status:"awaiting_human_triage",review_status:"awaiting_human_triage"}).eq("id",ticket.id);
   await admin.from("ticket_events").insert({ticket_id:ticket.id,event_type:"triage_queue_failed",details:{reason:"queue_insert_failed"}});
   return json({message:"Ticket saved. Automated triage could not be queued, so it has been sent for human review.",ticket},202);
  }
  return json({message:"Ticket submitted and queued for AI triage. A support agent will review the recommendation.",ticket},202);
 }
  const {data:ticket,error:insertError}=await admin.from("tickets").insert({subject,message,customer_email:user.email??null,created_by:user.id,status:"triage_pending",review_status:"pending"}).select("*").single();
  if(insertError||!ticket)return json({error:"Ticket could not be created."},500);
  await admin.from("ticket_events").insert({ticket_id:ticket.id,actor_id:user.id,event_type:"ticket_created",details:{source:"customer_portal"}});
  const agentUrl=Deno.env.get("RUST_AGENT_URL"),agentToken=Deno.env.get("RUST_AGENT_TOKEN");
  if(!agentUrl||!agentToken){
   await admin.from("tickets").update({status:"awaiting_human_triage",review_status:"awaiting_human_triage"}).eq("id",ticket.id);
   await admin.from("ticket_events").insert({ticket_id:ticket.id,event_type:"triage_not_configured",details:{message:"Ticket saved; Rust agent service is not configured."}});
   return json({message:"Ticket saved. It is waiting for support; the Rust AI agent is not configured yet.",ticket},202);
  }
  try{
   const response=await fetch(new URL("/v1/triage",agentUrl).toString(),{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+agentToken},
    body:JSON.stringify({subject,message}),
    signal:AbortSignal.timeout(120000)
   });
   const rawResult=await response.json().catch(()=>null);
   if(!response.ok||!rawResult){
    await admin.from("tickets").update({status:"awaiting_human_triage",review_status:"awaiting_human_triage"}).eq("id",ticket.id);
    await admin.from("ticket_events").insert({ticket_id:ticket.id,event_type:"triage_failed",details:{http_status:response.status}});
    return json({message:"Ticket saved, but Rust AI triage did not complete. Manual review is required.",ticket},202);
   }
   const parsedResult=triageResultSchema.safeParse(rawResult);
   if(!parsedResult.success){
    await admin.from("tickets").update({status:"awaiting_human_triage",review_status:"awaiting_human_triage"}).eq("id",ticket.id);
    await admin.from("ticket_events").insert({ticket_id:ticket.id,event_type:"triage_failed",details:{reason:"invalid_agent_response"}});
    return json({message:"Ticket saved, but the agent returned an invalid result. Manual review is required.",ticket},202);
   }
   const result=parsedResult.data;
   const securityFlag=result.security_flag||result.category==="Security Issue";
   const needsHumanReview=result.requires_human_review||securityFlag||result.priority==="Critical";
   const update={
    category:securityFlag?"Security Issue":result.category,
    priority:result.priority,
    sentiment:result.sentiment,
    department:securityFlag?"Security Team":result.department,
    confidence:result.confidence,
    ai_reason:result.reason,
    draft_response:result.draft_response,
    ai_action:securityFlag||result.priority==="Critical"?"escalate_to_human":result.recommended_action,
    status:needsHumanReview?"awaiting_human_triage":"awaiting_review",
    review_status:needsHumanReview?"awaiting_human_triage":"pending"
   };
   const {data:updated,error:updateError}=await admin.from("tickets").update(update).eq("id",ticket.id).select("*").single();
   if(updateError)throw updateError;
   await admin.from("ticket_events").insert({ticket_id:ticket.id,event_type:"ai_triage_completed",details:{category:update.category,priority:update.priority,confidence:update.confidence,action:update.ai_action,requires_human_review:needsHumanReview,security_flag:securityFlag}});
   return json({message:"Ticket submitted and Rust AI triage completed. A support agent will review the recommendation.",ticket:updated},201);
  }catch{
   await admin.from("tickets").update({status:"awaiting_human_triage",review_status:"awaiting_human_triage"}).eq("id",ticket.id);
   await admin.from("ticket_events").insert({ticket_id:ticket.id,event_type:"triage_failed",details:{message:"Rust agent request failed; manual triage required."}});
   return json({message:"Ticket saved, but the Rust agent is unavailable. Manual review is required.",ticket},202);
  }
 }
 if(body.action==="review_ticket"){
  if(!["admin","agent"].includes(profile.role))return json({error:"Only support staff can review tickets."},403);
  const ticketId=typeof body.ticket_id==="string"?body.ticket_id:"",decision=body.decision;
  if(!ticketId||!["approve","escalate"].includes(String(decision)))return json({error:"Ticket ID and valid decision required."},400);
  const {data:ticket}=await admin.from("tickets").select("id,priority,ai_action,assigned_to").eq("id",ticketId).maybeSingle();
  if(!ticket)return json({error:"Ticket not found."},404);
  if(ticket.priority==="Critical"&&decision==="approve")return json({error:"Critical tickets must be escalated."},409);
  if(ticket.ai_action==="refund_manual_review"&&decision==="approve")return json({error:"Refund requests require specialist handling."},409);
  const approved=decision==="approve";
  const {data:updated,error:updateError}=await admin.from("tickets").update({status:approved?"draft_approved_for_manual_send":"escalated",review_status:approved?"approved_for_manual_send":"escalated",assigned_to:user.id}).eq("id",ticketId).select("*").single();
  if(updateError)return json({error:"Review decision could not be saved."},500);
  await admin.from("ticket_events").insert({ticket_id:ticketId,actor_id:user.id,event_type:approved?"draft_approved_for_manual_send":"ticket_escalated",details:{decision,automatic_customer_action:false}});
  return json({message:approved?"Draft approved for manual sending. No message was sent.":"Ticket escalated.",ticket:updated});
 }
 return json({error:"Unknown action."},400);
});