# Acme Support — AI Operations Agent

A forward-deployed engineering case study for an AI-assisted support-ticket triage workflow.

**Status:** prototype / unpublished n8n workflow  
**Orchestration:** n8n Cloud  
**Model provider:** NVIDIA  
**Case-study frontend:** Next.js on Vercel  
**Data:** synthetic test tickets only

## What this demonstrates

- Translating a support-operations problem into workflow requirements.
- Combining model-assisted classification with deterministic decision rules.
- Protecting intake with webhook authentication.
- Routing low-confidence and sensitive tickets to a human.
- Keeping refunds, account changes, and customer replies outside autonomous execution.
- Recording review outcomes and testing failure paths.

## Architecture

1. An authenticated n8n webhook receives a ticket.
2. Input validation and duplicate detection run before model inference.
3. The NVIDIA-backed AI Agent proposes a structured classification.
4. Deterministic rules enforce escalation and confidence thresholds.
5. A separately protected human-review form records approve-for-manual-send or escalation.
6. Results and review status are written to an n8n Data Table.

The Vercel application is a read-only project case study. It does not proxy webhook requests or expose approval URLs, credentials, or model access.

## Current validation evidence

The UI records observed manual scenario tests, not a statistically valid benchmark. Several workflow branches have been exercised with synthetic payloads. The corrected approval, escalation, and timeout paths still require fresh end-to-end confirmation. A 200-ticket labelled holdout benchmark has not yet been run.

## Safety boundaries

- No automatic customer email sending.
- No automatic refunds or account changes.
- Critical or security-sensitive cases require escalation.
- Low-confidence decisions require human review.
- The approval form is protected separately from webhook intake.
- The n8n workflow is intentionally unpublished.

## Local development

Requirements: Node.js 20.9+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deployment

Import this repository into Vercel as a Next.js project. No environment variables are required for the static case-study interface.

## Known limitations

- The ticket source and customer lookup are simulated; no production helpdesk is connected.
- The current test set is small and synthetic.
- Accuracy, time saved, cost per ticket, and business impact have not been measured.
- The approval flow must pass a fresh end-to-end regression before any publication decision.
- This repository does not contain a credential-bearing n8n export.

## Project integrity

This case study distinguishes configured controls, observed tests, pending tests, and unmeasured targets. Do not interpret the dashboard as evidence of production readiness.
