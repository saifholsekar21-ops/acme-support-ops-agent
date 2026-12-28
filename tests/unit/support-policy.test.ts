import { describe, expect, it } from "vitest";
import {
  canAccessTicket,
  canAddInternalNote,
  canAssignTicket,
  canChangeTicketStatus,
  canCreateTicket,
  canDecideTicketReview,
  canManageKnowledge,
  canManageTeams,
  canManageUsers,
  canPublishKnowledge,
  canSubmitFeedback,
  shouldRequireHumanReview
} from "../../supabase/functions/_shared/support-policy";

describe("support authorization policy", () => {
  it("restricts ticket creation to customers", () => {
    expect(canCreateTicket("customer")).toBe(true);
    expect(canCreateTicket("agent")).toBe(false);
    expect(canCreateTicket("admin")).toBe(false);
  });

  it("allows customers to access only their own tickets", () => {
    expect(canAccessTicket("customer", "customer-a", "customer-a")).toBe(true);
    expect(canAccessTicket("customer", "customer-a", "customer-b")).toBe(false);
    expect(canAccessTicket("agent", "agent-a", "customer-b")).toBe(true);
    expect(canAccessTicket("admin", "admin-a", "customer-b")).toBe(true);
  });

  it("keeps internal notes staff-only", () => {
    expect(canAddInternalNote("customer")).toBe(false);
    expect(canAddInternalNote("agent")).toBe(true);
    expect(canAddInternalNote("admin")).toBe(true);
  });

  it("restricts feedback to the ticket owner after resolution", () => {
    expect(canSubmitFeedback("customer-a", "customer-a", "resolved")).toBe(true);
    expect(canSubmitFeedback("customer-a", "customer-b", "resolved")).toBe(false);
    expect(canSubmitFeedback("customer-a", "customer-a", "open")).toBe(false);
  });

  it("allows staff status changes but reserves critical closure for admins", () => {
    expect(canChangeTicketStatus("customer", "Low", "closed")).toBe(false);
    expect(canChangeTicketStatus("agent", "High", "in_progress")).toBe(true);
    expect(canChangeTicketStatus("agent", "Critical", "closed")).toBe(false);
    expect(canChangeTicketStatus("admin", "Critical", "closed")).toBe(true);
  });

  it("allows assignment only for staff", () => {
    expect(canAssignTicket("customer")).toBe(false);
    expect(canAssignTicket("agent")).toBe(true);
  });

  it("restricts user and team administration to admins", () => {
    expect(canManageUsers("agent")).toBe(false);
    expect(canManageUsers("admin")).toBe(true);
    expect(canManageTeams("agent")).toBe(false);
    expect(canManageTeams("admin")).toBe(true);
  });

  it("allows agents to maintain drafts but only admins to publish knowledge", () => {
    expect(canManageKnowledge("agent")).toBe(true);
    expect(canPublishKnowledge("agent")).toBe(false);
    expect(canPublishKnowledge("admin")).toBe(true);
  });

  it("requires staff, a reviewable state, and a safe decision", () => {
    expect(canDecideTicketReview("customer", "awaiting_review", "Low", "approve")).toBe(false);
    expect(canDecideTicketReview("agent", "triage_pending", "Low", "approve")).toBe(false);
    expect(canDecideTicketReview("agent", "pending", "Medium", "approve")).toBe(true);
    expect(canDecideTicketReview("agent", "awaiting_review", "Critical", "approve")).toBe(false);
    expect(canDecideTicketReview("agent", "awaiting_review", "Critical", "escalate")).toBe(true);
    expect(canDecideTicketReview("agent", "awaiting_review", "High", "approve", "refund_manual_review")).toBe(false);
    expect(canDecideTicketReview("admin", "awaiting_human_triage", "High", "approve")).toBe(true);
  });
});

describe("AI triage human-review threshold", () => {
  it("requires human review for low confidence, critical, security, or model-requested review", () => {
    expect(shouldRequireHumanReview(0.74, false, false, "Medium")).toBe(true);
    expect(shouldRequireHumanReview(0.75, false, false, "Medium")).toBe(false);
    expect(shouldRequireHumanReview(0.99, false, false, "Critical")).toBe(true);
    expect(shouldRequireHumanReview(0.99, false, true, "Low")).toBe(true);
    expect(shouldRequireHumanReview(0.99, true, false, "Low")).toBe(true);
  });
});
