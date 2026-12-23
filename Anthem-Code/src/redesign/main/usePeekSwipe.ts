import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { PEEK_SWIPE_PX } from "./peekStore";

/** Moved further than this (px), a press is a swipe and no longer a tap. */
const TAP_SLOP_PX = 10;

/**
 * Swipe of a quick view (works, moments): anywhere on the screen, not only on the picture (owner 2026-12-23).
 * `veil` goes on the full-screen element, `pic` styles the picture that follows the finger. A tap still reaches the
 * buttons and closes on the empty part; the click some browsers send after a swipe is swallowed.
 */
export function usePeekSwipe(step: (delta: 1 | -1) => void) {
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const pressed = useRef(false);

  const end = () => {
    start.current = null;
    setDrag(0);
  };
  const veil = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      swiped.current = false;
      pressed.current = true;
      // a popup opened from here (React sends its events through too) keeps its own touches
      if ((e.target as Element).closest('[role="dialog"]') !== e.currentTarget) return;
      if (e.isPrimary === false) return end(); // a second finger is not a swipe
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      if (Math.hypot(dx, e.clientY - s.y) > TAP_SLOP_PX) swiped.current = true;
      if (swiped.current) setDrag(dx);
    },
    onPointerUp: (e: PointerEvent) => {
      const s = start.current;
      end();
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      if (Math.abs(dx) > PEEK_SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - s.y)) step(dx < 0 ? 1 : -1);
    },
    onPointerCancel: end,
    onClickCapture: (e: MouseEvent) => {
      // the finger that opened the view is let go over it: some browsers send that as a click here, which closed it
      const opening = !pressed.current && e.detail > 0;
      pressed.current = false;
      if (!swiped.current && !opening) return;
      swiped.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
  const pic: CSSProperties = drag ? { transform: `translateX(${drag * 0.5}px) rotate(${drag / 40}deg)`, transition: "none" } : {};
  return { veil, pic };
}
