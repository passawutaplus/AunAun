import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { AWAY_SLOP, createSwipeAway } from "./swipeAway";

const OUT_MS = 200;
const CLOSE_MS = 240;
const calm = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Slides one row off to a side, then closes the gap so the rows below move up. Used by the drag, the Delete key and
 * "clear all" (`wait` staggers the rows). Resolves when the space is closed.
 */
export function sendAway(
  el: HTMLElement,
  side: -1 | 1,
  wait = 0,
): Promise<void> {
  const row = el.firstElementChild as HTMLElement | null;
  if (!row || calm()) {
    el.style.display = "none";
    return Promise.resolve();
  }
  return new Promise((done) => {
    window.setTimeout(() => {
      row.style.transition = `transform ${OUT_MS}ms ease-in, opacity ${OUT_MS}ms ease-in`;
      row.style.transform = `translateX(${side * 110}%)`;
      row.style.opacity = "0";
      window.setTimeout(() => {
        el.style.height = `${el.offsetHeight}px`;
        void el.offsetHeight; // start the height transition from the real height
        el.style.transition = `height ${CLOSE_MS}ms cubic-bezier(.2,.8,.2,1)`;
        el.style.height = "0px";
        window.setTimeout(done, CLOSE_MS);
      }, OUT_MS);
    }, wait);
  });
}

/** Back in place, e.g. when the removal could not be saved. */
export function bringBack(el: HTMLElement) {
  el.removeAttribute("style");
  el.firstElementChild?.removeAttribute("style");
}

type Props = {
  /** The row has left: remove it. A rejection brings the row back. */
  onAway: () => Promise<void>;
  /** The keyboard removed the row: move the focus on. */
  onKeyAway: (el: HTMLElement) => void;
  children: ReactNode;
};

/** Wraps one notification so it can be dragged off to either side (see swipeAway.ts); Delete does the same. */
export default function SwipeRow({ onAway, onKeyAway, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const gone = useRef(false);
  const away = useRef(onAway);
  away.current = onAway;

  const leave = (side: -1 | 1) => {
    const el = ref.current;
    if (!el || gone.current) return;
    gone.current = true;
    void sendAway(el, side)
      .then(() => away.current())
      .catch(() => {
        gone.current = false;
        bringBack(el);
      });
  };

  const gesture = useRef<ReturnType<typeof createSwipeAway> | null>(null);
  if (!gesture.current) {
    const row = () => ref.current?.firstElementChild as HTMLElement | null;
    gesture.current = createSwipeAway(
      {
        drag: (x) => {
          const r = row();
          if (!r) return;
          r.style.transition = "none";
          r.style.transform = `translateX(${x}px)`;
          r.style.opacity = String(
            Math.max(0.25, 1 - Math.abs(x) / (r.offsetWidth || 1)),
          );
        },
        settle: (side) => {
          if (side) {
            leave(side);
            return;
          }
          const r = row();
          if (!r) return;
          r.style.transition =
            "transform .28s cubic-bezier(.2,.8,.2,1), opacity .28s ease";
          r.style.transform = "";
          r.style.opacity = "";
        },
      },
      () => ref.current?.offsetWidth ?? 0,
    );
  }
  const g = gesture.current;

  /* A sideways finger move belongs to the row: stop the page or the app around it from taking it, which would cancel
     the drag. React's touch handlers are passive, so this listens natively (same as chat/RoomRow). */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let sx = 0;
    let sy = 0;
    let side: boolean | null = null;
    const start = (e: TouchEvent) => {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      side = null;
    };
    const move = (e: TouchEvent) => {
      const dx = Math.abs(e.touches[0].clientX - sx);
      const dy = Math.abs(e.touches[0].clientY - sy);
      if (side === null && (dx > AWAY_SLOP / 2 || dy > AWAY_SLOP / 2))
        side = dx > dy;
      if (side && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
    };
  }, []);

  return (
    <div
      ref={ref}
      className="nt-sw"
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        if (
          gone.current ||
          !e.isPrimary ||
          (e.pointerType === "mouse" && e.button !== 0)
        )
          return;
        g.down({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      }}
      onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
        if (
          !g.move({ x: e.clientX, y: e.clientY, t: e.timeStamp }) ||
          e.currentTarget.hasPointerCapture(e.pointerId)
        )
          return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* the pointer already went */
        }
      }}
      onPointerUp={(e) => g.up(e.timeStamp)}
      onPointerCancel={() => g.cancel()}
      onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e: MouseEvent) => {
        if (!g.takeClick(e.timeStamp)) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== "Delete" && e.key !== "Backspace") return;
        e.preventDefault();
        if (gone.current) return;
        onKeyAway(e.currentTarget);
        leave(1);
      }}
    >
      {children}
    </div>
  );
}
