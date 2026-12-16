import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRowGesture, ROW_ACTIONS_W, ROW_LONG_PRESS_MS } from "../rowGesture";

const timers = {
  set: (fn: () => void, ms: number) => setTimeout(fn, ms),
  clear: (id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>),
};
const touch = (x = 0, y = 0) => ({ x, y, pointerType: "touch", button: 0 });
const mouse = (x = 0, y = 0, button = 0) => ({ x, y, pointerType: "mouse", button });

function setup(open = false) {
  const out = { longPress: vi.fn(), drag: vi.fn(), settle: vi.fn() };
  let isOpen = open;
  const g = createRowGesture(out, () => isOpen, timers);
  return { g, out, setOpen: (v: boolean) => (isOpen = v) };
}

describe("createRowGesture", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("opens the options box after a still touch hold, and swallows the click after it", () => {
    const { g, out } = setup();
    g.down(touch(50, 50));
    vi.advanceTimersByTime(ROW_LONG_PRESS_MS - 1);
    expect(out.longPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(out.longPress).toHaveBeenCalledTimes(1);
    g.up();
    expect(g.takeClick()).toBe(true);
    expect(g.takeClick()).toBe(false);
  });

  it("a quick tap is a plain click", () => {
    const { g, out } = setup();
    g.down(touch());
    g.up();
    vi.advanceTimersByTime(ROW_LONG_PRESS_MS * 2);
    expect(out.longPress).not.toHaveBeenCalled();
    expect(g.takeClick()).toBe(false);
  });

  it("a vertical move is a scroll: no hold, no drag", () => {
    const { g, out } = setup();
    g.down(touch(50, 50));
    expect(g.move({ x: 52, y: 70 })).toBe(false);
    expect(g.move({ x: 0, y: 90 })).toBe(false);
    g.up();
    vi.advanceTimersByTime(ROW_LONG_PRESS_MS * 2);
    expect(out.longPress).not.toHaveBeenCalled();
    expect(out.drag).not.toHaveBeenCalled();
    expect(out.settle).not.toHaveBeenCalled();
  });

  it("a drag left past half the buttons stays open; a short one goes back", () => {
    const { g, out } = setup();
    g.down(touch(200, 50));
    expect(g.move({ x: 120, y: 52 })).toBe(true);
    expect(out.drag).toHaveBeenLastCalledWith(-80);
    g.up();
    expect(out.settle).toHaveBeenLastCalledWith(true);
    expect(g.takeClick()).toBe(true);

    g.down(touch(200, 50));
    g.move({ x: 160, y: 50 });
    g.up();
    expect(out.settle).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(ROW_LONG_PRESS_MS * 2);
    expect(out.longPress).not.toHaveBeenCalled();
  });

  it("never moves right of closed, and slows down past the buttons", () => {
    const { g, out } = setup();
    g.down(touch(100, 0));
    g.move({ x: 160, y: 0 });
    expect(out.drag).toHaveBeenLastCalledWith(0);
    g.move({ x: 100 - ROW_ACTIONS_W - 30, y: 0 });
    expect(out.drag).toHaveBeenLastCalledWith(-ROW_ACTIONS_W - 10);
  });

  it("an open row dragged right closes", () => {
    const { g, out } = setup(true);
    g.down(touch(100, 0));
    g.move({ x: 200, y: 0 });
    expect(out.drag).toHaveBeenLastCalledWith(-ROW_ACTIONS_W + 100);
    g.up();
    expect(out.settle).toHaveBeenLastCalledWith(false);
  });

  it("the mouse can drag but has no long-press; other buttons are ignored", () => {
    const { g, out } = setup();
    g.down(mouse(0, 0));
    vi.advanceTimersByTime(ROW_LONG_PRESS_MS * 2);
    expect(out.longPress).not.toHaveBeenCalled();
    g.move({ x: -100, y: 0 });
    g.up();
    expect(out.settle).toHaveBeenLastCalledWith(true);

    out.drag.mockClear();
    g.down(mouse(0, 0, 2));
    g.move({ x: -100, y: 0 });
    expect(out.drag).not.toHaveBeenCalled();
  });

  it("when the browser takes the pointer, a drag returns to where it started", () => {
    const { g, out } = setup();
    g.down(touch(100, 0));
    g.move({ x: 0, y: 0 });
    g.cancel();
    expect(out.settle).toHaveBeenLastCalledWith(false);
  });
});
