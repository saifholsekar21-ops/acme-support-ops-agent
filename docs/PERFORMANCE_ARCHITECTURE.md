# Performance architecture and repository policy

## Current baseline

Acme Support uses Next.js 15, React 19, TypeScript, Supabase Auth/Postgres/Edge Functions, n8n, and NVIDIA-assisted ticket triage.

## Changes in this pass

- The dashboard ticket query now selects only the fields represented by the ticket view model instead of using `select("*")`.
- Ticket filtering and the open/pending counters are memoized so unrelated UI state changes do not repeat those array scans.
- The existing 100-ticket cap remains in place. Proper server-side pagination is a separate follow-up because it changes queue navigation and customer history behaviour.

## Rust decision

Do not rewrite the Next.js UI or Supabase Edge Functions in Rust. Supabase Edge Functions run on Deno/TypeScript. Rust is appropriate only after profiling identifies CPU-bound work.

Potential Rust work, in priority order:
1. A Rust/Wasm library for a demonstrably CPU-heavy text parsing, normalization, or bulk-import path.
2. A separately hosted Rust worker (Axum + Tokio) for high-volume background processing if queue throughput becomes a measured bottleneck.
3. Keep authentication, authorization, ticket ownership, RLS, and secret-bearing third-party integrations in the existing Supabase-controlled server boundary.

Do not place service-role keys, NVIDIA credentials, or n8n webhook secrets in browser/Wasm code. A Rust service must validate Supabase JWTs, enforce tenant/role checks, use bounded concurrency, and access secrets only from server-side environment configuration.

## Repository integration policy

Do not add 50 complete helpdesk applications as dependencies or merge their code wholesale. Their frameworks, schemas, authentication models, licenses, and security assumptions differ. Audit candidate repositories and reuse only isolated, compatible components after checking:
- license and attribution obligations;
- maintenance and security history;
- dependency and supply-chain risk;
- compatibility with the current schema and RLS model;
- measurable user or operational value.

Candidate categories: ticketing/helpdesk, knowledge bases, search, observability, queues/workers, email delivery, and Rust web infrastructure.

## Required performance verification

Before claiming a performance gain, record:
- dashboard initial-load time and p50/p95 API latency;
- query duration and rows/bytes returned;
- browser render/interaction timings;
- worker queue wait and processing time;
- error rate under representative concurrent traffic.

Run the same workload before and after each change. Revert changes that do not improve a measured metric or that regress authorization, RLS, or ticket behaviour.
