import { describe, expect, it } from "vitest";
import { ticketInputSchema } from "../../lib/validation";

describe("ticketInputSchema", () => {
  it("trims and accepts valid ticket input", () => {
    expect(ticketInputSchema.parse({
      subject: "  Login issue  ",
      message: "  I cannot sign in to my account.  "
    })).toEqual({
      subject: "Login issue",
      message: "I cannot sign in to my account."
    });
  });

  it("rejects subjects shorter than four characters", () => {
    expect(ticketInputSchema.safeParse({
      subject: "abc",
      message: "I cannot sign in to my account."
    }).success).toBe(false);
  });

  it("rejects messages shorter than ten characters", () => {
    expect(ticketInputSchema.safeParse({
      subject: "Login issue",
      message: "Too short"
    }).success).toBe(false);
  });

  it("rejects oversized input", () => {
    expect(ticketInputSchema.safeParse({
      subject: "x".repeat(181),
      message: "A valid message with enough characters."
    }).success).toBe(false);
    expect(ticketInputSchema.safeParse({
      subject: "Login issue",
      message: "x".repeat(10001)
    }).success).toBe(false);
  });
});
