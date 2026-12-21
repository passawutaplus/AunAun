import { describe, expect, it } from "vitest";
import { FIRST_STEP_EVENT_SLUG } from "../openCallFaq";
import { OPEN_CALL_FAQ } from "../../text/openCallFaq";

const all = OPEN_CALL_FAQ.flatMap((i) => [i.q, ...i.a]);

describe("SAMECOR Open Call FAQ", () => {
  it("has the event slug that /opencall points to", () => {
    expect(FIRST_STEP_EVENT_SLUG).toBe("samecor-open-call-2027");
  });

  it("every question has an answer in all three languages", () => {
    for (const item of OPEN_CALL_FAQ) expect(item.a.length).toBeGreaterThan(0);
    for (const e of all) for (const l of ["th", "en", "zh"] as const) expect(e[l].trim()).not.toBe("");
  });

  // Owner 2026-12-21: prize tax is handled privately and never mentioned; no commission claim.
  it("never mentions tax or commission", () => {
    const text = all.flatMap((e) => [e.th, e.en, e.zh]).join("\n");
    expect(text).not.toMatch(/ภาษี|tax|คอมมิชชัน|commission|0%|税|佣金/i);
  });

  it("keeps the campaign dates", () => {
    const th = all.map((e) => e.th).join("\n");
    expect(th).toContain("15 ม.ค. ถึง 25 ก.พ. 2570");
    expect(th).toContain("28 ก.พ. 2570");
  });
});
