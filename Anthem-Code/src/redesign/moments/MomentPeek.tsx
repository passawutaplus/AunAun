import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import type { ChatPersonRow } from "@/server/queries/chatRooms";
import type { EventMoment } from "@/server/queries/eventMoments";
import { PEEK_SWIPE_PX } from "../main/peekStore";
import { personName } from "./MomentCard";
import "../styles/peek.css";
import { u } from "../text/ui";

type Props = {
  items: EventMoment[];
  index: number;
  people: Record<string, ChatPersonRow>;
  onIndex: (i: number) => void;
  onClose: () => void;
  onOpen: (i: number) => void;
  onAppreciate: (m: EventMoment) => void;
};

/**
 * Quick view of a moment (owner 2026-12-12): press and hold a card on a phone. Big picture, who and where, ♡ and Open;
 * swipe left or right for the next or previous moment. Same look as the works quick view.
 */
export default function MomentPeek({ items, index, people, onIndex, onClose, onOpen, onAppreciate }: Props) {
  const m = items[index];
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      else if (e.key === "ArrowRight" && index < items.length - 1) onIndex(index + 1);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [index, items.length, onClose, onIndex]);

  if (!m) return null;
  const f = m.media[0];
  const src = f?.kind === "video" ? f.poster : f?.url;
  const name = personName(people[m.user_id]);

  const up = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDrag(0);
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) <= PEEK_SWIPE_PX || Math.abs(dx) <= Math.abs(e.clientY - s.y)) return;
    if (dx < 0 && index < items.length - 1) onIndex(index + 1);
    if (dx > 0 && index > 0) onIndex(index - 1);
  };

  return createPortal(
    <div className="sc-app pk-veil" role="dialog" aria-modal="true" aria-label={m.line || name} onClick={onClose}>
      <div className="pk-card" onClick={(e) => e.stopPropagation()}>
        <div
          className="pk-pic"
          style={{ transform: drag ? `translateX(${drag * 0.5}px) rotate(${drag / 40}deg)` : undefined, transition: drag ? "none" : undefined }}
          onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY, id: e.pointerId })}
          onPointerMove={(e) => {
            const s = start.current;
            if (s && s.id === e.pointerId) setDrag(e.clientX - s.x);
          }}
          onPointerUp={up}
          onPointerCancel={() => {
            start.current = null;
            setDrag(0);
          }}
        >
          {src ? (
            <img
              key={m.id}
              src={proxiedImageUrl(src, 1080)}
              srcSet={proxiedImageSrcSet(src, [640, 828, 1080, 1200]) || undefined}
              sizes="100vw"
              alt={m.line}
              draggable={false}
            />
          ) : null}
        </div>
        <div className="pk-meta">
          <span className="pk-t">{m.line}</span>
          <span className="pk-s">{m.venue_title ? `${name} · ${m.venue_title}` : name}</span>
        </div>
        <div className="pk-bar">
          <button type="button" className="pk-btn" aria-pressed={m.appreciated} aria-label={u("mvAppreciate")} onClick={() => onAppreciate(m)}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={m.appreciated ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
            </svg>
          </button>
          <button type="button" className="pk-open" onClick={() => onOpen(index)}>
            {u("pkOpen")}
          </button>
        </div>
        <span className="pk-n" aria-hidden="true">
          {index + 1} / {items.length}
        </span>
      </div>
    </div>,
    document.body,
  );
}
