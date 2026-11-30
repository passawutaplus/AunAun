import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PushAskMoment } from "@/lib/pushAsk";
import { PushAskBox } from "../shell/PushAskBox";

const state = { moment: null as PushAskMoment | null, busy: false, turnOn: vi.fn(), dismiss: vi.fn() };
vi.mock("@/components/push/usePushAsk", () => ({ usePushAsk: () => state }));

beforeEach(() => {
  state.moment = null;
  state.busy = false;
  state.turnOn.mockClear();
  state.dismiss.mockClear();
});

describe("PushAskBox (push opt-in in the new look)", () => {
  it("stays closed until an ask comes in", () => {
    const { container } = render(<PushAskBox />);
    expect(container.firstChild).toBeNull();
  });

  it("shows the ask for each moment with short copy and no hiring words", () => {
    for (const m of ["welcome", "chat", "follow", "post"] as const) {
      state.moment = m;
      const { unmount } = render(<PushAskBox />);
      const box = screen.getByRole("dialog");
      expect(box.textContent).not.toMatch(/จ้าง|รับเงิน/);
      expect(screen.getByRole("button", { name: "Turn on" })).toBe(document.activeElement);
      unmount();
    }
  });

  it("Turn on / Not now / Esc", () => {
    state.moment = "chat";
    render(<PushAskBox />);
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    expect(state.turnOn).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(state.dismiss).toHaveBeenCalledTimes(2);
  });

  it("keeps the box while turning on", () => {
    state.moment = "post";
    state.busy = true;
    render(<PushAskBox />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(state.dismiss).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Turn on" })).toBeDisabled();
  });
});
