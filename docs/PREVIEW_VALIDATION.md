# Preview validation and release gates

This runbook is for the `feat/rust-support-agent` preview only. It must not be used against production.

## Safety boundary

- Confirm the Supabase project name and project reference before any database or Edge Function operation.
- Use a dedicated Supabase development branch or isolated preview project. Do not use the production database.
- Use synthetic accounts and ticket content only.
- Never place service-role keys, NVIDIA credentials, Rust bearer tokens, or worker secrets in browser variables or Git.
- Do not merge this branch, deploy production functions, change production routing, or apply migrations to production as part of preview validation.

## 1. Database foundation

Apply the repository migrations in lexical filename order to an empty disposable PostgreSQL database or isolated Supabase preview branch:

1. `20261222180000_core_schema.sql`
2. `20261223190000_helpdesk_foundation.sql`
3. `20261223193000_admin_realtime_activity.sql`
4. `20261224090000_durable_ticket_triage_queue.sql`
5. `20261228120000_ticket_submission_rate_limit.sql`

The CI `schema-integration` job applies the complete sequence and runs the core-schema, support-workflow, and atomic ticket-submission rate-limit integration tests. The separate `queue-integration` job validates enqueueing, idempotency, atomic claiming, stale-lock recovery, attempt limits, and grants. Ticket submission always enforces a per-user limit: Redis is an optional fast path, with the PostgreSQL function used when Redis is not configured.

After applying migrations to the Supabase preview branch:

- Compare the live preview migration history with the four repository migration files.
- Inspect tables, constraints, indexes, triggers, functions, grants, RLS policies, and realtime publication membership.
- Run Supabase security/performance/health checks and resolve critical findings before proceeding.
- Generate database types from the preview schema and compare them with the app's domain contracts.

## 2. Authentication and tenant-isolation tests

Create three synthetic identities in the preview Auth project:

- Customer A
- Customer B
- One agent; create an admin identity separately if admin-only actions are under test.

Verify each account can sign in and sign out. Verify password-reset email delivery and password update using a controlled inbox.

Create one ticket for each customer. Using each authenticated customer session, verify:

- Customer A sees only A's tickets, events, public replies, feedback, and own profile.
- Customer B sees only B's corresponding records.
- Neither customer can read internal notes, unpublished knowledge articles, staff/team data, other users' profiles, or admin activity telemetry.
- Customers cannot directly insert/update privileged tables or change their own role.
- A customer cannot submit feedback for another customer's ticket or before resolution.

Verify the agent can access the shared support queue, customer profiles required for support, public replies, internal notes, team assignments, knowledge drafts, and feedback. Verify an agent cannot perform admin-only role/team-management actions or read admin-only activity telemetry.

Verify the admin can perform permitted role and team management and read admin activity telemetry. Verify no action can promote a user to admin through the ordinary role-management endpoint.

Record each test identity by a synthetic label only; do not store passwords or access tokens in test artifacts.

## 3. End-to-end ticket workflow

Run these tests through the preview UI and authenticated Edge Functions:

1. Customer submits a valid ticket with an idempotency key.
2. Repeat the same request with the same key; confirm exactly one ticket and one queue job exist.
3. Submit malformed/short/oversized input and verify rejection without creating records.
4. Confirm the durable job is claimed and the worker calls the Rust service.
5. Verify valid triage is persisted as a recommendation and never sends a customer message.
6. Verify Critical, security-flagged, low-confidence, and refund-related cases require human review/escalation.
7. Verify transient Rust/provider failures retry with backoff; simulate exhausted attempts and confirm the ticket is routed to human review.
8. Verify stale processing jobs can be reclaimed and completed without duplicate ticket creation.
9. Assign and reassign a ticket to valid staff/team combinations; reject customer and non-member assignees.
10. Add a public reply and verify the customer can see it.
11. Add a private note and verify the customer cannot see it.
12. Exercise status transitions, first-response SLA, resolution SLA, reopening, and resolved timestamps.
13. Submit feedback after resolution and verify customer ownership and duplicate protection.
14. Verify event history records each operation and no customer-impacting action is performed by AI.

Capture request IDs, timestamps, response status, and synthetic ticket IDs. Do not capture credentials or real customer content.

## 4. Release readiness checklist

### Security
- [ ] Supabase RLS and grants reviewed on the actual preview project.
- [ ] Customer A/B isolation tests pass against Supabase Auth sessions.
- [ ] Agent/admin authorization tests pass through each Edge Function action.
- [ ] Service-role and provider credentials exist only in server-side secret stores.
- [ ] Worker secret is independent from the Rust bearer token.
- [ ] CORS origin policy is restricted to the intended app origins before production.
- [ ] Supabase Auth email and leaked-password protections are configured.
- [ ] No critical Supabase security advisor findings remain.

### Reliability and observability
- [ ] Rust `/health` and `/ready` are reachable on the preview service.
- [ ] A real NVIDIA inference smoke test passes with the configured model.
- [ ] Queue retry, stale-lock recovery, and exhausted-job handling pass.
- [ ] Sentry receives a controlled preview error event; no secrets or ticket bodies are sent as telemetry.
- [ ] Logs include correlation identifiers and operational outcomes without credentials or sensitive message content.
- [ ] Alerts exist for queue age, repeated triage failures, function errors, and service unavailability.
- [ ] Backup/restore expectations and recovery ownership are documented.

### Deployment and rollback
- [ ] Vercel Preview variables are configured independently from Production variables.
- [ ] `NEXT_PUBLIC_TICKET_SUBMISSION_FUNCTION=submit-ticket-rust-preview` is preview-only.
- [ ] Render uses an always-on plan appropriate for the required SLA; the current free plan is not suitable for production support SLAs.
- [ ] The deployed Rust artifact uses the committed Cargo lockfile and non-root container user.
- [ ] Migration changes are reviewed and applied in order to preview before any production approval.
- [ ] Production rollback plan restores the previous app artifact and submission route; database rollback is a forward-fix/restore decision, not an assumed down migration.
- [ ] Production migration and routing changes receive separate explicit approval after all gates pass.

## Current validation status

Repository CI is the automated, disposable-database gate. It is not equivalent to live Supabase Auth, RLS, Edge Function, Render, NVIDIA, or Vercel integration testing.

Live preview validation is blocked until the correct Acme Support Supabase project is accessible. The only project currently visible to the connected Supabase account is a different project and must not be used for this runbook.
