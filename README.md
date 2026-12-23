# Acme Support — Customer Support Operations

Multi-user support portal built with Next.js, Supabase Auth/Postgres and a standalone Rust AI-agent service using Rig + NVIDIA NIM.

## Features
- Customer signup/login, ticket submission, private ticket history and activity.
- Staff queue, AI classification, priority, sentiment, confidence, rationale and draft response.
- Staff approval for manual sending or escalation.
- Supabase Auth and Postgres RLS. New accounts default to customer; clients cannot choose roles.
- Supabase Edge Function validates authenticated callers, creates tickets using the auth identity and calls the Rust AI-agent service server-side.

## Configuration
Vercel environment:
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY

Supabase Edge Function secrets:
- RUST_AGENT_URL (private server-side URL of the Rust agent service)
- RUST_AGENT_TOKEN (same 32+ character bearer token configured on the Rust agent service)

Supabase service role key remains platform-managed and server-side only. Never add it to browser code or NEXT_PUBLIC_ variables.

## Local
`npm install` then `npm run dev`.

## Safety
- Critical tickets must be escalated.
- Refund requests require specialist handling.
- Approval means approved for manual sending only; it does not send messages.
- No automatic refunds, account changes or customer-impacting actions.
- Customer text is untrusted input.
- Keep ticket triage in human review until the Rust service has passed build, unit and live synthetic-ticket tests.
