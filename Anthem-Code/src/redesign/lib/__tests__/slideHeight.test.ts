import { afterEach, describe, expect, it, vi } from "vitest";
import { slideHeight, slideMs } from "../slideHeight";

afterEach(() => vi.unstubAllGlobals());

describe("slideHeight", () => {
  it("takes longer for longer texts, up to a limit", () => {
    expect(slideMs(82, 182)).toBe(325);
    expect(slideMs(900, 82)).toBe(520);
  });
  it("finishes at once with reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const el = document.createElement("div");
    el.animate = vi.fn();
    const done = vi.fn();
    slideHeight(el, 0, 100, done);
    expect(el.animate).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledOnce();
  });
  it("a second press cancels the first slide, whose end is never reported", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const el = document.createElement("div");
    const runs: { cancel: () => void; onfinish: (() => void) | null }[] = [];
    el.animate = vi.fn(() => {
      const a = { cancel: vi.fn(), onfinish: null };
      runs.push(a);
      return a as unknown as Animation;
    });
    const first = vi.fn();
    const second = vi.fn();
    slideHeight(el, 0, 100, first);
    slideHeight(el, 40, 0, second);
    expect(runs[0].cancel).toHaveBeenCalledOnce();
    runs[1].onfinish?.();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
