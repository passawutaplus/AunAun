import { useEffect, useState } from "react";

/** The nearest ancestor that scrolls (the work overlay scrolls inside itself), or null for the page itself. */
export function scrollParentOf(el: Element | null): Element | null {
  for (let p = el?.parentElement ?? null; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if (oy === "auto" || oy === "scroll" || oy === "overlay") return p;
  }
  return null;
}

/**
 * Speed: `near` turns true once the element given to `ref` comes within `margin` px of the visible area (and
 * stays true), so a section below the fold fetches its data only when the reader is about to reach it — use it
 * as `enabled` for its useQuery. `ref` is a callback ref, so an element that mounts later (after the work has
 * loaded) is still watched. Starts over when `resetKey` changes (another work swapped in place). Without
 * IntersectionObserver it is true as soon as the element is there.
 */
export function useNearViewport(opts: { margin?: number; resetKey?: unknown } = {}): [(el: Element | null) => void, boolean] {
  const margin = opts.margin ?? 800;
  const [el, setEl] = useState<Element | null>(null);
  const [near, setNear] = useState(false);
  const [seenKey, setSeenKey] = useState(opts.resetKey);
  if (seenKey !== opts.resetKey) {
    setSeenKey(opts.resetKey);
    setNear(false);
  }
  useEffect(() => {
    if (near || !el) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { root: scrollParentOf(el), rootMargin: `${margin}px 0px ${margin}px 0px` },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, el, margin, seenKey]);
  return [setEl, near];
}

/**
 * Speed: true a little after the page has painted (an idle moment, at most `ms` later), so work that does not
 * show at the top (the view count, likes for the big view, the ‹ › list) never competes with the first picture.
 * The wait starts once `start` is true (the work has loaded), not when the page mounts.
 */
export function useAfterFirstPaint(ms = 1500, resetKey?: unknown, start = true): boolean {
  const [ready, setReady] = useState(false);
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setReady(false);
  }
  useEffect(() => {
    if (ready || !start) return;
    let idle = 0;
    const timer = window.setTimeout(() => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) idle = ric(() => setReady(true), { timeout: 500 });
      else setReady(true);
    }, ms);
    return () => {
      window.clearTimeout(timer);
      const cic = (window as Window & { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback;
      if (idle && cic) cic(idle);
    };
  }, [ready, ms, seenKey, start]);
  return ready;
}
