import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@4.6.7";
import { Ratelimit } from "npm:@upstash/ratelimit@1.1.2";
import { Redis } from "npm:@upstash/redis@1.41.1";
import { canCreateTicket, canReviewTicket, canDecideTicketReview } from "../_shared/support-policy.ts";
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
  if(!canCreateTicket(profile.role))return json({error:"Only customer accounts can submit tickets."},403);
  const redisUrl=Deno.env.get("UPSTASH_REDIS_REST_URL"),redisToken=Deno.env.get("UPSTASH_REDIS_REST_TOKEN");
  if(Boolean(redisUrl)!==Boolean(redisToken))return json({error:"Ticket protection is misconfigured. Please contact support."},503);
  if(redisUrl&&redisToken){
   try{
    const limiter=new Ratelimit({redis:new Redis({url:redisUrl,token:redisToken}),limiter:Ratelimit.slidingWindow(10,"1 m"),prefix:"acme:ticket-submit"});
    const limit=await limiter.limit(user.id);
    if(!limit.success)return json({error:"Too many ticket submissions. Please try again shortly."},429);
   }catch{return json({error:"Ticket protection is temporarily unavailable. Please retry shortly."},503)}
  }else{
   const {data:allowed,error:rateLimitError}=await admin.rpc("consume_ticket_submission_rate_limit",{p_user_id:user.id,p_limit:10,p_window_seconds:60});
   if(rateLimitError||typeof allowed!=="boolean")return json({error:"Ticket protection is temporarily unavailable. Please retry shortly."},503);
   if(!allowed)return json({error:"Too many ticket submissions. Please try again shortly."},429);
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
  // A database trigger enqueues the triage job in the same transaction as ticket creation.
  return json({message:"Ticket submitted and queued for AI triage. A support agent will review the recommendation.",ticket},202);
 }
 if(body.action==="review_ticket"){
  if(!canReviewTicket(profile.role))return json({error:"Only support staff can review tickets."},403);
  const ticketId=typeof body.ticket_id==="string"?body.ticket_id:"",decision=body.decision;
  if(!ticketId||!["approve","escalate"].includes(String(decision)))return json({error:"Ticket ID and valid decision required."},400);
  const {data:ticket}=await admin.from("tickets").select("id,priority,ai_action,assigned_to,status").eq("id",ticketId).maybeSingle();
  if(!ticket)return json({error:"Ticket not found."},404);
  if(!canDecideTicketReview(profile.role,ticket.status,ticket.priority,String(decision),ticket.ai_action))return json({error:"This ticket is not eligible for that review decision. Critical and refund-related tickets must be escalated."},409);
  const approved=decision==="approve";
  const {data:updated,error:updateError}=await admin.from("tickets").update({status:approved?"draft_approved_for_manual_send":"escalated",review_status:approved?"approved_for_manual_send":"escalated",assigned_to:user.id}).eq("id",ticketId).eq("status",ticket.status).select("*").maybeSingle();
  if(updateError||!updated)return json({error:"Ticket changed while the review decision was being saved. Refresh and try again."},409);
  await admin.from("ticket_events").insert({ticket_id:ticketId,actor_id:user.id,event_type:approved?"draft_approved_for_manual_send":"ticket_escalated",details:{decision,automatic_customer_action:false}});
  return json({message:approved?"Draft approved for manual sending. No message was sent.":"Ticket escalated.",ticket:updated});
 }
 return json({error:"Unknown action."},400);
});