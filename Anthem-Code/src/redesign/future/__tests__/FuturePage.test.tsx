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

const animate = vi.fn(() => ({ cancel: vi.fn(), finish: vi.fn() }));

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

describe("FuturePage (prototype Dec 15)", () => {
  it("has two tools slides in Jobs and plays a tool's motion when its slide is on screen", () => {
    const { container } = renderPage();
    expect(screen.getAllByText("SAMECOR tools for you")).toHaveLength(2);
    for (const name of ["Quotation", "Document", "Tax", "Mini CRM"]) {
      expect(
        screen.getByRole("button", { name: `Replay ${name}` }),
      ).toBeTruthy();
    }
    const tools = container.querySelector<HTMLElement>(
      '.fs.tslide[data-k="3"]',
    );
    expect(tools).toBeTruthy();
    act(() => showSlide(tools!));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(animate).toHaveBeenCalled();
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
