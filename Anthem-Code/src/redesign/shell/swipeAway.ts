/**
 * Drag a notification left or right to remove it (owner 2026-12-22, like the phone's own notification shade).
 * Without React so the rules can be tested:
 * - the row follows the finger (or a mouse with the button down) both ways;
 * - let go past AWAY_SHARE of its width, or with a quick flick, and it leaves on that side; otherwise it slides back;
 * - a drag up or down is left to the list (scrolling), and the click after a drag is swallowed.
 */
export const AWAY_SLOP = 8;
export const AWAY_SHARE = 0.35;
/** px per ms at the end of the drag that counts as a flick, once the row has moved AWAY_FLICK_MIN. */
export const AWAY_FLICK = 0.5;
export const AWAY_FLICK_MIN = 32;
const CLICK_AFTER_MS = 350;

export type SwipeAwayOut = {
  drag: (x: number) => void;
  /** -1 = leaves to the left, 1 = to the right, 0 = slides back. */
  settle: (side: -1 | 0 | 1) => void;
};
type Pt = { x: number; y: number; t: number };

export function createSwipeAway(out: SwipeAwayOut, width: () => number) {
  let start: Pt | null = null;
  let last: Pt | null = null;
  let mode: "idle" | "wait" | "drag" = "idle";
  let speed = 0;
  let draggedAt = -Infinity;

  return {
    down(p: Pt) {
      start = p;
      last = p;
      speed = 0;
      mode = "wait";
      draggedAt = -Infinity;
    },
    /** Returns true while the row is being dragged (the caller then captures the pointer). */
    move(p: Pt): boolean {
      if (!start || !last || mode === "idle") return false;
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      if (mode === "wait") {
        if (Math.abs(dx) < AWAY_SLOP && Math.abs(dy) < AWAY_SLOP) return false;
        if (Math.abs(dy) >= Math.abs(dx)) {
          mode = "idle";
          return false;
        }
        mode = "drag";
      }
      if (p.t > last.t) speed = (p.x - last.x) / (p.t - last.t);
      last = p;
      out.drag(dx);
      return true;
    },
    up(t: number) {
      if (mode === "drag" && start && last) {
        draggedAt = t;
        const dx = last.x - start.x;
        // A finger that rested before letting go is not a flick.
        const v = t - last.t > 80 ? 0 : speed;
        const side = dx < 0 ? -1 : 1;
        const flick = Math.abs(dx) >= AWAY_FLICK_MIN && v * side >= AWAY_FLICK;
        const back = v * side <= -AWAY_FLICK;
        out.settle(
          flick || (!back && Math.abs(dx) >= width() * AWAY_SHARE) ? side : 0,
        );
      }
      mode = "idle";
      start = null;
    },
    /** The browser took the pointer (it started scrolling). */
    cancel() {
      if (mode === "drag") out.settle(0);
      mode = "idle";
      start = null;
    },
    /** For the click that follows a drag: true = do not open the row. */
    takeClick(t: number): boolean {
      const s = t - draggedAt < CLICK_AFTER_MS;
      draggedAt = -Infinity;
      return s;
    },
  };
}
