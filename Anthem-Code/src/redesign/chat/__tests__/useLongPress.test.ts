import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLongPress, LONG_PRESS_MS } from "../useLongPress";

const touch = (x = 0, y = 0) => ({ pointerType: "touch", clientX: x, clientY: y, button: 0 });
const ev = () => ({ preventDefault: vi.fn(), stopPropagation: vi.fn() });

describe("createLongPress", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("fires after the hold time with the pressed item", () => {
    const onLong = vi.fn();
    const lp = createLongPress<string>(onLong);
    lp.down(touch(), "m1");
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onLong).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLong).toHaveBeenCalledWith("m1");
  });

  it("cancels when the finger lifts early or moves past the slop (a scroll)", () => {
    const onLong = vi.fn();
    const lp = createLongPress<string>(onLong);
    lp.down(touch(), "a");
    lp.cancel();
    lp.down(touch(10, 10), "b");
    lp.move(touch(14, 13)); // 5px: still a press
    lp.move(touch(10, 25)); // 15px: a scroll
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onLong).not.toHaveBeenCalled();
  });

  it("ignores the mouse and non-primary buttons", () => {
    const onLong = vi.fn();
    const lp = createLongPress<string>(onLong);
    lp.down({ pointerType: "mouse", clientX: 0, clientY: 0, button: 0 }, "a");
    lp.down({ pointerType: "touch", clientX: 0, clientY: 0, button: 2 }, "b");
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onLong).not.toHaveBeenCalled();
  });

  it("swallows only the click right after a long-press and blocks the OS menu", () => {
    const lp = createLongPress<string>(() => undefined);
    lp.down(touch(), "a");
    const menu = ev();
    lp.contextMenu(menu);
    expect(menu.preventDefault).toHaveBeenCalled();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    const first = ev();
    lp.click(first);
    expect(first.preventDefault).toHaveBeenCalled();
    expect(first.stopPropagation).toHaveBeenCalled();
    const second = ev();
    lp.click(second);
    expect(second.preventDefault).not.toHaveBeenCalled();
  });

  it("lets a normal tap through", () => {
    const lp = createLongPress<string>(() => undefined);
    lp.down(touch(), "a");
    lp.cancel();
    const click = ev();
    lp.click(click);
    expect(click.preventDefault).not.toHaveBeenCalled();
    const menu = ev();
    lp.contextMenu(menu);
    expect(menu.preventDefault).not.toHaveBeenCalled();
  });
});
