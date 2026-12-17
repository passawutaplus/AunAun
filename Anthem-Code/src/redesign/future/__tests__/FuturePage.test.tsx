import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/server/queries/futureWaitlist", () => ({
  getMyWaitlist: vi.fn(async () => []),
  joinWaitlist: vi.fn(),
  leaveWaitlist: vi.fn(),
}));

import FuturePage from "../FuturePage";

type IOCb = (es: Partial<IntersectionObserverEntry>[]) => void;
const observers: { cb: IOCb; els: Element[] }[] = [];

class FakeIO {
  private rec: { cb: IOCb; els: Element[] };
  constructor(cb: IOCb) {
    this.rec = { cb, els: [] };
    observers.push(this.rec);
  }
  observe(el: Element) {
    this.rec.els.push(el);
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

/** show slide k of the deck that holds it, as the observer would when it is 55% in view */
function showSlide(sec: HTMLElement) {
  for (const o of observers) {
    if (o.els.includes(sec))
      o.cb([{ target: sec, isIntersecting: true, intersectionRatio: 1 }]);
  }
}

// Like Chrome: keyframe offsets out of order or past 1 throw, and the whole page falls to the crash screen.
const animate = vi.fn((frames: Keyframe[], opts?: KeyframeAnimationOptions) => {
  let last = 0;
  for (const f of frames ?? []) {
    const o = f.offset;
    if (typeof o === "number") {
      if (o < last || o > 1) throw new TypeError("Offsets must be monotonically non-decreasing.");
      last = o;
    }
  }
  void opts;
  const a = { cancel: vi.fn(), finish: vi.fn(), pause: vi.fn(), currentTime: 0 as number | null };
  return a;
});

beforeEach(() => {
  observers.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", FakeIO);
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
  (Element.prototype as unknown as { animate: typeof animate }).animate =
    animate;
  animate.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <FuturePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FuturePage (Desk and Shops, Dec 17)", () => {
  it("opens on Desk: six tool pages, each held still until its page is on screen, then played", () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { name: /Your back office/ })).toBeTruthy();
    for (const name of ["Desk", "CV", "Quotation", "Mini CRM", "Document", "Income and tax"]) {
      expect(screen.getByRole("button", { name: `Replay ${name}` })).toBeTruthy();
    }
    expect(screen.queryByText(/Jobs/)).toBeNull();
    // before any page is seen, every picture waits at its first frame
    const held = animate.mock.results.filter((r) => r.type === "return").map((r) => r.value as { pause: ReturnType<typeof vi.fn> });
    expect(held.length).toBeGreaterThan(0);
    // every picture finishes within 3 seconds (user, Dec 17)
    const durations = animate.mock.calls.map((c) => Number((c[1] as KeyframeAnimationOptions).duration));
    expect(Math.max(...durations)).toBeLessThanOrEqual(3000);
    // and no picture's keyframes are out of order (Chrome on PC showed the crash page, Dec 17)
    expect(animate.mock.results.every((r) => r.type === "return")).toBe(true);
    expect(held.every((a) => a.pause.mock.calls.length === 1)).toBe(true);
    animate.mockClear();
    const crm = container.querySelector<HTMLElement>('.fs.tslide[data-k="3"]');
    expect(crm).toBeTruthy();
    act(() => showSlide(crm!));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    const played = animate.mock.results.map((r) => r.value as { pause: ReturnType<typeof vi.fn> });
    expect(played.length).toBeGreaterThan(0);
    expect(played.some((a) => a.pause.mock.calls.length === 0)).toBe(true);
  });

  it("shows Desk's two ways to join on its last page", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "I work freelance" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "I run a studio" })).toBeTruthy();
  });

  it("switches the shop front's tabs", () => {
    renderPage();
    fireEvent.click(
      within(
        screen.getAllByRole("group", { name: "Switch view" })[0],
      ).getByRole("button", { name: "Shops" }),
    );
    const commission = screen.getByRole("tab", { name: /Commission/ });
    expect(commission.getAttribute("aria-selected")).toBe("false");
    fireEvent.click(commission);
    expect(commission.getAttribute("aria-selected")).toBe("true");
  });

  it("opens one kind in the Shops list at a time, Original prints first", () => {
    renderPage();
    fireEvent.click(
      within(
        screen.getAllByRole("group", { name: "Switch view" })[0],
      ).getByRole("button", { name: "Shops" }),
    );
    const first = screen.getByRole("button", {
      name: /Original prints & posters/,
    });
    const toys = screen.getByRole("button", { name: /Art toys & figures/ });
    expect(first.getAttribute("aria-expanded")).toBe("true");
    expect(toys.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toys);
    expect(toys.getAttribute("aria-expanded")).toBe("true");
  });
});
