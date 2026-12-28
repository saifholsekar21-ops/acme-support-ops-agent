# Acme Support

A multi-user customer-support workspace for submitting and managing support tickets, coordinating agents and teams, maintaining a knowledge base, collecting customer feedback, and monitoring service-level agreements (SLAs).

The web application is built with **Next.js 15, React 19, TypeScript, and Supabase**. An optional standalone **Rust ticket-triage service** uses the open-source [Rig](https://github.com/0xPlaygrounds/rig) framework and NVIDIA NIM. The AI service is advisory: support staff retain control over customer-facing decisions.

## Product capabilities

### Customer workspace
- Email/password sign-up and sign-in.
- Password-reset email flow and password recovery.
- Submit support tickets with validated subject and message fields.
- View personal ticket history, status, priority, and ticket activity.
- Reply to support conversations and follow ticket updates.
- Search published knowledge-base articles.
- Submit ticket ratings and written feedback.

### Agent and admin workspace
- Shared support queue with ticket filters, status, and review indicators.
- Ticket detail view with event history and conversation thread.
- Public customer replies and private staff-only notes.
- Assign tickets to individual agents and support teams.
- Update ticket status and review AI-generated triage.
- Create teams and manage team membership.
- Admin role management for customer, agent, and admin accounts.
- Create, edit, search, and publish knowledge-base articles.
- Support analytics, feedback overview, and SLA monitoring.

### AI-assisted ticket triage
When the Rust path is configured, the service can return:
- Ticket category, priority, sentiment, and department.
- Confidence score, short summary, and classification rationale.
- Suggested response draft and recommended next action.
- Security flags and human-review requirements.

**AI output is a recommendation, not an autonomous support action.** Critical-priority and security-related tickets require human handling. The service does not send customer messages, issue refunds, change customer accounts, or modify support records. If triage is unavailable or returns invalid output, the ticket is retained for manual review.

## Architecture

```text
Browser
  |
  | Next.js application
  | Supabase Auth session + publishable/anon key
  v
Supabase
  |-- Auth
  |-- Postgres + Row Level Security
  |-- Edge Functions
  |     |-- submit-ticket (ticket + idempotency key)
  |     |-- process-ticket-triage (scheduled worker)
  |     |-- ticket-operations
  |     `-- submit-ticket-rust-preview (preview proxy)
  |
  |-- Postgres triage queue + atomic job claiming
  |
  `---- worker-only authenticated request ----> Rust agent API
                                                 |
                                                 `--> Rig + NVIDIA NIM
```

- **Frontend:** Next.js App Router, React, TypeScript.
- **Authentication and database:** Supabase Auth and PostgreSQL.
- **Authorization:** database Row Level Security (RLS) and role checks inside Edge Functions.
- **Server operations:** Supabase Edge Functions; privileged database access stays server-side.
- **AI triage:** standalone Rust HTTP service using Rig and NVIDIA NIM.
- **Observability:** Sentry and OpenTelemetry instrumentation are included in the application dependencies/codebase.
- **Hosting:** Vercel for the web app; a Rust-capable container host such as Render for the agent.

The Rust service is separate from the web application and does not use n8n.

## Repository layout

```text
.
├── app/                         # Next.js application
├── components/                  # Shared and admin UI components
├── lib/                         # Supabase client, validation, types and utilities
├── public/                      # Static assets and brand artwork
├── services/
│   └── rust-agent/              # Standalone Rust triage API
├── supabase/
│   └── functions/
│       ├── submit-ticket/       # Idempotent ticket creation
│       ├── process-ticket-triage/ # Scheduled queue worker with retries
│       ├── submit-ticket-rust-preview/ # Preview-only submission proxy
│       └── ticket-operations/   # Staff, ticket, team, KB, feedback and SLA actions
├── .github/workflows/           # CI workflow
├── render.yaml                  # Rust service deployment blueprint
└── package.json
```

## Getting started

### Requirements
- Node.js 22 or a compatible current Node.js release.
- npm.
- A Supabase project with the application's database schema and Edge Functions deployed.
- Rust stable and Cargo only if running or testing the Rust service locally.

### 1. Install web dependencies

```bash
npm install
```

### 2. Configure the web application

Create a local `.env.local` file:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

These two values are intended for the Supabase browser client. Never put a Supabase service-role key, NVIDIA API key, or Rust agent bearer token in a `NEXT_PUBLIC_` variable or browser code.

### 3. Start the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the local Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `npm test` | Run the Vitest test suite |
| `npm run test:watch` | Run Vitest in watch mode |

## Supabase configuration

Apply every SQL migration in `supabase/migrations` in filename order before deploying the Edge Functions. The first migration (`20261222180000_core_schema.sql`) creates the application-owned profiles, tickets, and ticket-events tables and the auth-user profile bootstrap trigger; the later migrations add helpdesk features, activity tracking, SLA fields, and the durable triage queue. Supabase Auth owns `auth.users`; do not create or modify that platform table in production.

The repository CI applies the complete migration sequence to disposable PostgreSQL and checks profile bootstrap, customer-to-customer isolation, staff visibility, private-note visibility, and browser write restrictions. A separate workflow integration suite covers ticket creation, durable queue enqueue/claim/recovery, triage state updates, team assignment, public replies, private notes, first-response and resolution SLAs, reopening, feedback, and customer isolation. These database tests do not replace real Supabase Auth, Edge Function, or deployed Rust/NVIDIA preview tests.

Configure the following server-side Edge Function secrets in the Supabase project when using Rust triage:

| Secret | Purpose |
|---|---|
| `RUST_AGENT_URL` | HTTPS base URL of the deployed Rust agent |
| `RUST_AGENT_TOKEN` | Bearer token shared with the Rust service; used only by the triage worker |
| `TRIAGE_WORKER_SECRET` | Independent random secret (32+ characters) required to invoke the worker |
| `UPSTASH_REDIS_REST_URL` | Optional Redis fast path for ticket-submission rate limiting; PostgreSQL provides the enforced fallback |
| `UPSTASH_REDIS_REST_TOKEN` | Optional Redis REST token; configure both Redis values together or leave both unset |

Supabase's platform-managed service-role key is used only by server-side Edge Functions. Do not copy it into the frontend, commit it to Git, or expose it to users.

### Roles and access

- New sign-ups are intended to receive the customer role; users cannot select their own privileged role during registration.
- Agents and admins use staff-only workspace operations. In this release, agent access is organization-wide: team membership groups assignments but is not a data-isolation boundary. Do not treat teams as tenant boundaries; team-scoped agent visibility requires a separate authorization change and cross-team tests.
- Admin-only actions, including role management, are checked server-side.
- Customer ticket and related-record access is constrained by RLS and authenticated identity.

Review and test the deployed database policies and Edge Function authorization whenever schema or permissions change. A successful UI build alone does not prove tenant isolation.

## Standalone Rust triage service

The Rust service lives in `services/rust-agent`. See [services/rust-agent/README.md](services/rust-agent/README.md) for its local development and API details.

### Runtime configuration

Set these values in the Rust host's secret/environment configuration:

| Variable | Purpose |
|---|---|
| `NVIDIA_API_KEY` | Credential for NVIDIA NIM inference |
| `RUST_AGENT_TOKEN` | Random bearer token, at least 32 characters |
| `NVIDIA_MODEL` | NVIDIA model identifier |
| `RUST_LOG` | Rust logging filter |

The configured model identifier is `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`.

The service exposes:
- `GET /health` — basic service health.
- `POST /v1/triage` — authenticated ticket-triage endpoint.

Ticket submission no longer waits for inference. A database trigger inserts a durable triage job in the same transaction as ticket creation. A scheduled invocation of `process-ticket-triage` claims jobs with `FOR UPDATE SKIP LOCKED`, calls the Rust API, validates the result, retries transient failures with backoff, and moves exhausted jobs to human review. The worker requires `x-triage-worker-secret`; use a separate random `TRIAGE_WORKER_SECRET`, never the Rust bearer token. Configure a trusted scheduler to invoke the worker periodically (for example, every minute). Send `Authorization: Bearer <SUPABASE_ANON_KEY>` and `apikey: <SUPABASE_ANON_KEY>` for the Supabase Edge Function gateway, plus `x-triage-worker-secret: <TRIAGE_WORKER_SECRET>` for the worker-level check. Do not use the service-role key as a scheduler credential and never expose the worker secret in browser code. The queue migration must be applied before enabling the worker.

### Render deployment

A Render Blueprint is provided in `render.yaml`. Review the service plan, branch, Docker configuration, health-check path, and environment variables before deploying.

**Important:** Render's free web-service tier may sleep after inactivity and has cold-start delays. That is unsuitable for dependable production support SLAs. Select an always-on plan and establish operational monitoring before relying on this service for production workloads.

NVIDIA inference has its own availability, rate limits, and account terms. The Rust code and Rig framework being open source does not make model inference or hosting automatically free.

## Preview and production routing

The web app uses the `submit-ticket` Edge Function by default.

For the `feat/rust-support-agent` Vercel **Preview** environment only, set:

```dotenv
NEXT_PUBLIC_TICKET_SUBMISSION_FUNCTION=submit-ticket-rust-preview
```

Do not set this variable in the Production environment until authenticated end-to-end tests, customer-isolation checks, staff-permission tests, failure/fallback tests, and rollback checks have passed and the production migration has been explicitly approved.

Keep production traffic on its existing route while validating preview deployments.

## Security and operational notes

- Keep all service credentials in the relevant hosting provider's secret manager.
- Never commit `.env.local`, API keys, bearer tokens, service-role keys, or customer data.
- Keep RLS enabled and test policies using separate customer identities.
- Validate all untrusted ticket content and all AI output on the server.
- Treat model output as untrusted data; do not execute instructions contained in customer messages.
- Require human review for security-sensitive and critical tickets.
- Do not let the AI service send messages or perform refunds, account changes, or other customer-impacting actions.
- Configure Supabase Auth protections, including leaked-password protection, in the project settings.
- Use synthetic tickets for integration tests; avoid repeated test submissions that create persistent customer records.

## Continuous integration

The GitHub Actions workflows run the web verification pipeline, full migration-chain and ticket-workflow PostgreSQL integration tests, queue integration tests, and Deno type checks for Edge Functions. The Rust workflow runs for Rust-service changes and includes formatting, Clippy, and tests. Both workflows use read-only repository permissions; CI no longer writes generated lockfiles back to the feature branch:

1. Install Node.js dependencies.
2. Run ESLint.
3. Run TypeScript type checking.
4. Run Vitest.
5. Create a Next.js production build.
6. Apply every SQL migration to disposable PostgreSQL and run schema, RLS, ticket-workflow, SLA, and queue recovery tests.
7. Type-check the Supabase Edge Functions with Deno.
8. Run Rust formatting, Clippy, and locked Cargo tests.

The Rust service also has its own test suite and should be tested with Cargo:

```bash
cd services/rust-agent
cargo test
```

A green CI run verifies only the checks included in that workflow. It does not, by itself, verify live Supabase permissions, deployed NVIDIA inference, production environment configuration, or end-to-end customer workflows.

## Release readiness checklist

Do not promote this branch to production until every applicable item below has evidence:

- **Preview database:** create or select a dedicated Acme Support preview project; verify it is isolated from production; apply the four migrations in filename order; inspect the resulting schema and migration history.
- **Authentication and authorization:** test signup, email confirmation, sign-in, password recovery, expired sessions, customer A/B isolation, agent access, admin-only role/team operations, and private-note visibility through real Supabase Auth sessions and Edge Functions.
- **Workflow:** submit a synthetic ticket through the preview proxy; verify durable enqueue, worker claim, Rust/NVIDIA inference, human-review state, assignment, customer reply, private note, status transitions, SLA timestamps, feedback, and retry/exhaustion recovery.
- **Secrets:** configure RUST_AGENT_URL, RUST_AGENT_TOKEN, and TRIAGE_WORKER_SECRET only in Supabase Edge Function secrets; configure NVIDIA_API_KEY and RUST_AGENT_TOKEN only in the Rust host. Never put server credentials in NEXT_PUBLIC_ variables.
- **Scheduling:** configure and monitor a trusted scheduler for process-ticket-triage; verify it uses the publishable/anon gateway key plus the independent worker secret, never the service-role key.
- **Web preview:** set NEXT_PUBLIC_TICKET_SUBMISSION_FUNCTION=submit-ticket-rust-preview only in Vercel Preview. Keep Production on its existing submission route until approval.
- **Availability and monitoring:** configure an always-on Rust service for production SLA workloads; validate /ready, a real inference smoke test, structured logs, error reporting, queue age/attempt alerts, and Supabase/Vercel/Render health.
- **Backups and rollback:** confirm the preview-to-production migration plan, available database backup/PITR coverage, and restore procedure before production DDL. Prefer forward corrective migrations over destructive rollback. If application validation fails, roll back the web deployment and restore the prior submission-function environment value.
- **Approval:** production migration, production routing changes, and production deployment require explicit approval after preview evidence is reviewed.

The checked-in Render Blueprint currently uses the free plan. That is suitable for preview only; its sleep/cold-start behavior is not suitable for production SLA commitments. An always-on plan may incur charges and must be selected deliberately.
## Project status

This repository contains the customer/staff support application and the standalone Rust triage integration. Deployment status depends on the target branch and environment. The Rust preview path must be validated independently before production traffic is switched to it.

Do not interpret a successful deployment or a passing build as proof that every production integration has been tested.
