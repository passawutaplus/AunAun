/**
 * Long-press on a chat message (owner 2026-12-12): on touch screens and in the store app the per-message buttons do
 * not sit beside the bubble; holding a message ~450ms opens its box (emoji + actions) instead. A finger that moves
 * more than 10px (a scroll) or lifts early cancels it. The click that follows a long-press is swallowed, so a link or
 * picture under the finger does not open, and the OS menu / text selection (contextmenu) is held back.
 */
import { useEffect, useMemo, useRef, type MouseEvent, type PointerEvent } from "react";
import { isNativeApp } from "@/lib/appShell";

export const LONG_PRESS_MS = 450;
export const LONG_PRESS_SLOP = 10;

type PointLike = { pointerType: string; clientX: number; clientY: number; button?: number };
type Cancelable = { preventDefault: () => void; stopPropagation: () => void };

/** Framework-free core (tested in __tests__/useLongPress.test.ts). */
export function createLongPress<T>(onLong: (item: T) => void, ms = LONG_PRESS_MS, slop = LONG_PRESS_SLOP) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { x: number; y: number } | null = null;
  let fired = false;
  let firedAt = 0;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    start = null;
  };
  return {
    down(e: PointLike, item: T) {
      cancel();
      fired = false;
      // Mouse keeps its hover buttons; only fingers and pens long-press.
      if (e.pointerType === "mouse" || (e.button ?? 0) !== 0) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        timer = undefined;
        start = null;
        fired = true;
        firedAt = Date.now();
        onLong(item);
      }, ms);
    },
    move(e: PointLike) {
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > slop) cancel();
    },
    /** Finger lifted, pointer cancelled (the browser took over to scroll), or the list scrolled. */
    cancel,
    /** Click after a long-press: swallow it (and only that one). */
    click(e: Cancelable) {
      if (!fired) return;
      fired = false;
      if (Date.now() - firedAt > 1500) return;
      e.preventDefault();
      e.stopPropagation();
    },
    /** The OS long-press menu (Android contextmenu): never while a press is pending or just fired. */
    contextMenu(e: Cancelable) {
      if (start || fired) e.preventDefault();
    },
    pending: () => start !== null,
  };
}

/** Touch-first device: the store app, or a screen with no hover (phones, tablets). */
export function isTouchFirst(): boolean {
  if (typeof window === "undefined") return false;
  return isNativeApp() || !!window.matchMedia?.("(hover: none)").matches;
}

/** React wrapper: `bind(item)` gives the handlers for one message row. */
export function useLongPress<T>(onLong: (item: T) => void) {
  const cb = useRef(onLong);
  useEffect(() => {
    cb.current = onLong;
  });
  const lp = useMemo(() => createLongPress<T>((item) => cb.current(item)), []);
  useEffect(() => lp.cancel, [lp]);
  const bind = (item: T) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      lp.down(e, item);
      if (lp.pending()) e.currentTarget.setAttribute("data-press", "");
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      lp.move(e);
      if (!lp.pending()) e.currentTarget.removeAttribute("data-press");
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      lp.cancel();
      e.currentTarget.removeAttribute("data-press");
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      lp.cancel();
      e.currentTarget.removeAttribute("data-press");
    },
    onClickCapture: (e: MouseEvent<HTMLElement>) => lp.click(e),
    onContextMenu: (e: MouseEvent<HTMLElement>) => lp.contextMenu(e),
  });
  return { bind, cancel: lp.cancel };
}
