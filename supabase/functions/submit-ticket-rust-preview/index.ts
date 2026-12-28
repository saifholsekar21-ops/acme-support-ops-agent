import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:cors});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (request.method !== "POST") return json({error:"Method not allowed."},405);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json({error:"Sign in is required."},401);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !anon) return json({error:"Server configuration is incomplete."},500);
  try {
    const response = await fetch(new URL("/functions/v1/submit-ticket",url),{
      method:"POST",
      headers:{"Authorization":authorization,"apikey":anon,"Content-Type":"application/json"},
      body:await request.text(),
      signal:AbortSignal.timeout(15000)
    });
    const body = await response.text();
    return new Response(body,{status:response.status,headers:cors});
  } catch {
    return json({error:"Ticket submission service is temporarily unavailable. Retry with the same idempotency key."},503);
  }
});
