const EASE = "cubic-bezier(.22, 1, .36, 1)";
const running = new WeakMap<HTMLElement, Animation>();

/** The height now on screen, also in the middle of a slide. */
export const heightNow = (el: HTMLElement): number =>
  el.getBoundingClientRect().height;

/** Longer texts take a little longer, never slow (ms). */
export const slideMs = (from: number, to: number): number =>
  Math.round(Math.min(520, 280 + Math.abs(to - from) * 0.45));

/**
 * Slides `el` from one height to another (event page: "Show more", FAQ; owner 2026-12-23). `to` left out: the height
 * its own styles give it now. Pressed again half-way, it turns round from where it is. At once with reduced motion.
 */
export function slideHeight(
  el: HTMLElement,
  from: number,
  to?: number,
  done?: () => void,
): void {
  running.get(el)?.cancel();
  const end = to ?? heightNow(el);
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (still || !el.animate || Math.abs(end - from) < 1) {
    done?.();
    return;
  }
  const at = (h: number) => ({
    height: `${h}px`,
    maxHeight: "none",
    overflow: "hidden",
  });
  const a = el.animate([at(from), at(end)], {
    duration: slideMs(from, end),
    easing: EASE,
    fill: "forwards",
  });
  running.set(el, a);
  a.onfinish = () => {
    if (running.get(el) === a) running.delete(el);
    // Held at the end until `done` has run (a FAQ answer is hidden then), so the full text never flashes back.
    done?.();
    a.cancel();
  };
}
