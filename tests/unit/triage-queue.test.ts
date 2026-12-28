import { describe, expect, it } from "vitest";
import { triageAttemptsExhausted, triageRetryDelaySeconds } from "../../supabase/functions/_shared/triage-queue";

describe("triage queue retry policy", () => {
  it("uses bounded exponential backoff", () => {
    expect(triageRetryDelaySeconds(1)).toBe(30);
    expect(triageRetryDelaySeconds(2)).toBe(60);
    expect(triageRetryDelaySeconds(3)).toBe(120);
    expect(triageRetryDelaySeconds(20)).toBe(3600);
  });

  it("normalizes invalid attempt counts safely", () => {
    expect(triageRetryDelaySeconds(0)).toBe(30);
    expect(triageRetryDelaySeconds(Number.NaN)).toBe(30);
  });

  it("marks jobs exhausted at the configured attempt limit", () => {
    expect(triageAttemptsExhausted(4, 5)).toBe(false);
    expect(triageAttemptsExhausted(5, 5)).toBe(true);
    expect(triageAttemptsExhausted(6, 5)).toBe(true);
  });
});
