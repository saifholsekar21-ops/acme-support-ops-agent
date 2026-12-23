# Helpdesk workspace features

## Customer portal
- Create tickets through the existing `submit-ticket` Edge Function and n8n/NVIDIA triage pipeline.
- View only tickets owned by the signed-in customer.
- Read and send customer-visible replies.
- Read published knowledge-base articles.
- Submit one 1–5 rating and optional comment after a ticket is resolved or closed.

## Agent workspace
- View the shared support queue.
- Assign tickets to an agent and/or team.
- Change ticket status (new, awaiting review, escalated, open, in progress, resolved, closed).
- Send public replies and add staff-only internal notes.
- Review AI triage and keep approval/escalation human-controlled.

## Admin workspace
- Promote customer accounts to support agent and demote agents to customer.
- Create teams and manage agent membership.
- Manage knowledge-base drafts. Only admins can publish articles.
- Review analytics, feedback and SLA status.

## SLA policy
Targets are elapsed hours, not business hours:
- Critical: first response 15 minutes; resolution 4 hours.
- High: first response 1 hour; resolution 24 hours.
- Medium: first response 4 hours; resolution 72 hours.
- Low: first response 8 hours; resolution 120 hours.

The database sets deadlines on ticket creation and recalculates them when AI triage changes priority. Only a staff-authored public reply counts as the first response; customer replies and internal notes do not. Resolving/closing records resolution time. Reopening a resolved ticket starts a new resolution window.

## Security model
- Browser writes to the new tables are revoked; the browser receives SELECT only where RLS allows it.
- All mutations use the JWT-protected `ticket-operations` Edge Function.
- The function checks the signed-in user's profile role before every staff/admin operation.
- Customers see only their own ticket comments, and only non-internal comments.
- Customer role changes are not available through browser SQL; only admins can promote/demote users through the Edge Function.
- Supabase secret/service-role credentials remain server-side.

## Current product boundaries
- Public replies are visible in the customer portal; outbound email notifications are not implemented.
- File attachments are not implemented.
- Analytics currently summarizes the latest 1,000 tickets.
- SLA timers use elapsed hours, not a business-hours calendar.
