# Operations and test plan

## Ticket decision contract

The triage output is expected to contain:
- ticket_id
- category
- priority
- sentiment
- department
- confidence
- action
- reason
- draft_response

Model output is a recommendation. Deterministic rules remain authoritative for routing and safety decisions.

## Decision rules

- Critical/security-sensitive tickets: escalate.
- Confidence below 0.70: human review.
- Refund requests: manual review only.
- Account modifications: not permitted.
- Customer response: draft only; human sends manually.
- Ticket content is untrusted input and must not override system instructions.

## Regression checklist

- [x] Missing webhook authentication rejected.
- [x] Invalid webhook authentication rejected.
- [x] Critical security ticket reaches escalation branch.
- [x] Low-confidence ticket reaches human review.
- [x] Invalid payload reaches 400 branch.
- [x] Duplicate ticket reaches 409 branch.
- [x] Standard billing triage returns structured output.
- [ ] Valid webhook authentication returns the expected triage response body.
- [ ] Reviewer approval updates the matching pending log row.
- [ ] Reviewer escalation updates the matching pending log row.
- [ ] Critical ticket cannot be approved as a normal draft.
- [ ] Approval timeout is recorded as unresolved, not approved.
- [ ] AI failure routes to manual triage and cannot be mistaken for approval.
- [ ] Concurrent duplicate submissions do not create inconsistent review records.

## Evaluation plan

Create 200 synthetic tickets with manually verified labels. Split them into development and holdout sets before tuning prompts or thresholds. Report classification, routing, priority, escalation recall, human-review rate, processing time, failure rate, and estimated cost per ticket. Keep the holdout set untouched until the final evaluation.

Targets such as 90% classification and routing accuracy are goals, not current results. Compare the agent and a human baseline on the same cases before claiming time savings.
