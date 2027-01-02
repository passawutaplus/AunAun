import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPictureGestures, DOUBLE_SLOP, HOLD_MS, HOLD_SLOP, TAP_MS } from "../usePictureGestures";
import { HOLD_BTN, holdLayout } from "../holdLayout";

const touch = (x = 100, y = 100, pointerId = 1) => ({ pointerType: "touch", pointerId, clientX: x, clientY: y, button: 0 });
const ev = () => ({ preventDefault: vi.fn(), clientX: 5, clientY: 6 });

function setup() {
  const h = { tap: vi.fn(), doubleTap: vi.fn(), hold: vi.fn(), holdMove: vi.fn(), holdEnd: vi.fn() };
  return { h, g: createPictureGestures<string>(h) };
}

describe("picture gestures", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a tap opens after the double-tap wait", () => {
    const { h, g } = setup();
    g.down(touch(), "a");
    g.up(touch());
    expect(h.tap).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TAP_MS);
    expect(h.tap).toHaveBeenCalledWith("a", { x: 100, y: 100 });
    expect(h.doubleTap).not.toHaveBeenCalled();
  });

  it("two quick taps on the same picture like it, without opening", () => {
    const { h, g } = setup();
    g.down(touch(), "a");
    g.up(touch());
    vi.advanceTimersByTime(TAP_MS - 50);
    g.down(touch(110, 105), "a");
    vi.advanceTimersByTime(100); // the first tap's timer is held while the finger is down
    g.up(touch(110, 105));
    vi.advanceTimersByTime(TAP_MS * 2);
    expect(h.doubleTap).toHaveBeenCalledWith("a", { x: 110, y: 105 });
    expect(h.tap).not.toHaveBeenCalled();
  });

  it("second tap too far away or too late is a new tap", () => {
    const { h, g } = setup();
    g.down(touch(), "a");
    g.up(touch());
    g.down(touch(100 + DOUBLE_SLOP + 5, 100), "a");
    g.up(touch(100 + DOUBLE_SLOP + 5, 100));
    vi.advanceTimersByTime(TAP_MS);
    expect(h.doubleTap).not.toHaveBeenCalled();
    expect(h.tap).toHaveBeenCalledTimes(1);
    g.down(touch(), "b");
    g.up(touch());
    vi.advanceTimersByTime(TAP_MS);
    expect(h.tap).toHaveBeenCalledTimes(2);
  });

  it("holding opens the buttons; the finger may slide and lift over one", () => {
    const { h, g } = setup();
    g.down(touch(), "a");
    vi.advanceTimersByTime(HOLD_MS);
    expect(h.hold).toHaveBeenCalledWith("a", { x: 100, y: 100 });
    expect(g.holding()).toBe(true);
    g.move(touch(160, 40));
    expect(h.holdMove).toHaveBeenCalledWith({ x: 160, y: 40 });
    g.up(touch(160, 40));
    expect(h.holdEnd).toHaveBeenCalledWith({ x: 160, y: 40 });
    vi.advanceTimersByTime(TAP_MS);
    expect(h.tap).not.toHaveBeenCalled();
  });

  it("moving more than the slop (a scroll) or a cancel drops the press", () => {
    const { h, g } = setup();
    g.down(touch(), "a");
    g.move(touch(100, 100 + HOLD_SLOP + 1));
    vi.advanceTimersByTime(HOLD_MS);
    g.up(touch(100, 120));
    vi.advanceTimersByTime(TAP_MS);
    g.down(touch(), "a");
    g.cancel();
    vi.advanceTimersByTime(HOLD_MS + TAP_MS);
    expect(h.hold).not.toHaveBeenCalled();
    expect(h.tap).not.toHaveBeenCalled();
  });

  it("the click after a touch is swallowed; a mouse click opens at once", () => {
    const { h, g } = setup();
    g.down(touch(), "a");
    g.up(touch());
    const c = ev();
    g.click(c, "a");
    expect(c.preventDefault).toHaveBeenCalled();
    vi.advanceTimersByTime(TAP_MS);
    expect(h.tap).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    g.down({ pointerType: "mouse", clientX: 5, clientY: 6, button: 0 }, "b");
    g.click(ev(), "b");
    expect(h.tap).toHaveBeenLastCalledWith("b", { x: 5, y: 6 });
    vi.advanceTimersByTime(HOLD_MS);
    expect(h.hold).not.toHaveBeenCalled();
  });

  it("holds back the OS menu while pressing, and always when asked", () => {
    const { g } = setup();
    vi.advanceTimersByTime(5000);
    const free = ev();
    g.contextMenu(free);
    expect(free.preventDefault).not.toHaveBeenCalled();
    g.down(touch(), "a");
    const pressed = ev();
    g.contextMenu(pressed);
    expect(pressed.preventDefault).toHaveBeenCalled();
    const app = createPictureGestures<string>({ tap() {}, doubleTap() {}, hold() {} }, { blockMenu: () => true });
    const e = ev();
    app.contextMenu(e);
    expect(e.preventDefault).toHaveBeenCalled();
  });
});

describe("holdLayout", () => {
  const inside = (p: { x: number; y: number }, vw: number, vh: number) =>
    p.x - HOLD_BTN / 2 >= 0 && p.x + HOLD_BTN / 2 <= vw && p.y - HOLD_BTN / 2 >= 0 && p.y + HOLD_BTN / 2 <= vh;

  it("puts the buttons above the finger, apart from each other", () => {
    const spots = holdLayout(200, 500, 4, 400, 800);
    expect(spots).toHaveLength(4);
    for (const s of spots) expect(s.y).toBeLessThan(500);
    for (let k = 1; k < spots.length; k++) {
      expect(Math.hypot(spots[k].x - spots[k - 1].x, spots[k].y - spots[k - 1].y)).toBeGreaterThanOrEqual(HOLD_BTN);
    }
  });

  it("opens downwards near the top and stays inside the screen at the corners", () => {
    for (const s of holdLayout(200, 30, 3, 400, 800)) expect(s.y).toBeGreaterThan(30);
    for (const [x, y] of [[5, 5], [395, 5], [5, 795], [395, 795]]) {
      for (const s of holdLayout(x, y, 4, 400, 800)) expect(inside(s, 400, 800)).toBe(true);
    }
  });

  it("keeps five buttons (Save image is the fifth) apart wherever the finger is", () => {
    for (const [vw, vh] of [[320, 568], [390, 844], [820, 1180]]) {
      for (let x = 10; x < vw; x += 20) {
        for (let y = 10; y < vh; y += 20) {
          const s = holdLayout(x, y, 5, vw, vh);
          for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) expect(Math.hypot(s[a].x - s[b].x, s[a].y - s[b].y), `${vw} ${x},${y}`).toBeGreaterThanOrEqual(HOLD_BTN - 4);
        }
      }
    }
  });
});
