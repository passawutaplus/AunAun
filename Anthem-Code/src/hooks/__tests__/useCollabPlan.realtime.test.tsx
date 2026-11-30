import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useCollabPlan } from "../useCollabPlan";

const rt = vi.hoisted(() => ({ opened: 0, closed: 0 }));

vi.mock("@/integrations/supabase/client", () => {
  // Every query resolves empty; the builder chains any method.
  const query = (): unknown =>
    new Proxy(
      {},
      {
        get: (_t, key) => (key === "then" ? (ok: (v: unknown) => void) => ok({ data: null, error: null }) : () => query()),
      },
    );
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    sharedDb: { from: () => query() },
    supabase: {
      from: () => query(),
      channel: () => {
        rt.opened += 1;
        return channel;
      },
      removeChannel: () => {
        rt.closed += 1;
        return Promise.resolve();
      },
    },
  };
});

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "me" } }) }));

describe("useCollabPlan realtime", () => {
  it("subscribes once per room, not once per render", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { rerender, unmount } = renderHook(({ id }) => useCollabPlan(id), { wrapper, initialProps: { id: "room-1" } });
    rerender({ id: "room-1" });
    rerender({ id: "room-1" });
    expect(rt.opened).toBe(1);
    expect(rt.closed).toBe(0);

    rerender({ id: "room-2" });
    expect(rt.opened).toBe(2);
    expect(rt.closed).toBe(1);

    unmount();
    expect(rt.closed).toBe(2);
  });
});
