import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { CHAT } from "../text/chat";
import { CHL } from "../text/chatList";
import { listTime } from "./chatFormat";
import { DEL_D, PIN_D, UNPIN_D } from "./RoomMenu";
import { createRowGesture, ROW_ACTIONS_W, ROW_SLOP } from "./rowGesture";
import type { ChatRoom } from "./useChatStore";
import "../styles/chat-list.css";

const bg = (url: string | null | undefined): CSSProperties | undefined => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/**
 * One chat in the list (owner 2026-12-16): long-press (touch) or right-click / the menu key opens its box; a drag
 * to the left shows Pin and Delete. Shows the pin, an online dot, "typing" dots, the unread count and the
 * "no reply for N days" tag. `snippet` = a search hit: the matching message in place of the last one.
 */
export default function RoomRow({
  room,
  now,
  active,
  pinned,
  online,
  typing,
  noReply,
  tags,
  snippet,
  open,
  onOpenChange,
  onSelect,
  onMenu,
  onPin,
  onDelete,
}: {
  room: ChatRoom;
  now: Date;
  active: boolean;
  pinned: boolean;
  online: boolean;
  typing: boolean;
  noReply: number;
  /** Collab / label tags (kept from the list as it was). */
  tags?: ReactNode;
  snippet?: { before: string; match: string; after: string; at: string; mine: boolean } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: () => void;
  onMenu: () => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  const t = useT(CHAT);
  const tl = useT(CHL);
  const [drag, setDrag] = useState<number | null>(null);
  /** When a finger or pen last went down: the browser's own long-press "contextmenu" after it is not a right-click. */
  const touchAt = useRef(0);
  const cb = useRef({ onMenu, onOpenChange, open });
  cb.current = { onMenu, onOpenChange, open };
  const gesture = useRef<ReturnType<typeof createRowGesture> | null>(null);
  if (!gesture.current) {
    gesture.current = createRowGesture(
      {
        longPress: () => {
          navigator.vibrate?.(8);
          setDrag(null);
          cb.current.onMenu();
        },
        drag: (x) => setDrag(x),
        settle: (o) => {
          setDrag(null);
          if (o !== cb.current.open) cb.current.onOpenChange(o);
        },
      },
      () => cb.current.open,
    );
  }
  useEffect(() => () => gesture.current?.destroy(), []);

  const g = gesture.current;
  const swipeable = !snippet;
  /* A sideways finger move belongs to the row: stop the page or the app around it (Android WebView, a parent pager)
     from taking it, which would cancel the drag. React's touch handlers are passive, so this listens natively. */
  const rowRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !swipeable) return;
    let sx = 0;
    let sy = 0;
    let side: boolean | null = null;
    const start = (e: TouchEvent) => {
      const p = e.touches[0];
      sx = p.clientX;
      sy = p.clientY;
      side = null;
    };
    const move = (e: TouchEvent) => {
      const p = e.touches[0];
      const dx = Math.abs(p.clientX - sx);
      const dy = Math.abs(p.clientY - sy);
      if (side === null && (dx > ROW_SLOP / 2 || dy > ROW_SLOP / 2)) side = dx > dy;
      if (side && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
    };
  }, [swipeable]);

  const offset = drag ?? (open && swipeable ? -ROW_ACTIONS_W : 0);
  const unread = room.unread;
  const label = room.other.name + (unread ? t("unread") : "") + (pinned ? `, ${tl("pinnedTag")}` : "");

  const pointer = swipeable
    ? {
        onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
          if (e.pointerType !== "mouse") touchAt.current = Date.now();
          g.down({ x: e.clientX, y: e.clientY, pointerType: e.pointerType, button: e.button });
        },
        onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
          if (g.move({ x: e.clientX, y: e.clientY }) && !e.currentTarget.hasPointerCapture(e.pointerId)) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* the pointer already went */
            }
          }
        },
        onPointerUp: () => g.up(),
        onPointerCancel: () => g.cancel(),
      }
    : {};

  const onClick = (e: MouseEvent) => {
    if (g.takeClick()) {
      e.preventDefault();
      return;
    }
    if (open) {
      onOpenChange(false);
      return;
    }
    onSelect();
  };
  // Right-click, the menu key and Shift+F10 all arrive here. A touch long-press opens the box from its own timer,
  // so the browser's copy of it (Android) is only stopped.
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (Date.now() - touchAt.current < 1500) return;
    onMenu();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      onOpenChange(false);
    }
  };

  const shown = !!(drag !== null || (open && swipeable));

  return (
    <div className="cl-sw" data-moved={shown || undefined}>
      {swipeable ? (
        <div className="cl-acts" aria-hidden={!open || undefined} data-show={shown || undefined}>
          <button
            type="button"
            className="cl-ab"
            data-k="pin"
            tabIndex={open ? 0 : -1}
            aria-label={pinned ? tl("unpin") : tl("pin")}
            onClick={() => {
              onOpenChange(false);
              onPin();
            }}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d={pinned ? UNPIN_D : PIN_D} />
            </svg>
          </button>
          <button
            type="button"
            className="cl-ab"
            data-k="del"
            tabIndex={open ? 0 : -1}
            aria-label={tl("del")}
            onClick={() => {
              onOpenChange(false);
              onDelete();
            }}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d={DEL_D} />
            </svg>
          </button>
        </div>
      ) : null}
      <button
        ref={rowRef}
        type="button"
        className="ch-row cl-row"
        aria-current={active ? "true" : undefined}
        aria-label={label}
        data-drag={drag !== null || undefined}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        onClick={onClick}
        onContextMenu={onContextMenu}
        onKeyDown={onKeyDown}
        {...pointer}
      >
        <span aria-hidden="true" className="cl-avw">
          <span className="ch-av" style={{ width: 52, height: 52, ...bg(room.other.avatar) }}>
            {room.other.avatar ? null : room.other.name.slice(0, 1).toUpperCase()}
          </span>
          {online ? <span className="cl-on" /> : null}
        </span>
        {online ? <span className="sc-sr">{tl("online")}</span> : null}
        <span className="ch-rt">
          <span className="ch-r1">
            <span className="ch-name" data-unread={unread ? "" : undefined}>
              {room.other.name}
            </span>
            {tags}
            {room.muted ? (
              <svg role="img" aria-label={t("muted")} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="ch-mut">
                <path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8" />
                <path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16" />
              </svg>
            ) : null}
            <span className="ch-time">
              {pinned && !snippet ? (
                <svg aria-hidden="true" className="cl-pin" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M9 3h6l-1 6 3.5 3.2V14H6.5v-1.8L10 9 9 3zM11.2 14h1.6v7h-1.6z" />
                </svg>
              ) : null}
              {listTime(snippet ? snippet.at : room.lastAt, now)}
            </span>
          </span>
          <span className="ch-r2">
            {snippet ? (
              <span className="ch-last">
                {snippet.mine ? t("youPrefix") : ""}
                {snippet.before}
                <mark className="cl-mark">{snippet.match}</mark>
                {snippet.after}
              </span>
            ) : typing ? (
              <span className="ch-last cl-tp">
                <span className="cx-dots" role="img" aria-label={tl("typing")}>
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            ) : (
              <span className="ch-last" data-unread={unread ? "" : undefined}>
                {(room.lastMine && room.last ? t("youPrefix") : "") + room.last}
              </span>
            )}
            {noReply > 0 && !snippet ? <span className="cl-late">{tl("noReplyDays", { n: noReply })}</span> : null}
            {unread > 0 && !snippet ? (
              <span className="cl-n" data-muted={room.muted || undefined} aria-hidden="true">
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </div>
  );
}
