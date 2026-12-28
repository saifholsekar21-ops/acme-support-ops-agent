# Release readiness and rollback plan

**Current release state:** preview validation blocked; production release is not approved.

## Environment boundaries

- Keep all work on `feat/rust-support-agent` until preview checks pass and the owner approves release.
- Do not point the production web app at `submit-ticket-rust-preview`.
- Do not merge the pull request, deploy the Rust service, merge a Supabase branch, or apply migrations to production as part of preview validation.
- Use a dedicated Supabase development branch/project and synthetic identities/data only.
- Never use an unrelated Supabase project as a substitute for Acme Support.

## Database release gate

- [ ] Apply every migration in filename order to a fresh preview database.
- [ ] Confirm Supabase Auth creates a customer profile with a non-privileged role.
- [ ] Verify customer A cannot read customer B's tickets, profiles, events, feedback, or private notes.
- [ ] Verify customers cannot write privileged tables directly through the browser client.
- [ ] Verify staff can access the shared queue and internal notes.
- [ ] Verify only admins can manage roles and teams.
- [ ] Run ticket idempotency, queue claiming, retry, stale-lock recovery, and exhaustion tests.
- [ ] Capture the preview migration list and schema/advisor results before release.

## Application and worker release gate

- [ ] Test sign-up, email confirmation, sign-in, sign-out, password recovery, and expired sessions.
- [ ] Test ticket creation, duplicate idempotency keys, AI triage, malformed model output, provider timeout, and retry exhaustion.
- [ ] Test assignment, reassignment, public replies, private notes, status transitions, feedback, knowledge publishing, SLA deadlines, and recovery.
- [ ] Confirm low-confidence, Critical, and security-flagged triage results require human review.
- [ ] Verify the Rust service's `/health` liveness and `/ready` configuration check; separately run an authenticated NVIDIA inference smoke test.
- [ ] Confirm no service-role key, NVIDIA key, or worker/Rust bearer token reaches browser bundles or logs.

## Monitoring and operations

- Configure and verify Sentry DSNs for browser, server, and Edge Function error reporting where supported.
- Monitor Edge Function error rates/latency, Postgres errors, queue depth/age, retry counts, failed jobs, Rust readiness, inference failures, and SLA breaches.
- Alert on oldest queued job age and repeated worker failures, not just process liveness.
- Confirm log redaction excludes ticket bodies, credentials, and unnecessary personal data.
- Verify scheduler cadence and authentication for `process-ticket-triage`.
- Use an always-on Rust hosting plan before relying on production SLA guarantees. The committed Render blueprint currently selects the free plan, which may sleep and is not suitable for dependable production SLA processing.

## Rollback

- Before release, record the exact Vercel deployment, Rust image/commit, Edge Function versions, and Supabase migration version.
- Application rollback: restore the previous known-good Vercel deployment.
- Rust rollback: redeploy the previously recorded container image/commit.
- Edge Function rollback: redeploy the previously recorded function source/version.
- Database migrations are forward-only by default. Prefer a reviewed corrective migration; do not blindly drop tables, reset production, or reverse data migrations.
- Keep the previous production ticket-submission route unchanged until preview tests pass and the production change is explicitly approved.
- After any rollback, verify sign-in, customer ticket visibility, staff queue access, ticket submission, and queue processing.

## Approval criteria

A release is ready only when the complete migration chain and automated tests pass, preview authentication and cross-customer isolation are verified with separate real accounts, all core workflows pass, monitoring/alerts are active, and rollback has been rehearsed. A green CI run alone is insufficient.
