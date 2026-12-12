import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { getWork } from "@/server/queries/work";

const ID = /^\/showcase\/([^/?#]+)\/?$/;

/** The work a press is on: a /showcase/<id> link, or a card holding one. */
function workIdAt(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target : null;
  if (!el) return null;
  const a = el.closest<HTMLAnchorElement>("a[href^='/showcase/']") ?? el.closest(".mn-tile, [data-work-card]")?.querySelector<HTMLAnchorElement>("a[href^='/showcase/']");
  const m = a?.getAttribute("href")?.match(ID);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Speed (owner 2026-12-12: "opening a work is slow"): when a finger or the mouse goes down on a work, start
 * loading the work page code and the work itself, so both are ready (or nearly) by the time the tap opens it.
 */
export function useWarmWorkOnPress(qc: QueryClient) {
  useEffect(() => {
    const warmed = new Set<string>();
    const onDown = (e: PointerEvent) => {
      const id = workIdAt(e.target);
      if (!id || warmed.has(id)) return;
      warmed.add(id);
      void import("../pages/Work");
      void qc.prefetchQuery({ queryKey: ["sc-work", id], queryFn: () => getWork(id), staleTime: 60_000 });
    };
    document.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    return () => document.removeEventListener("pointerdown", onDown, { capture: true });
  }, [qc]);
}
