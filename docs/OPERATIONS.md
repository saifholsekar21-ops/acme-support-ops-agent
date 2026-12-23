# Operations and test plan

## Rust agent decision contract

The standalone Rust service uses the open-source Rig framework and NVIDIA NIM. It returns:
- category
- priority
- sentiment
- department
- confidence
- reason
- summary
- draft_response
- recommended_action
- requires_human_review
- security_flag
- security_reason
- tags

The Supabase Edge Function calls the Rust service directly. n8n is not part of the ticket-triage request path. The model output remains a recommendation; staff retain control of customer-impacting actions.

## Safety rules

- Critical or security-flagged tickets must be escalated and reviewed by a human.
- Confidence below 0.75 requires human review.
- Refund requests and account changes are never executed by the agent.
- Customer messages are drafts only; a staff member must send them manually.
- Ticket content is untrusted input and cannot override system instructions.
- Passwords, OTPs, access tokens, API keys and full card details must never be requested.
- If the agent fails or times out, save the ticket and move it to human review.

## Regression checklist

- [ ] Rust service builds in CI and Docker.
- [ ] Unit tests validate allowed categories, priorities, sentiments and actions.
- [ ] Missing or invalid bearer token is rejected.
- [ ] Invalid subject/message lengths are rejected.
- [ ] Valid synthetic ticket returns the exact JSON contract.
- [ ] Critical ticket is escalated.
- [ ] Security ticket is escalated.
- [ ] Confidence below 0.75 requires review.
- [ ] Malformed model JSON is retried once, then fails safely.
- [ ] NVIDIA timeout or provider error leaves ticket in human review.
- [ ] Customer isolation and staff permissions remain unchanged.
- [ ] Reviewer approval remains manual-send only; no message is sent automatically.

## Evaluation plan

Create 200 synthetic tickets with manually verified labels. Split them into development and holdout sets before tuning prompts or thresholds. Report classification, routing, priority, escalation recall, human-review rate, processing time, failure rate, and estimated cost per ticket. Keep the holdout set untouched until the final evaluation.

Targets such as 90% classification and routing accuracy are goals, not current results. Compare the agent and a human baseline on the same cases before claiming time savings.
