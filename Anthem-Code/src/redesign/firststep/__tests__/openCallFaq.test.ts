import { describe, expect, it } from "vitest";
import { FIRST_STEP_EVENT_SLUG, FIRST_STEP_FAQ } from "../openCallFaq";

describe("SAMECOR Open Call FAQ", () => {
  it("has the event slug that /opencall points to", () => {
    expect(FIRST_STEP_EVENT_SLUG).toBe("samecor-open-call-2027");
  });

  it("every question has an answer", () => {
    for (const item of FIRST_STEP_FAQ) {
      expect(item.q.trim()).not.toBe("");
      expect(item.a.length).toBeGreaterThan(0);
    }
  });

  // Owner 2026-12-21: prize tax is handled privately and never mentioned; no 0% commission claim.
  it("never mentions tax or commission", () => {
    const text = FIRST_STEP_FAQ.flatMap((i) => [i.q, ...i.a]).join("\n");
    expect(text).not.toMatch(/ภาษี|tax|คอมมิชชัน|commission|0%/i);
  });

  it("keeps the campaign dates", () => {
    const text = FIRST_STEP_FAQ.flatMap((i) => i.a).join("\n");
    expect(text).toContain("15 ม.ค. ถึง 25 ก.พ. 2570");
    expect(text).toContain("28 ก.พ. 2570");
  });
});
