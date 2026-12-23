# Incremental architecture and quality roadmap

## Principle

Grow the codebase only when a capability, reliability requirement, or measurable performance need requires it. File count is not a target. Every module must have a defined responsibility, tests for critical behavior, and an owner in the architecture.

## Current baseline

The repository is a Next.js App Router application with Supabase Auth/Postgres/RLS and an n8n-backed ticket-triage workflow. The main workspace still contains substantial UI and orchestration code in `app/page.tsx`; refactor it in small behavior-preserving steps.

## Target module boundaries

- `app/`: route composition, layouts, loading and error boundaries.
- `components/`: reusable UI, grouped by customer, agent, admin and shared design primitives.
- `lib/domain/`: shared business types and domain rules.
- `lib/validation/`: request schemas and input contracts.
- `lib/data/`: typed Supabase queries and repositories; all tenant filters and RLS assumptions documented.
- `lib/auth/`: session helpers and role/permission checks for UI decisions. Server-side authorization remains authoritative.
- `services/`: integrations and application services (n8n, notifications, telemetry).
- `supabase/functions/`: authenticated server-side operations.
- `supabase/migrations/`: append-only database migrations.
- `tests/unit/`, `tests/integration/`, `tests/e2e/`, `tests/security/`, `tests/performance/`: layered verification.
- `docs/`: architecture decisions, operations and security boundaries.

## Delivery phases

1. **Foundation:** shared domain contracts, common utilities, validation tests, CI gates. Keep existing routes and behavior unchanged.
2. **UI decomposition:** extract auth, customer ticket list/detail, agent queue, knowledge base, admin tools and analytics into focused components.
3. **Data boundary:** move repeated Supabase queries into typed repositories; preserve RLS and verify customer isolation after each extraction.
4. **Service boundary:** isolate ticket submission, staff actions, n8n orchestration and notifications. Keep secrets server-side.
5. **Reliability:** add integration and browser tests for signup, login, recovery, ticket lifecycle, comments, team permissions and admin-only telemetry.
6. **Performance:** profile before optimizing; add pagination, query plans/indexes, caching, bounded concurrency and load tests based on observed bottlenecks.
7. **Operations:** structured logs, error reporting, trace export, backups, runbooks and deployment checks.

## Quality gates for every phase

- No feature regression; keep a reproducible manual test checklist.
- TypeScript strict mode passes.
- ESLint passes.
- Unit and integration tests pass.
- Production build succeeds.
- Customer A cannot read or mutate Customer B data.
- Customer and agent cannot access admin-only analytics or activity.
- No service-role key, webhook token, or provider secret in browser bundles.
- Migrations are additive and reviewed before production application.
- Performance improvements include a before/after measurement.

## Current implementation status

- Shared support domain types extracted to `lib/domain/types.ts`.
- Date/label formatting extracted to `lib/format.ts`.
- Browser activity session ID helper extracted to `lib/activity.ts`.
- Admin activity dashboard moved to `components/admin/ActivityDashboard.tsx`.
- Vitest configured with initial validation and formatting unit tests.
- GitHub Actions CI added for lint, typecheck, unit tests and production build.
- Remaining work: create and commit a package lockfile, execute CI, decompose the main workspace, and add authenticated browser/security tests.
