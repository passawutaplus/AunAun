import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ prefs: {} as Record<string, unknown>, posted: false, fail: false }));

vi.mock("@/lib/settingsCloudPrefs", () => {
  const cache: Record<string, Record<string, unknown>> = {};
  return {
    cachedCloudPrefs: (uid: string) => cache[uid] ?? {},
    pullCloudPrefs: vi.fn(async (uid: string) => (cache[uid] = { ...db.prefs })),
    pushCloudPrefs: vi.fn(async (uid: string, patch: Record<string, unknown>) => {
      db.prefs = { ...db.prefs, ...patch };
      cache[uid] = db.prefs;
      return true;
    }),
  };
});
vi.mock("@/server/queries/firstWork", () => ({
  hasPostedBefore: vi.fn(async () => {
    if (db.fail) throw new Error("offline");
    return db.posted;
  }),
}));
vi.mock("../../firstwork/useCalm", () => ({ useCookiePending: () => false }));

import { ts } from "../../text/workSafety";
import { WorkSafety } from "../WorkSafety";

let n = 0;
let uid = "";
const shield = () => screen.getByRole("button", { name: ts("about") });
const popup = () => screen.queryByRole("dialog");
const show = (p: Partial<Parameters<typeof WorkSafety>[0]> = {}) => render(<WorkSafety uid={uid} name="mintra.k" isNew free {...p} />);
/** Long enough for the reads and the moment before the popup comes by itself. */
const wait = () => act(() => new Promise((r) => setTimeout(r, 900)));

describe("work safety on New Work", () => {
  beforeEach(() => {
    uid = `member-${++n}`;
    db.prefs = {};
    db.posted = false;
    db.fail = false;
  });
  afterEach(cleanup);

  it("gives the focus back to the shield, also when it is closed the moment it appears", async () => {
    show();
    const closed = new Promise<void>((done) => {
      const mo = new MutationObserver(() => {
        const x = popup()?.querySelector<HTMLButtonElement>(".ws-x");
        if (!x) return;
        mo.disconnect();
        x.click();
        done();
      });
      mo.observe(document.body, { childList: true, subtree: true });
    });
    await closed;
    await waitFor(() => expect(popup()).toBeNull());
    expect(document.activeElement).toBe(shield());
  });

  it("comes by itself for a first-time poster, then never again", async () => {
    show();
    expect(popup()).toBeNull();
    await waitFor(() => expect(popup()).not.toBeNull(), { timeout: 2000 });
    fireEvent.click(screen.getByRole("button", { name: ts("close") }));
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(shield());
    await waitFor(() => expect(db.prefs.workSafetySeen).toBe(true));
    cleanup();
    show();
    await wait();
    expect(popup()).toBeNull();
    fireEvent.click(shield());
    expect(popup()).not.toBeNull();
  });

  it("keeps the other account settings when it is marked as seen", async () => {
    db.prefs = { firstWorkOff: true };
    show();
    fireEvent.click(shield());
    fireEvent.click(screen.getByRole("button", { name: ts("close") }));
    await waitFor(() => expect(db.prefs).toEqual({ firstWorkOff: true, workSafetySeen: true }));
  });

  it.each([
    ["seen on another device", () => (db.prefs = { workSafetySeen: true }), {}],
    ["had a work out before", () => (db.posted = true), {}],
    ["the check failed", () => (db.fail = true), {}],
    ["editing a work", () => undefined, { isNew: false }],
    ["something else is open or already filled in", () => undefined, { free: false }],
  ])("stays quiet: %s", async (_why, set, props) => {
    set();
    show(props);
    await wait();
    expect(popup()).toBeNull();
  });

  it("a tap outside closes it only when it was opened from the shield", async () => {
    show();
    await waitFor(() => expect(popup()).not.toBeNull(), { timeout: 2000 });
    fireEvent.click(document.querySelector(".ws-veil")!);
    expect(popup()).not.toBeNull();
    fireEvent.keyDown(popup()!, { key: "Escape" });
    expect(popup()).toBeNull();
    fireEvent.click(shield());
    fireEvent.click(document.querySelector(".ws-veil")!);
    expect(popup()).toBeNull();
  });

  it("goes through the six pictures to Got it, with the member's name on the first and the last", () => {
    show({ isNew: false });
    fireEvent.click(shield());
    expect(popup()!.textContent).toContain("© mintra.k");
    expect(popup()!.textContent).toContain("All rights reserved · © mintra.k");
    const next = () => screen.getByText(/^(Next|Got it)$/);
    for (let i = 0; i < 5; i++) {
      expect(next().textContent).toBe("Next");
      fireEvent.click(next());
    }
    expect(next().textContent).toBe("Got it");
    fireEvent.click(screen.getByRole("button", { name: ts("back") }));
    expect(next().textContent).toBe("Next");
    fireEvent.keyDown(popup()!, { key: "ArrowRight" });
    fireEvent.click(next());
    expect(popup()).toBeNull();
  });

  it("shows the name as text, never as markup", () => {
    show({ isNew: false, name: "<b>x</b>" });
    fireEvent.click(shield());
    expect(popup()!.textContent).toContain("© <b>x</b>");
  });
});
