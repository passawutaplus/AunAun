import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNearViewport } from "../useNearViewport";

type Cb = (entries: Array<{ isIntersecting: boolean }>) => void;
const observers: Array<{ cb: Cb; opts: IntersectionObserverInit | undefined; observed: Element[] }> = [];

class FakeIO {
  rec: { cb: Cb; opts: IntersectionObserverInit | undefined; observed: Element[] };
  constructor(cb: Cb, opts?: IntersectionObserverInit) {
    this.rec = { cb, opts, observed: [] };
    observers.push(this.rec);
  }
  observe(el: Element) {
    this.rec.observed.push(el);
  }
  disconnect() {}
}

function Probe({ show, k }: { show: boolean; k?: string }) {
  const [ref, near] = useNearViewport({ resetKey: k });
  return (
    <div>
      <span data-testid="near">{near ? "yes" : "no"}</span>
      {show ? <section ref={ref} /> : null}
    </div>
  );
}

describe("useNearViewport", () => {
  beforeEach(() => {
    observers.length = 0;
    vi.stubGlobal("IntersectionObserver", FakeIO);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is false until the section comes within the margin, then stays true", () => {
    const { getByTestId } = render(<Probe show />);
    expect(getByTestId("near").textContent).toBe("no");
    expect(observers[0].opts?.rootMargin).toBe("800px 0px 800px 0px");
    act(() => observers[0].cb([{ isIntersecting: false }]));
    expect(getByTestId("near").textContent).toBe("no");
    act(() => observers[0].cb([{ isIntersecting: true }]));
    expect(getByTestId("near").textContent).toBe("yes");
  });

  it("watches an element that mounts later (after the work loads)", () => {
    const { rerender, getByTestId } = render(<Probe show={false} />);
    expect(observers).toHaveLength(0);
    rerender(<Probe show />);
    expect(observers).toHaveLength(1);
    act(() => observers[0].cb([{ isIntersecting: true }]));
    expect(getByTestId("near").textContent).toBe("yes");
  });

  it("starts over for another work", () => {
    const { rerender, getByTestId } = render(<Probe show k="a" />);
    act(() => observers[0].cb([{ isIntersecting: true }]));
    rerender(<Probe show k="b" />);
    expect(getByTestId("near").textContent).toBe("no");
  });
});
