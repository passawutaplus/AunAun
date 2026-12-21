import { afterEach, describe, expect, it, vi } from "vitest";
import { FIRST_STEP_CLOSES_AT, firstStepBadge, firstStepDaysLeft, firstStepPhase, isFirstStepEnabled, rowHasFirstStep } from "../firstStep";
import { firstStepTagFits, hasFirstStepTag, withFirstStepTag } from "../../upload/firstStepTags";

afterEach(() => vi.unstubAllEnvs());

describe("First Step flag and phase", () => {
  it("is off unless VITE_FIRST_STEP_ENABLED is exactly true", () => {
    vi.stubEnv("VITE_FIRST_STEP_ENABLED", "");
    expect(isFirstStepEnabled()).toBe(false);
    expect(firstStepPhase(Date.parse("2027-01-20T12:00:00+07:00"))).toBe("hidden");
    vi.stubEnv("VITE_FIRST_STEP_ENABLED", "true");
    expect(isFirstStepEnabled()).toBe(true);
  });

  it("is open until the end of 25 Feb 2027 Bangkok time, closed through 28 Feb, then ended", () => {
    expect(firstStepPhase(Date.parse("2026-12-30T10:00:00+07:00"), true)).toBe("open");
    expect(firstStepPhase(Date.parse("2027-02-25T23:59:59+07:00"), true)).toBe("open");
    expect(firstStepPhase(FIRST_STEP_CLOSES_AT, true)).toBe("closed");
    expect(firstStepPhase(Date.parse("2027-02-28T23:59:59+07:00"), true)).toBe("closed");
    expect(firstStepPhase(Date.parse("2027-03-01T00:00:00+07:00"), true)).toBe("ended");
    expect(firstStepPhase(Date.parse("2027-12-31T23:59:59+07:00"), true)).toBe("ended");
    expect(firstStepPhase(Date.parse("2028-01-01T00:00:00+07:00"), true)).toBe("hidden");
    expect(firstStepPhase(Date.parse("2027-03-01T09:00:00+07:00"), false)).toBe("hidden");
  });

  it("counts days left with the last day as 1", () => {
    expect(firstStepDaysLeft(Date.parse("2027-02-25T09:00:00+07:00"))).toBe(1);
    expect(firstStepDaysLeft(Date.parse("2027-02-24T00:00:00+07:00"))).toBe(2);
    expect(firstStepDaysLeft(FIRST_STEP_CLOSES_AT + 1)).toBe(0);
  });
});

describe("#Firststep tag", () => {
  it("finds the tag typed by hand in any case, with or without #", () => {
    expect(hasFirstStepTag("riso, #firststep")).toBe(true);
    expect(hasFirstStepTag("FIRSTSTEP")).toBe(true);
    expect(hasFirstStepTag("first step, riso")).toBe(false);
  });

  it("finds it on a saved work's tags", () => {
    expect(rowHasFirstStep(["riso", "Firststep"])).toBe(true);
    expect(rowHasFirstStep(["riso"])).toBe(false);
    expect(rowHasFirstStep(null)).toBe(false);
  });

  it("adds it once at the end and takes out every spelling of it", () => {
    expect(withFirstStepTag("riso, poster", true)).toBe("riso, poster, Firststep");
    expect(withFirstStepTag("riso, firststep", true)).toBe("riso, Firststep");
    expect(withFirstStepTag("riso, #FirstStep, poster", false)).toBe("riso, poster");
    expect(withFirstStepTag("", true)).toBe("Firststep");
  });

  it("doesn't fit when the work already has 15 other tags", () => {
    const fifteen = Array.from({ length: 15 }, (_, i) => `t${i}`).join(", ");
    expect(firstStepTagFits(fifteen)).toBe(false);
    expect(firstStepTagFits(`${fifteen.split(", ").slice(0, 14).join(", ")}, Firststep`)).toBe(true);
    expect(firstStepTagFits("riso")).toBe(true);
  });
});

describe("First Step badges", () => {
  const winners = { w1: "samecor-pick" } as const;
  const entered = { id: "e1", tags: ["Firststep"] };
  const winner = { id: "w1", tags: ["Firststep"] };

  it("shows nothing while the flag is off", () => {
    expect(firstStepBadge("hidden", winner, winners)).toEqual({ entered: false, prize: null });
  });

  it("shows the badge on every entry until 28 Feb, with the prize once a work is listed", () => {
    expect(firstStepBadge("open", entered, winners)).toEqual({ entered: true, prize: null });
    expect(firstStepBadge("closed", winner, winners)).toEqual({ entered: true, prize: "samecor-pick" });
    expect(firstStepBadge("open", { id: "x", tags: ["riso"] }, winners).entered).toBe(false);
  });

  it("shows nothing on a disqualified work, winner or not", () => {
    expect(firstStepBadge("open", entered, winners, ["e1"]).entered).toBe(false);
    expect(firstStepBadge("ended", winner, winners, ["w1"])).toEqual({ entered: false, prize: null });
  });

  it("keeps badges only on winners from 1 Mar", () => {
    expect(firstStepBadge("ended", entered, winners).entered).toBe(false);
    expect(firstStepBadge("ended", winner, winners)).toEqual({ entered: true, prize: "samecor-pick" });
  });
});
