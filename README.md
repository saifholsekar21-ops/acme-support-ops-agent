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


## Standalone Rust AI agent

The ticket triage engine is a separate Rust service under `services/rust-agent`, built with the open-source [Rig framework](https://github.com/0xPlaygrounds/rig). It calls NVIDIA NIM through its OpenAI-compatible Chat Completions endpoint. It does not depend on n8n.

### Deploy a test instance

A Render Blueprint is included at `render.yaml`. Connect this repository to Render and deploy the Blueprint using branch `feat/rust-support-agent`. Render's free web services are suitable for evaluation only: they sleep after 15 minutes without inbound traffic and can take about a minute to wake. Do not rely on the free tier for production support SLAs.

Configure these secrets in the Rust service's hosting dashboard:
- `NVIDIA_API_KEY`: NVIDIA API key.
- `RUST_AGENT_TOKEN`: a separate random secret of at least 32 characters.

After deployment, copy the service's HTTPS base URL. In Supabase Edge Function secrets, set:
- `RUST_AGENT_URL`: the service base URL (for example, `https://your-service.onrender.com`).
- `RUST_AGENT_TOKEN`: exactly the same random secret as the Rust service.

The Supabase Edge Function now calls `POST /v1/triage` directly. If the service is unavailable, the ticket is saved and moved to human review. No secret belongs in browser code or GitHub.

The new service is not production-ready until GitHub Actions passes, the container builds, and synthetic ticket tests pass against the deployed service.


### Previewing the Rust ticket path

The web app defaults to the existing `submit-ticket` function. For the `feat/rust-support-agent` Vercel Preview environment only, set:

```text
NEXT_PUBLIC_TICKET_SUBMISSION_FUNCTION=submit-ticket-rust-preview
```

Do not set this variable on Production until the Rust preview has passed authenticated end-to-end, permission, and rollback tests and the production migration is approved.
