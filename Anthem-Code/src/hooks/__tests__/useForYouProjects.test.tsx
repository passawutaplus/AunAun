import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Every read takes one tick of 20 ms, so the number of steps in a row shows in the time it takes. */
const STEP = 20;
const db = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]>, recs: [] as { id: string }[], inFlight: 0, most: 0, fail: "" }));

vi.mock("@/integrations/supabase/client", () => {
  const later = (value: unknown) =>
    new Promise((done) => {
      db.inFlight += 1;
      db.most = Math.max(db.most, db.inFlight);
      setTimeout(() => {
        db.inFlight -= 1;
        done(value);
      }, STEP);
    });
  const from = (table: string) => {
    let rows = [...(db.rows[table] ?? [])] as Record<string, unknown>[];
    let one = false;
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
      in: (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
      overlaps: (k: string, v: unknown[]) => ((rows = rows.filter((r) => (r[k] as unknown[]).some((x) => v.includes(x)))), q),
      order: (k: string, o: { ascending: boolean }) => (
        (rows = [...rows].sort((a, b) => (a[k]! < b[k]! ? -1 : a[k]! > b[k]! ? 1 : 0) * (o.ascending ? 1 : -1))), q
      ),
      limit: (n: number) => ((rows = rows.slice(0, n)), q),
      maybeSingle: () => ((one = true), q),
      then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) =>
        later(db.fail === table ? { data: null, error: { message: "boom", code: "500" } } : { data: one ? (rows[0] ?? null) : rows, error: null }).then(ok, no),
    };
    return q;
  };
  return { supabase: { from, rpc: () => later({ data: db.recs, error: null }) } };
});
vi.mock("../useFeedProjectSelect", () => ({ useFeedProjectSelect: () => (rows: unknown) => rows }));

import { useForYouProjects } from "../useProjects";

const cats = ["Graphic / Branding", "Photography", "UI/UX"];
const works = Array.from({ length: 60 }, (_, i) => ({
  id: `w${i}`,
  owner_id: i % 7 === 0 ? "me" : `u${i % 5}`,
  status: i % 11 === 0 ? "Draft" : "Published",
  category: cats[i % 3],
  opportunity_types: i % 4 === 0 ? ["hire"] : [],
  likes: (i * 7) % 13,
  created_at: `2026-12-${String((i % 28) + 1).padStart(2, "0")}T00:00:${String(i).padStart(2, "0")}Z`,
}));

const run = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useForYouProjects("me"), { wrapper });
  await waitFor(() => expect(result.current.isPending).toBe(false), { timeout: 3000 });
  return result.current;
};

beforeEach(() => {
  localStorage.clear();
  Object.assign(db, {
    rows: {
      projects: works,
      project_views: [{ project_id: "w1", user_id: "me", viewed_at: "2" }, { project_id: "w4", user_id: "me", viewed_at: "1" }],
      project_likes: [{ project_id: "w8", user_id: "me" }],
      profiles: [{ user_id: "me", feed_interests: ["UI/UX"] }],
    },
    recs: [{ id: "w9" }, { id: "w3" }],
    inFlight: 0,
    most: 0,
    fail: "",
  });
});

describe("useForYouProjects", () => {
  it("lists published works once each, with the newest and my own among them", async () => {
    const ids = ((await run()).data ?? []).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(["w9", "w3", "w7", "w27"]));
    expect(ids).not.toContain("w0");
  });

  it("reads side by side what does not depend on each other", async () => {
    await run();
    expect(db.most).toBeGreaterThanOrEqual(7); // the five signals plus the newest works and my own
  });

  it("reports a failed works read as an error", async () => {
    db.fail = "projects";
    expect((await run()).isError).toBe(true);
  });
});
