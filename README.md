# Acme Support — Customer Support Operations

Multi-user support portal built with Next.js, Supabase Auth/Postgres and n8n + NVIDIA AI-assisted ticket triage.

## Features
- Customer signup/login, ticket submission, private ticket history and activity.
- Staff queue, AI classification, priority, sentiment, confidence, rationale and draft response.
- Staff approval for manual sending or escalation.
- Supabase Auth and Postgres RLS. New accounts default to customer; clients cannot choose roles.
- Supabase Edge Function validates authenticated callers, creates tickets using the auth identity and calls n8n server-side.

## Configuration
Vercel environment:
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY

Supabase Edge Function secrets:
- N8N_WEBHOOK_URL
- N8N_WEBHOOK_TOKEN (same value as the n8n Header Auth credential for x-acme-webhook-token)

Supabase service role key remains platform-managed and server-side only. Never add it to browser code or NEXT_PUBLIC_ variables.

## Local
`npm install` then `npm run dev`.

## Safety
- Critical tickets must be escalated.
- Refund requests require specialist handling.
- Approval means approved for manual sending only; it does not send messages.
- No automatic refunds, account changes or customer-impacting actions.
- Customer text is untrusted input.
- Keep n8n unpublished until live regression tests pass.
