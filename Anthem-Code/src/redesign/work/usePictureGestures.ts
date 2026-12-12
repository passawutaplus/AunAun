/**
 * Pictures on the Work page (owner 2026-12-12, store app and touch screens): one tap opens the big view, a double
 * tap likes that picture, and holding a picture ~450ms opens the round action buttons around the finger.
 *
 * Fingers and pens go through pointer events: a tap waits TAP_MS for a second tap before it opens, a finger that moves
 * more than HOLD_SLOP (a scroll), a cancelled pointer or a scroll drops the press. The click that follows a touch is
 * ignored (the pointer events already handled it). A mouse click opens at once, and a keyboard Enter is left to the
 * picture's own key handler. After a hold, the finger may slide onto a button and lift there (`holdMove`/`holdEnd`).
 */
import { useEffect, useMemo, useRef, type MouseEvent, type PointerEvent } from "react";
import { isNativeApp } from "@/lib/appShell";

export const TAP_MS = 250;
export const HOLD_MS = 450;
export const HOLD_SLOP = 10;
/** How far apart the two taps of a double tap may land. */
export const DOUBLE_SLOP = 40;

export type Pt = { x: number; y: number };
type PointLike = { pointerType: string; pointerId?: number; clientX: number; clientY: number; button?: number };
type Cancelable = { preventDefault: () => void; clientX?: number; clientY?: number };

export type GestureHandlers<T> = {
  tap: (item: T, at: Pt) => void;
  doubleTap: (item: T, at: Pt) => void;
  hold: (item: T, at: Pt) => void;
  /** The finger moves after a hold (to light the button under it). */
  holdMove?: (at: Pt) => void;
  /** The finger lifts after a hold (over a button: run it). */
  holdEnd?: (at: Pt) => void;
};

const far = (a: Pt, b: Pt, d: number) => Math.hypot(a.x - b.x, a.y - b.y) > d;

/** Framework-free core (tested in __tests__/pictureGestures.test.ts). */
export function createPictureGestures<T>(h: GestureHandlers<T>, opts: { blockMenu?: () => boolean } = {}) {
  let press: { item: T; at: Pt; id: number | undefined } | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  let lastTap: { item: T; at: Pt; timer: ReturnType<typeof setTimeout> | undefined } | null = null;
  let touchAt = -Infinity;

  const clearHold = () => {
    if (holdTimer !== undefined) clearTimeout(holdTimer);
    holdTimer = undefined;
  };
  const dropTap = () => {
    if (lastTap?.timer !== undefined) clearTimeout(lastTap.timer);
    lastTap = null;
  };
  const drop = () => {
    clearHold();
    press = null;
    held = false;
    dropTap();
  };

  return {
    down(e: PointLike, item: T) {
      if (e.pointerType === "mouse" || (e.button ?? 0) !== 0) return;
      touchAt = Date.now();
      clearHold();
      held = false;
      const at = { x: e.clientX, y: e.clientY };
      press = { item, at, id: e.pointerId };
      // A first tap is waiting: hold its timer until this finger lifts (it may be the second tap).
      if (lastTap?.timer !== undefined) {
        clearTimeout(lastTap.timer);
        lastTap.timer = undefined;
      }
      holdTimer = setTimeout(() => {
        holdTimer = undefined;
        held = true;
        dropTap();
        h.hold(item, at);
      }, HOLD_MS);
    },
    move(e: PointLike) {
      if (!press || (e.pointerId !== undefined && press.id !== undefined && e.pointerId !== press.id)) return;
      const at = { x: e.clientX, y: e.clientY };
      if (held) h.holdMove?.(at);
      else if (far(at, press.at, HOLD_SLOP)) drop();
    },
    up(e: PointLike) {
      if (!press || (e.pointerId !== undefined && press.id !== undefined && e.pointerId !== press.id)) return;
      const at = { x: e.clientX, y: e.clientY };
      const { item } = press;
      clearHold();
      press = null;
      touchAt = Date.now();
      if (held) {
        held = false;
        h.holdEnd?.(at);
        return;
      }
      if (lastTap && lastTap.item === item && !far(at, lastTap.at, DOUBLE_SLOP)) {
        dropTap();
        h.doubleTap(item, at);
        return;
      }
      dropTap();
      const tap = { item, at, timer: undefined as ReturnType<typeof setTimeout> | undefined };
      tap.timer = setTimeout(() => {
        lastTap = null;
        h.tap(item, at);
      }, TAP_MS);
      lastTap = tap;
    },
    /** Pointer cancelled (the browser took the finger to scroll) or the page scrolled. A hold already shown stays. */
    cancel() {
      if (held) {
        clearHold();
        press = null;
        held = false;
        return;
      }
      drop();
    },
    /** Click: a touch's click was handled by the pointer events; a mouse click opens at once. */
    click(e: Cancelable, item: T) {
      if (Date.now() - touchAt < 1000) {
        e.preventDefault();
        return;
      }
      h.tap(item, { x: e.clientX ?? 0, y: e.clientY ?? 0 });
    },
    /** The OS long-press menu: never in the store app, nor while a finger is on a picture. */
    contextMenu(e: Cancelable) {
      if (press || held || Date.now() - touchAt < 1000 || opts.blockMenu?.()) e.preventDefault();
    },
    /** A hold is under way (the finger is still down after the buttons appeared). */
    holding: () => held,
    pending: () => press !== null,
    dispose: drop,
  };
}

/**
 * React wrapper: `bind(item)` gives one picture's handlers. Moves, lifts and cancels are read on the window (a touch
 * stays with the picture it started on, and the finger may end over the buttons drawn above it).
 */
export function usePictureGestures<T>(handlers: GestureHandlers<T>) {
  const cb = useRef(handlers);
  useEffect(() => {
    cb.current = handlers;
  });
  const g = useMemo(
    () =>
      createPictureGestures<T>(
        {
          tap: (i, at) => cb.current.tap(i, at),
          doubleTap: (i, at) => cb.current.doubleTap(i, at),
          hold: (i, at) => cb.current.hold(i, at),
          holdMove: (at) => cb.current.holdMove?.(at),
          holdEnd: (at) => cb.current.holdEnd?.(at),
        },
        { blockMenu: isNativeApp },
      ),
    [],
  );
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => g.move(e);
    const up = (e: globalThis.PointerEvent) => g.up(e);
    const cancel = () => g.cancel();
    const scroll = () => {
      if (g.pending() && !g.holding()) g.cancel();
    };
    // While the buttons are up under a still-down finger, the page must not scroll away from them.
    const touchMove = (e: TouchEvent) => {
      if (g.holding()) e.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("scroll", scroll, true);
    document.addEventListener("touchmove", touchMove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("scroll", scroll, true);
      document.removeEventListener("touchmove", touchMove);
      g.dispose();
    };
  }, [g]);
  return (item: T) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => g.down(e, item),
    onClick: (e: MouseEvent<HTMLElement>) => g.click(e, item),
    onContextMenu: (e: MouseEvent<HTMLElement>) => g.contextMenu(e),
    "data-gesture": "",
  });
}
