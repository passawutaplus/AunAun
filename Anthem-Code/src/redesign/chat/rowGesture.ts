/**
 * Chat list row gestures (owner 2026-12-16), without React so the rules can be tested:
 * - touch / pen: hold still for LONG_PRESS_MS → the chat's options box;
 * - drag left (finger, or a mouse with the button down) → the row slides and shows Pin and Delete on the right;
 *   let go past half the buttons' width and it stays open, otherwise it slides back;
 * - a drag up or down is left to the page (scrolling), and the click after a drag or a long-press is swallowed.
 */
export const ROW_LONG_PRESS_MS = 450;
/** Movement (px) before we decide whether the finger is scrolling or swiping. */
export const ROW_SLOP = 8;
/** Width (px) of the Pin and Delete buttons behind a row. */
export const ROW_ACTIONS_W = 124;

export type RowGestureOut = {
  longPress: () => void;
  /** Row offset while dragging: 0 (closed) … -ROW_ACTIONS_W (open), a little more with resistance. */
  drag: (offset: number) => void;
  /** Drag ended: stay open or close. */
  settle: (open: boolean) => void;
};

export type RowPointer = { x: number; y: number; pointerType: string; button?: number };

type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (id: unknown) => void };
const realTimers: Timers = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (id) => window.clearTimeout(id as number),
};

export function createRowGesture(out: RowGestureOut, isOpen: () => boolean, timers: Timers = realTimers, width = ROW_ACTIONS_W) {
  let start: RowPointer | null = null;
  let base = 0;
  let mode: "idle" | "wait" | "drag" | "scroll" = "idle";
  let offset = 0;
  let timer: unknown = null;
  let swallow = false;

  const stopTimer = () => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
  const clamp = (v: number) => {
    if (v > 0) return 0;
    // Past the buttons the row moves at a third of the finger's speed.
    if (v < -width) return -width + (v + width) / 3;
    return v;
  };

  return {
    down(p: RowPointer) {
      if (p.pointerType === "mouse" && (p.button ?? 0) !== 0) return;
      start = p;
      base = isOpen() ? -width : 0;
      offset = base;
      mode = "wait";
      swallow = false;
      stopTimer();
      if (p.pointerType !== "mouse") {
        timer = timers.set(() => {
          timer = null;
          if (mode !== "wait") return;
          mode = "idle";
          start = null;
          swallow = true;
          out.longPress();
        }, ROW_LONG_PRESS_MS);
      }
    },
    /** Returns true once the row is being dragged (the caller can then capture the pointer). */
    move(p: Pick<RowPointer, "x" | "y">): boolean {
      if (!start || mode === "idle" || mode === "scroll") return false;
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      if (mode === "wait") {
        if (Math.abs(dx) < ROW_SLOP && Math.abs(dy) < ROW_SLOP) return false;
        stopTimer();
        if (Math.abs(dy) >= Math.abs(dx)) {
          mode = "scroll";
          return false;
        }
        mode = "drag";
      }
      offset = clamp(base + dx);
      out.drag(offset);
      return true;
    },
    up() {
      stopTimer();
      if (mode === "drag") {
        swallow = true;
        out.settle(offset < -width / 2);
      }
      mode = "idle";
      start = null;
    },
    /** The browser took the pointer (it started scrolling): a drag goes back to where it was. */
    cancel() {
      stopTimer();
      if (mode === "drag") out.settle(base < 0);
      mode = "idle";
      start = null;
    },
    /** For the click that follows: true = it was a drag or a long-press, so do not open the chat. */
    takeClick(): boolean {
      const s = swallow;
      swallow = false;
      return s;
    },
    destroy() {
      stopTimer();
    },
  };
}

export type RowGesture = ReturnType<typeof createRowGesture>;
