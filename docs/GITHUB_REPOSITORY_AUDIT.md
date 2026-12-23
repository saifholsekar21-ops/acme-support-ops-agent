# Acme Support — GitHub repository review register

**Date:** 2026-12-23  
**Target:** https://github.com/saifholsekar21-ops/acme-support-ops-agent

## Status and scope

This is a **50-repository candidate register**, not a claim that all 50 passed full source, security, maintenance, dependency, and license audits. Candidates were gathered through GitHub repository search. Source-level inspection remains incomplete. Frappe Helpdesk's AGPL-3.0 license was confirmed from its LICENSE file; Zammad's README identifies AGPLv3. Other licenses and reuse permissions must be checked before copying or packaging code.

No third-party application source or dependency has been imported into Acme Support in this change. Do not vendor entire helpdesk applications. Prefer small, isolated components or ideas only after compatibility, license, maintenance, security, and dependency review. Strong copyleft licenses (AGPL/GPL) require legal review before incorporating or distributing derivative code.

## 50 candidate repositories

1. [frappe/helpdesk](https://github.com/frappe/helpdesk) — **Helpdesk product patterns** — Fit: High. Study ticket lifecycle, queues, knowledge base; AGPL-3.0 confirmed from LICENSE; do not copy without copyleft review.
2. [zammad/zammad](https://github.com/zammad/zammad) — **Helpdesk product patterns** — Fit: High. Study omnichannel ticket workflows; AGPL-3.0 stated in README; no code import planned.
3. [chatwoot/chatwoot](https://github.com/chatwoot/chatwoot) — **Support inbox and conversations** — Fit: High. Study inbox, conversation and team assignment UX; license and enterprise boundaries still need review.
4. [freescout-helpdesk/freescout](https://github.com/freescout-helpdesk/freescout) — **Email-centric helpdesk** — Fit: High. Study ticket/customer conversation model; license and modules need review.
5. [osTicket/osTicket](https://github.com/osTicket/osTicket) — **Ticketing workflows** — Fit: High. Study mature ticket states and routing; GPL obligations need review.
6. [abhinavxd/libredesk](https://github.com/abhinavxd/libredesk) — **Support desk architecture** — Fit: High. Candidate to inspect for modern support-desk implementation patterns.
7. [helpyio/helpy](https://github.com/helpyio/helpy) — **Customer support portal** — Fit: High. Study customer portal and community support flows.
8. [uvdesk/community-skeleton](https://github.com/uvdesk/community-skeleton) — **Helpdesk application** — Fit: Medium. Study ticket and customer workflows; framework compatibility is low.
9. [faveosuite/faveo-helpdesk](https://github.com/faveosuite/faveo-helpdesk) — **Helpdesk application** — Fit: Medium. Study routing and ticket operations; large framework mismatch.
10. [dotnet/eShopSupport](https://github.com/dotnet/eShopSupport) — **Support reference app** — Fit: Medium. Study sample support architecture; .NET stack not directly reusable.
11. [django-helpdesk/django-helpdesk](https://github.com/django-helpdesk/django-helpdesk) — **Helpdesk workflows** — Fit: Medium. Study ticketing patterns; Django stack not directly reusable.
12. [OCA/helpdesk](https://github.com/OCA/helpdesk) — **Helpdesk modules** — Fit: Medium. Study modular helpdesk concepts; Odoo stack and licensing require review.
13. [opensupports/opensupports](https://github.com/opensupports/opensupports) — **Open support ticket system** — Fit: Medium. Study customer ticket submission and staff operations.
14. [ticketz-oss/ticketz](https://github.com/ticketz-oss/ticketz) — **Ticketing system** — Fit: Medium. Inspect workflow and license before any reuse.
15. [RasaHQ/helpdesk-assistant](https://github.com/RasaHQ/helpdesk-assistant) — **Support assistant** — Fit: Medium. Study conversational support patterns; check maintenance and dependencies.
16. [openai/openai-support-agent-demo](https://github.com/openai/openai-support-agent-demo) — **Support agent demo** — Fit: Medium. Study agent orchestration patterns; demo only, not production-ready by assumption.
17. [cossistantcom/cossistant](https://github.com/cossistantcom/cossistant) — **Customer support platform** — Fit: Medium. Inspect modern support UI and conversation model.
18. [tgoai/tgo](https://github.com/tgoai/tgo) — **Support/workflow platform** — Fit: Medium. Inspect fit and license; initial search metadata only.
19. [botpress/botpress](https://github.com/botpress/botpress) — **Conversational automation** — Fit: Medium. Study integrations and agent workflows; not a ticket backend replacement.
20. [activepieces/activepieces](https://github.com/activepieces/activepieces) — **Automation integrations** — Fit: Medium. Study connector and workflow patterns; retain n8n as current automation engine.
21. [n8n-io/n8n](https://github.com/n8n-io/n8n) — **Workflow automation** — Fit: High. Existing automation dependency; use upstream docs and nodes, do not embed source.
22. [automatisch/automatisch](https://github.com/automatisch/automatisch) — **Workflow automation** — Fit: Medium. Compare automation patterns; avoid running two competing workflow engines.
23. [triggerdotdev/trigger.dev](https://github.com/triggerdotdev/trigger.dev) — **Durable background jobs** — Fit: High. Potential alternative for app-owned long-running jobs; evaluate against n8n and budget.
24. [vercel-labs/workflow-builder-template](https://github.com/vercel-labs/workflow-builder-template) — **Workflow UI** — Fit: Medium. Study workflow editor patterns; not a backend job engine.
25. [nocode-js/sequential-workflow-designer](https://github.com/nocode-js/sequential-workflow-designer) — **Workflow designer** — Fit: Medium. Potential UI component; evaluate license and bundle impact.
26. [blackholll/loonflow](https://github.com/blackholll/loonflow) — **Workflow engine** — Fit: Low. Alternative workflow product; likely overkill beside n8n.
27. [aelassas/wexflow](https://github.com/aelassas/wexflow) — **Workflow engine** — Fit: Low. Alternative engine; stack mismatch and deployment cost.
28. [apache/airflow](https://github.com/apache/airflow) — **Data workflow orchestration** — Fit: Low. Heavy data-platform dependency; not justified for support ticket flows.
29. [Skyvern-AI/skyvern](https://github.com/Skyvern-AI/skyvern) — **Browser automation** — Fit: Low. Not needed for current ticket operations; review only for future integrations.
30. [MontFerret/ferret](https://github.com/MontFerret/ferret) — **Web scraping/automation** — Fit: Low. Not core to support platform.
31. [totaljs/helpdesk](https://github.com/totaljs/helpdesk) — **Helpdesk application** — Fit: Low. Legacy-looking alternative; inspect activity and license before any use.
32. [LukeMathWalker/pavex](https://github.com/LukeMathWalker/pavex) — **Rust backend framework** — Fit: Medium. Rust service framework candidate; assess ecosystem maturity and integration.
33. [salvo-rs/salvo](https://github.com/salvo-rs/salvo) — **Rust web framework** — Fit: Medium. Alternative Rust HTTP stack; compare against Axum.
34. [poem-web/poem](https://github.com/poem-web/poem) — **Rust web framework** — Fit: Medium. Alternative Rust HTTP stack; compare against Axum.
35. [DioxusLabs/dioxus](https://github.com/DioxusLabs/dioxus) — **Rust UI framework** — Fit: Low. Would replace frontend stack; do not migrate Next.js for this project.
36. [sparckles/Robyn](https://github.com/sparckles/Robyn) — **Python/Rust web framework** — Fit: Low. Not a fit for existing TypeScript/Supabase architecture.
37. [zino-rs/zino](https://github.com/zino-rs/zino) — **Rust application framework** — Fit: Medium. Candidate framework for a standalone internal Rust service.
38. [GreptimeTeam/greptimedb](https://github.com/GreptimeTeam/greptimedb) — **Time-series database** — Fit: Low. Operationally unnecessary for current scale; Supabase remains system of record.
39. [parseablehq/parseable](https://github.com/parseablehq/parseable) — **Log analytics** — Fit: Medium. Potential future log platform; avoid operating extra infrastructure initially.
40. [apache/skywalking-rust](https://github.com/apache/skywalking-rust) — **Rust observability** — Fit: Low. Inspect instrumentation ecosystem; not a direct app component.
41. [LogBrewCo/sdk](https://github.com/LogBrewCo/sdk) — **Logging SDK** — Fit: Low. Small candidate; maintenance and license not verified.
42. [nanbingxyz/5ire](https://github.com/nanbingxyz/5ire) — **AI client tooling** — Fit: Low. Not central to support operations; research only.
43. [finic-ai/rag-stack](https://github.com/finic-ai/rag-stack) — **RAG patterns** — Fit: Medium. Study retrieval design for future knowledge-base answers; validate data isolation carefully.
44. [liangdabiao/langgraph_multi-agent-rag-customer-support](https://github.com/liangdabiao/langgraph_multi-agent-rag-customer-support) — **RAG support demo** — Fit: Low. Prototype only; avoid importing orchestration until measured need exists.
45. [ro-anderson/multi-agent-rag-customer-support](https://github.com/ro-anderson/multi-agent-rag-customer-support) — **RAG support demo** — Fit: Low. Prototype only; assess quality and tenant isolation.
46. [emarco177/langgraph-customer-support](https://github.com/emarco177/langgraph-customer-support) — **Support agent demo** — Fit: Low. Prototype/reference only.
47. [ANI-IN/Multi-Agent-Customer-Support](https://github.com/ANI-IN/Multi-Agent-Customer-Support) — **Support agent demo** — Fit: Low. Prototype/reference only.
48. [hiteshchoudhary/AI-ticket-system](https://github.com/hiteshchoudhary/AI-ticket-system) — **AI ticket demo** — Fit: Low. Demo candidate; inspect code quality before using.
49. [muesli/beehive](https://github.com/muesli/beehive) — **Automation framework** — Fit: Low. General automation; not a direct fit.
50. [zapier/AutomationBench](https://github.com/zapier/AutomationBench) — **Automation benchmark** — Fit: Low. Benchmark/reference only; no runtime integration.

## Architecture decision

- Keep Next.js 15 / React 19 / TypeScript for the web application.
- Keep Supabase Auth, Postgres, RLS, and Edge Functions as the data and authorization boundary.
- Keep n8n as the current triage orchestration engine until measured evidence justifies a change.
- Avoid introducing multiple competing workflow engines or a second database.
- Rust is an option for a **separate, narrowly scoped service**, not a full rewrite. Potential workloads: CPU-heavy exports/reports, attachment scanning, or high-throughput event processing, but only after profiling proves a bottleneck.
- A Rust service must authenticate service-to-service requests, enforce tenant scoping, use bounded queues/timeouts, emit structured tracing, and never bypass RLS or expose Supabase service-role credentials.
- For a prototype compare Axum + Tokio + SQLx + tower-http + tracing against the existing TypeScript implementation. This is a proposal, not an implemented service.

## Performance change committed

Commit: `4263f8338a9773b5792ff6c0a205843ffa9b1529`

- Cache the locale date formatter rather than constructing one for each timestamp.
- Defer knowledge-base search updates with React `useDeferredValue`.
- Memoize the filtered knowledge-base article list to avoid repeating the scan on unrelated renders.

This is a targeted UI rendering optimization. No benchmark or production build has yet been run; no quantified performance gain is claimed.

## Required audit gates before integration

1. Inspect source, package manifests, releases/commit activity, security advisories, and license files for each shortlisted project.
2. Record exact reusable files/components and required adaptations.
3. Run dependency, license, and security checks before importing anything.
4. Benchmark current behavior before and after each accepted change.
5. Add Rust only after a reproducible benchmark identifies a suitable hot path.
6. Run lint, typecheck, production build, unit tests, tenant-isolation tests, and authenticated end-to-end regression tests before deployment.
