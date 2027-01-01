import { isLightData } from "@/lib/imageProxy";

/**
 * Video covers on the home grid (owner 2027-01-01, "เล่นอัตโนมัติแบบวนลูปเหมือน Pinterest"): a card's silent
 * clip plays only while at least half of it is on screen, at most MAX_PLAYING at once, and pauses when it
 * scrolls away or the tab is hidden. Data saver, a slow connection or "reduce motion" keep the first frame.
 */
const MAX_PLAYING = 4;
const visible = new Map<HTMLVideoElement, number>();
const playing = new Set<HTMLVideoElement>();
let io: IntersectionObserver | null = null;
let hiddenHooked = false;

export function coverClipsAllowed(): boolean {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return false;
  if (isLightData()) return false;
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function pause(v: HTMLVideoElement) {
  playing.delete(v);
  if (!v.paused) v.pause();
}

/** The most visible cards play; the rest wait. */
function settle() {
  if (typeof document !== "undefined" && document.hidden) {
    [...playing].forEach(pause);
    return;
  }
  const best = [...visible.entries()]
    .filter(([, r]) => r >= 0.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_PLAYING)
    .map(([v]) => v);
  const keep = new Set(best);
  [...playing].forEach((v) => (keep.has(v) ? null : pause(v)));
  for (const v of best) {
    if (playing.has(v)) continue;
    playing.add(v);
    if (v.preload !== "auto") v.preload = "auto";
    const p = v.play();
    // Autoplay refused (an older WebView): the card keeps its first frame.
    if (p) p.catch(() => playing.delete(v));
  }
}

function observer(): IntersectionObserver {
  if (io) return io;
  io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target as HTMLVideoElement;
        if (e.isIntersecting) visible.set(v, e.intersectionRatio);
        else visible.delete(v);
      }
      settle();
    },
    { threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  if (!hiddenHooked && typeof document !== "undefined") {
    hiddenHooked = true;
    document.addEventListener("visibilitychange", settle);
  }
  return io;
}

/** Watch a card's clip; the returned function stops watching (unmount). */
export function watchCoverClip(v: HTMLVideoElement): () => void {
  const ob = observer();
  ob.observe(v);
  return () => {
    ob.unobserve(v);
    visible.delete(v);
    pause(v);
    settle();
  };
}
