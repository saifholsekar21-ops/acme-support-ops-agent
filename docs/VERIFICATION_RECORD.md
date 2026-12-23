# Verification record

## Database checks performed
- Customer RLS test: customer saw their own ticket and did not see a temporary admin-owned ticket (rollback-only test).
- Comment RLS test: customer saw a public comment and zero internal notes.
- Knowledge RLS test: customer saw zero unpublished articles.
- Admin RLS test: admin saw an internal note and an unpublished article.
- Direct customer role escalation was rejected by database grants (no UPDATE privilege on profiles).
- Anonymous SELECT and authenticated INSERT privileges on the five new tables were verified as false.
- SLA trigger test: Critical first-response deadline was 15 minutes; a staff public reply set first_responded_at; a customer reply did not; resolving set resolved_at.
- All temporary test rows were rolled back.

## Deployment checks
- A Next.js production build completed successfully for commit `62124e8500c1b541d3be8583e70e4c6d810326d8`.
- The latest UI commit adds admin staff-role management; its deployment must also complete successfully before it is considered live.
- `ticket-operations` is active with JWT verification enabled (version 9 at this record).

## Still required before claiming full production readiness
- Run authenticated browser tests with at least two distinct customer accounts and one agent account.
- Exercise every Edge Function action through the UI: team create, membership add, role promote/demote, assignment/clear, public reply, internal note, article create/publish, feedback, status transitions.
- Confirm password recovery email delivery and enable Supabase leaked-password protection.
- Verify deployment of the latest commit and run a live smoke test.
- Configure transactional email and custom domain if customer email notifications are required.
