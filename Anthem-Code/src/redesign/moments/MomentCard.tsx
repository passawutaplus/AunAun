import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { DOUBLE_TAP_MS, PEEK_HOLD_MS } from "../main/peekStore";
import type { EventMoment } from "@/server/queries/eventMoments";
import type { ChatPersonRow } from "@/server/queries/chatRooms";
import { u } from "../text/ui";

export const personName = (p: ChatPersonRow | undefined) => p?.username || p?.display_name?.trim() || u("mcUser");

/** Card ratio from the first picture, kept between 3:4 and 4:3 so one very tall photo does not take over the wall. */
export function cardRatio(m: EventMoment): number {
  const f = m.media[0];
  return f?.w && f?.h ? Math.min(4 / 3, Math.max(3 / 4, f.w / f.h)) : 4 / 5;
}

export const Check = () => (
  <svg aria-hidden="true" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export const Play = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#fff">
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
);

/** The cover of a moment (first picture, or the clip's still) for the wall and the small strips. */
export function MomentThumb({ m, width = 640, sizes }: { m: EventMoment; width?: number; sizes?: string }) {
  const f = m.media[0];
  if (!f) return <span className="mo-ph" />;
  const src = f.kind === "video" ? f.poster : f.url;
  return (
    <>
      {src ? (
        <img
          src={proxiedImageUrl(src, width)}
          srcSet={proxiedImageSrcSet(src, [384, 640, 828]) || undefined}
          sizes={sizes ?? "(max-width: 600px) 46vw, 300px"}
          alt=""
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="mo-ph" />
      )}
      {f.kind === "video" ? (
        <span className="mo-play" aria-hidden="true">
          <Play />
        </span>
      ) : null}
    </>
  );
}

export const Heart = ({ size = 64 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
);

type Props = {
  m: EventMoment;
  person: ChatPersonRow | undefined;
  onOpen: () => void;
  /** Phones: two quick taps (heart burst). Only adds ♡, never takes it away. */
  onLike?: () => boolean;
  /** Phones: press and hold = big picture, swipe there for the other moments. */
  onPeek?: () => void;
};

/**
 * Wall card: the picture, then the name (+ Attended tick) with the ♡ count and one line of the person's words.
 * On touch (owner 2026-12-12, like the works grid): tap = open, two taps = ♡, press and hold = quick view.
 */
export default function MomentCard({ m, person, onOpen, onLike, onPeek }: Props) {
  const name = personName(person);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  const lastTap = useRef(0);
  const tapTimer = useRef(0);
  const [burst, setBurst] = useState(0);
  useEffect(
    () => () => {
      window.clearTimeout(hold.current?.timer);
      window.clearTimeout(tapTimer.current);
    },
    [],
  );
  const cancelHold = () => {
    window.clearTimeout(hold.current?.timer);
    hold.current = null;
  };
  const touch = onPeek
    ? {
        "data-own-hold": "",
        onPointerDown: (e: ReactPointerEvent) => {
          if (e.pointerType !== "touch") return;
          held.current = false;
          const timer = window.setTimeout(() => {
            hold.current = null;
            held.current = true;
            lastTap.current = 0;
            navigator.vibrate?.(8);
            onPeek();
          }, PEEK_HOLD_MS);
          hold.current = { timer, x: e.clientX, y: e.clientY };
        },
        onPointerMove: (e: ReactPointerEvent) => {
          const h = hold.current;
          if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) cancelHold();
        },
        onPointerUp: cancelHold,
        onPointerCancel: cancelHold,
        onContextMenu: (e: ReactMouseEvent) => {
          if (held.current || hold.current) e.preventDefault();
        },
      }
    : {};
  const click = (e: ReactMouseEvent) => {
    if (held.current) {
      held.current = false;
      return;
    }
    if (!onLike || (e.nativeEvent as PointerEvent).pointerType !== "touch") return onOpen();
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      window.clearTimeout(tapTimer.current);
      if (onLike()) setBurst((n) => n + 1);
      return;
    }
    lastTap.current = now;
    tapTimer.current = window.setTimeout(() => {
      if (lastTap.current === now) {
        lastTap.current = 0;
        onOpen();
      }
    }, DOUBLE_TAP_MS);
  };
  return (
    <button type="button" className="mo-card" onClick={click} {...touch} aria-label={`${name}: ${m.line}${m.venue_title ? ` · ${u("moAtVenue", { name: m.venue_title })}` : ""}`}>
      <span className="mo-img" style={{ aspectRatio: String(cardRatio(m)) }}>
        <MomentThumb m={m} />
        {burst ? (
          <span key={burst} className="mn-heart">
            <Heart />
          </span>
        ) : null}
        {m.venue_title ? (
          <span className="mo-venue">
            <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
              <circle cx="12" cy="10" r="2.3" />
            </svg>
            <span>{m.venue_title}</span>
          </span>
        ) : null}
      </span>
      <span className="mo-meta">
        <span className="mo-by">
          <b>{name}</b>
          {m.attended ? (
            <i className="mo-ok" title={u("mcAttended")}>
              <Check />
            </i>
          ) : null}
          {m.appreciate_count ? <span className="mo-n">♡ {m.appreciate_count}</span> : null}
        </span>
        <span className="mo-line">{m.line}</span>
      </span>
    </button>
  );
}
