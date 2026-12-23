import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { usePeekSwipe } from "../usePeekSwipe";

function Host({ step, close, like }: { step: (d: 1 | -1) => void; close: () => void; like: () => void }) {
  const swipe = usePeekSwipe(step);
  return (
    <div role="dialog" data-testid="veil" onClick={close} {...swipe.veil}>
      <div onClick={(e) => e.stopPropagation()}>
        <img alt="pic" style={swipe.pic} />
        <button onClick={like}>like</button>
      </div>
    </div>
  );
}
// jsdom has no PointerEvent: a mouse event with a pointer id does the same here
const send = (el: Element, type: string, x: number, y = 10) =>
  fireEvent(el, Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId: 1, isPrimary: true }));
const swipe = (el: Element, from: number, to: number, y = 10) => {
  send(el, "pointerdown", from);
  send(el, "pointermove", to, y);
  send(el, "pointerup", to, y);
  fireEvent.click(el);
};
const setup = () => {
  const f = { step: vi.fn(), close: vi.fn(), like: vi.fn() };
  render(<Host {...f} />);
  return f;
};

describe("usePeekSwipe", () => {
  it("swipes on the empty part of the screen without closing", () => {
    const f = setup();
    swipe(screen.getByTestId("veil"), 300, 180);
    swipe(screen.getByTestId("veil"), 100, 220);
    expect(f.step.mock.calls).toEqual([[1], [-1]]);
    expect(f.close).not.toHaveBeenCalled();
  });
  it("a tap still closes, and a tap on a button still presses it", () => {
    const f = setup();
    swipe(screen.getByTestId("veil"), 100, 103);
    swipe(screen.getByText("like"), 100, 100);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.like).toHaveBeenCalledTimes(1);
    expect(f.step).not.toHaveBeenCalled();
  });
  it("letting go of the press that opened it does not close it", () => {
    const f = setup();
    fireEvent.click(screen.getByTestId("veil"), { detail: 1 });
    expect(f.close).not.toHaveBeenCalled();
  });
  it("up and down does not change the work", () => {
    const f = setup();
    swipe(screen.getByAltText("pic"), 100, 180, 400);
    expect(f.step).not.toHaveBeenCalled();
  });
});
