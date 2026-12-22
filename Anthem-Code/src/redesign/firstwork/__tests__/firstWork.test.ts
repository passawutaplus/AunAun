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

import { isFirstWorkOff, markAsked, putOffFirstWork, saidLaterBefore, useFirstWorkStart, wasAsked } from "../firstWork";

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
    await putOffFirstWork("a", true);
    expect(isFirstWorkOff("a")).toBe(true);
    expect(db.prefs).toEqual({ ratingPromptOff: true, firstWorkLater: true, firstWorkOff: true });
  });

  it("offers \"don't show again\" only after a first \"later\"", async () => {
    expect(saidLaterBefore("a")).toBe(false);
    await putOffFirstWork("a", false);
    expect(saidLaterBefore("a")).toBe(true);
    expect(isFirstWorkOff("a")).toBe(false);
  });

  it("opens straight on the form from another page", () => {
    useFirstWorkStart.getState().open({ files: [], category: "Graphic" });
    expect(useFirstWorkStart.getState().start?.category).toBe("Graphic");
    useFirstWorkStart.getState().close();
    expect(useFirstWorkStart.getState().start).toBeNull();
  });
});
