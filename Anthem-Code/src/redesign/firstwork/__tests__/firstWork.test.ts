import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ prefs: {} as Record<string, unknown> }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: async () => ({ data: db.prefs, error: null }),
    from: () => ({
      update: (v: { ui_prefs: Record<string, unknown> }) => ({
        eq: async () => {
          db.prefs = v.ui_prefs;
          return { error: null };
        },
      }),
    }),
  },
}));

import { handFirstWork, isFirstWorkOff, markAsked, peekFirstWork, takeFirstWork, turnOffFirstWork, wasAsked } from "../firstWork";

const day = new Date(2026, 11, 22, 9);
const next = new Date(2026, 11, 23, 9);

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  db.prefs = {};
});

describe("first work prompt", () => {
  it("shows again when the app is opened again, not within the same opening", () => {
    expect(wasAsked("a", true, day)).toBe(false);
    markAsked("a", day);
    expect(wasAsked("a", true, day)).toBe(true);
    sessionStorage.clear(); // the app was closed
    expect(wasAsked("a", true, day)).toBe(false);
  });

  it("on the website a new tab the same day stays quiet", () => {
    markAsked("a", day);
    sessionStorage.clear();
    expect(wasAsked("a", false, day)).toBe(true);
    expect(wasAsked("a", false, next)).toBe(false);
    expect(wasAsked("b", false, day)).toBe(false);
  });

  it("'don't show again' is kept with the account and leaves the other settings alone", async () => {
    db.prefs = { ratingPromptOff: true };
    expect(isFirstWorkOff("a")).toBe(false);
    await turnOffFirstWork("a");
    expect(isFirstWorkOff("a")).toBe(true);
    expect(db.prefs).toEqual({ ratingPromptOff: true, firstWorkOff: true });
  });

  it("hands the picked pictures over once", () => {
    handFirstWork({ files: [], category: "Graphic" });
    expect(peekFirstWork()?.category).toBe("Graphic");
    expect(takeFirstWork()?.category).toBe("Graphic");
    expect(takeFirstWork()).toBeNull();
  });
});
