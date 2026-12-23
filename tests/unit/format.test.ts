import { describe, expect, it } from "vitest";
import { formatLabel } from "../../lib/format";

describe("formatLabel", () => {
  it("converts underscore-separated values into readable labels", () => {
    expect(formatLabel("awaiting_human_triage")).toBe("Awaiting Human Triage");
  });

  it("preserves single-word labels while capitalizing the first letter", () => {
    expect(formatLabel("critical")).toBe("Critical");
  });
});
