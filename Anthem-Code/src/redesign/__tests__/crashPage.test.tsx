import { createRef } from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureException } from "@/lib/errorMonitoring";
import { ErrorBoundary } from "@/components/ErrorBoundary";

vi.mock("@/lib/errorMonitoring", () => ({ captureException: vi.fn() }));
// The old crash screen draws on a canvas; only which screen shows matters here.
vi.mock("@/components/HttpErrorPage", () => ({ HttpErrorPage: ({ kind }: { kind?: string }) => <p data-testid="old-crash">{kind}</p> }));

function Boom(): never {
  throw new Error("boom");
}

const crash = () =>
  render(
    <ErrorBoundary>
      <Boom />
    </ErrorBoundary>,
  );

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(captureException).mockClear();
  window.history.replaceState(null, "", "/");
});

describe("ErrorBoundary: crash page of the new design", () => {
  it("shows the new crash page on a page of the new design and still reports the error", () => {
    vi.stubEnv("VITE_REDESIGN", "true");
    const { container } = crash();
    expect(container.querySelector(".sc-crash")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(screen.queryByTestId("old-crash")).toBeNull();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "boom" }),
      expect.objectContaining({ boundary: "app", componentStack: expect.any(String) }),
    );
  });

  it("keeps the old crash page with the flag off", () => {
    vi.stubEnv("VITE_REDESIGN", "false");
    const { container } = crash();
    expect(container.querySelector(".sc-crash")).toBeNull();
    expect(screen.getByTestId("old-crash")).toHaveTextContent("500");
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it("keeps the old crash page on an old page kept under the new design", () => {
    vi.stubEnv("VITE_REDESIGN", "true");
    window.history.replaceState(null, "", "/admin/users");
    const { container } = crash();
    expect(container.querySelector(".sc-crash")).toBeNull();
    expect(screen.getByTestId("old-crash")).toBeInTheDocument();
  });

  it("shows the new version loading in the new look after a stale chunk", () => {
    vi.stubEnv("VITE_REDESIGN", "true");
    // React may run getDerivedStateFromError again on its retry (the reload is already on its way by then),
    // so the state the reload leaves is set directly here.
    const ref = createRef<ErrorBoundary>();
    render(
      <ErrorBoundary ref={ref}>
        <p>page</p>
      </ErrorBoundary>,
    );
    act(() => ref.current!.setState({ hasError: true, reloading: true }));
    expect(screen.getByRole("status")).toHaveTextContent("Loading the new version…");
    expect(document.querySelector(".sc-crash")).not.toBeNull();
    expect(screen.queryByText("page")).toBeNull();
  });
});
