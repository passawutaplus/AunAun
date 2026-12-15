import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { FUTURE_SEEN_KEY, useFutureIsNew } from "../futureSeen";

describe("useFutureIsNew (red dot on Future Feature)", () => {
  beforeEach(() => localStorage.clear());

  it("shows the dot until the Future page has been opened", () => {
    const { result } = renderHook(() => useFutureIsNew());
    expect(result.current).toBe(true);
    act(() => {
      localStorage.setItem(FUTURE_SEEN_KEY, "1");
      window.dispatchEvent(new Event("sc-future-seen"));
    });
    expect(result.current).toBe(false);
  });

  it("shows no dot once seen on this device", () => {
    localStorage.setItem(FUTURE_SEEN_KEY, "1");
    const { result } = renderHook(() => useFutureIsNew());
    expect(result.current).toBe(false);
  });
});
