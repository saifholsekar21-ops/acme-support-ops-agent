export type SupportRole = "admin" | "agent" | "customer" | string;

const STAFF_ROLES = new Set(["admin", "agent"]);
const TICKET_REVIEW_STATES = new Set(["pending", "awaiting_review", "awaiting_human_triage"]);
const CLOSED_STATES = new Set(["resolved", "closed"]);

export function shouldRequireHumanReview(
  confidence: number,
  requested: boolean,
  securityFlag: boolean,
  priority: string
): boolean {
  return requested || securityFlag || priority === "Critical" || confidence < 0.75;
}

export function isStaffRole(role: SupportRole): boolean {
  return STAFF_ROLES.has(role);
}

export function isAdminRole(role: SupportRole): boolean {
  return role === "admin";
}

export function canCreateTicket(role: SupportRole): boolean {
  return role === "customer";
}

export function canReviewTicket(role: SupportRole): boolean {
  return isStaffRole(role);
}

export function canAccessTicket(role: SupportRole, actorId: string, ownerId: string): boolean {
  return isStaffRole(role) || actorId === ownerId;
}

export function canAddInternalNote(role: SupportRole): boolean {
  return isStaffRole(role);
}

export function canSubmitFeedback(actorId: string, ownerId: string, status: string): boolean {
  return actorId === ownerId && CLOSED_STATES.has(status);
}

export function canChangeTicketStatus(role: SupportRole, priority: string, nextStatus: string): boolean {
  if (!isStaffRole(role)) return false;
  if (priority === "Critical" && CLOSED_STATES.has(nextStatus)) return isAdminRole(role);
  return true;
}

export function canAssignTicket(role: SupportRole): boolean {
  return isStaffRole(role);
}

export function canManageUsers(role: SupportRole): boolean {
  return isAdminRole(role);
}

export function canManageTeams(role: SupportRole): boolean {
  return isAdminRole(role);
}

export function canManageKnowledge(role: SupportRole): boolean {
  return isStaffRole(role);
}

export function canPublishKnowledge(role: SupportRole): boolean {
  return isAdminRole(role);
}

export function canDecideTicketReview(
  role: SupportRole,
  status: string,
  priority: string,
  decision: string,
  aiAction: string | null = null
): boolean {
  if (!canReviewTicket(role) || !TICKET_REVIEW_STATES.has(status)) return false;
  if (decision !== "approve" && decision !== "escalate") return false;
  if (priority === "Critical" && decision === "approve") return false;
  if (aiAction === "refund_manual_review" && decision === "approve") return false;
  return true;
}
