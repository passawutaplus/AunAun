import { describe, expect, it, vi } from "vitest";
import { createSwipeAway } from "../swipeAway";

function setup() {
  const out = { drag: vi.fn(), settle: vi.fn() };
  return { out, g: createSwipeAway(out, () => 300) };
}

describe("createSwipeAway", () => {
  it.each([
    [-1, -150],
    [1, 150],
  ])("leaves on side %i after a long drag", (side, x) => {
    const { g, out } = setup();
    g.down({ x: 0, y: 0, t: 0 });
    expect(g.move({ x, y: 4, t: 400 })).toBe(true);
    expect(out.drag).toHaveBeenLastCalledWith(x);
    g.up(600);
    expect(out.settle).toHaveBeenCalledWith(side);
    expect(g.takeClick(610)).toBe(true);
    expect(g.takeClick(620)).toBe(false);
  });

  it("slides back after a short slow drag, and still does not open the row", () => {
    const { g, out } = setup();
    g.down({ x: 0, y: 0, t: 0 });
    g.move({ x: 50, y: 0, t: 500 });
    g.up(700);
    expect(out.settle).toHaveBeenCalledWith(0);
    expect(g.takeClick(705)).toBe(true);
  });

  it("leaves on a short quick flick, but not when flicked back", () => {
    const a = setup();
    a.g.down({ x: 0, y: 0, t: 0 });
    a.g.move({ x: -50, y: 0, t: 50 });
    a.g.up(60);
    expect(a.out.settle).toHaveBeenCalledWith(-1);
    const b = setup();
    b.g.down({ x: 0, y: 0, t: 0 });
    b.g.move({ x: 200, y: 0, t: 200 });
    b.g.move({ x: 140, y: 0, t: 240 });
    b.g.up(245);
    expect(b.out.settle).toHaveBeenCalledWith(0);
  });

  it("leaves scrolling and taps alone", () => {
    const { g, out } = setup();
    g.down({ x: 0, y: 0, t: 0 });
    expect(g.move({ x: 5, y: 40, t: 50 })).toBe(false);
    expect(g.move({ x: 200, y: 40, t: 90 })).toBe(false);
    g.up(100);
    g.down({ x: 0, y: 0, t: 200 });
    g.up(230);
    expect(out.drag).not.toHaveBeenCalled();
    expect(out.settle).not.toHaveBeenCalled();
    expect(g.takeClick(231)).toBe(false);
  });

  it("slides back when the browser takes the pointer", () => {
    const { g, out } = setup();
    g.down({ x: 0, y: 0, t: 0 });
    g.move({ x: 250, y: 0, t: 100 });
    g.cancel();
    expect(out.settle).toHaveBeenCalledWith(0);
  });
});
