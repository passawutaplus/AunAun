import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { tu } from "../text/upload";
import { mediaSrc } from "../upload/BasicEditor";
import type { Media } from "../upload/model";
import { moveItem, slotAt } from "./moveItem";
import { PickFirstWork } from "./PickFirstWork";

/** Hold this long on a phone, then drag (a shorter touch still scrolls the form or picks the picture). */
const HOLD_MS = 260;
const SETTLE_MS = 180;

type Drag = { from: number; to: number; dx: number; dy: number; settling: boolean };
type Slot = { left: number; top: number; width: number; height: number };
type Props = {
  ids: string[];
  media: Record<string, Media>;
  /** The picture shown large above. */
  shown: string | null;
  onShow: (id: string) => void;
  onOrder: (ids: string[]) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onAdd: (files: File[]) => void;
};

/** Small pictures of the work: the first is the cover, hold and drag to change the order (owner 2026-12-22). */
export function PictureStrip({ ids, media, shown, onShow, onOrder, onRemove, onRetry, onAdd }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const slots = useRef<Slot[]>([]);
  const press = useRef<{ id: number; from: number; x: number; y: number; timer: number; on: boolean } | null>(null);
  const settle = useRef(0);
  /** The tap that ends a drag must not also pick the picture. */
  const skipClick = useRef(false);

  // Once a picture is held, the finger moves it and not the form. (React's own touch listeners cannot stop scrolling.)
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      if (press.current?.on) e.preventDefault();
    };
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, []);
  useEffect(
    () => () => {
      window.clearTimeout(settle.current);
      if (press.current) window.clearTimeout(press.current.timer);
    },
    [],
  );
  // A picture added or removed while one is held: put it down.
  const key = ids.join();
  useLayoutEffect(() => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setDrag(null);
  }, [key]);

  const lift = (el: HTMLElement, pointerId: number) => {
    const p = press.current;
    if (!p) return;
    p.on = true;
    slots.current = [...(list.current?.querySelectorAll<HTMLElement>("[data-pic]") ?? [])].map((li) => {
      const r = li.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    try {
      el.setPointerCapture(pointerId);
    } catch {
      /* the finger has just left */
    }
    navigator.vibrate?.(12);
    setDrag({ from: p.from, to: p.from, dx: 0, dy: 0, settling: false });
  };
  const down = (e: ReactPointerEvent<HTMLElement>, from: number) => {
    if (e.button !== 0 || !e.isPrimary || ids.length < 2 || drag) return;
    const el = e.currentTarget;
    const id = e.pointerId;
    skipClick.current = false;
    press.current = { id, from, x: e.clientX, y: e.clientY, timer: 0, on: false };
    if (e.pointerType !== "mouse") press.current.timer = window.setTimeout(() => lift(el, id), HOLD_MS);
  };
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!p.on) {
      if (Math.hypot(dx, dy) < 6) return;
      if (e.pointerType === "mouse") lift(e.currentTarget, e.pointerId);
      else {
        window.clearTimeout(p.timer);
        press.current = null;
      }
      return;
    }
    const own = slots.current[p.from];
    if (!own) return;
    const to = slotAt(slots.current, own.left + own.width / 2 + dx, own.top + own.height / 2 + dy);
    setDrag({ from: p.from, to, dx, dy, settling: false });
  };
  const up = (e: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    window.clearTimeout(p.timer);
    press.current = null;
    if (!p.on || !drag) return;
    skipClick.current = true;
    const to = cancelled ? p.from : drag.to;
    const a = slots.current[p.from];
    const b = slots.current[to];
    setDrag({ from: p.from, to, dx: a && b ? b.left - a.left : 0, dy: a && b ? b.top - a.top : 0, settling: true });
    settle.current = window.setTimeout(() => {
      setDrag(null);
      if (to !== p.from) onOrder(moveItem(ids, p.from, to));
    }, SETTLE_MS);
  };

  /** Where picture `i` is drawn while another one is moved: one place along, to make room. */
  const styleOf = (i: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translate(${drag.dx}px, ${drag.dy}px) scale(${drag.settling ? 1 : 1.1})` };
    const at = i > drag.from && i <= drag.to ? i - 1 : i < drag.from && i >= drag.to ? i + 1 : i;
    const a = slots.current[i];
    const b = slots.current[at];
    return a && b ? { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px)` } : undefined;
  };
  const cover = drag ? (moveItem(ids, drag.from, drag.to)[0] ?? null) : (ids[0] ?? null);

  return (
    <div className="fw-pics">
      <ul ref={list} className={drag ? "fw-strip fw-dragging" : "fw-strip"} aria-label={tu("qkPics")}>
        {ids.map((id, i) => {
          const m = media[id];
          const held = drag?.from === i;
          return (
            <li key={id} data-pic="" className={["fw-th", shown === id ? "fw-th-on" : "", held ? "fw-th-held" : "", held && drag?.settling ? "fw-th-settle" : ""].filter(Boolean).join(" ")} style={styleOf(i)}>
              {m?.error ? (
                <button type="button" className="fw-th-b fw-th-err" onClick={() => onRetry(id)}>
                  {tu("beRetry")}
                </button>
              ) : (
                <button
                  type="button"
                  className="fw-th-b"
                  aria-label={tu(i === 0 ? "qkPicCover" : "qkPic", { n: i + 1 })}
                  aria-pressed={shown === id}
                  aria-busy={m?.progress != null}
                  style={m ? { backgroundImage: `url("${mediaSrc(m, 200)}")` } : undefined}
                  onPointerDown={(e) => down(e, i)}
                  onPointerMove={move}
                  onPointerUp={(e) => up(e)}
                  onPointerCancel={(e) => up(e, true)}
                  onContextMenu={(e) => e.preventDefault()}
                  onKeyDown={(e) => {
                    const to = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : -1;
                    if (to < 0 || to >= ids.length) return;
                    e.preventDefault();
                    onOrder(moveItem(ids, i, to));
                  }}
                  onClick={() => {
                    if (skipClick.current) skipClick.current = false;
                    else onShow(id);
                  }}
                />
              )}
              {id === cover ? (
                <span className="fw-th-cover" aria-hidden="true">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <path d="M3.5 17l5-5 4 4 3-2.5 5 4.5" />
                  </svg>
                  {tu("qkCover")}
                </span>
              ) : null}
              <button type="button" className="fw-th-x" aria-label={tu("qkRemove", { n: i + 1 })} onClick={() => onRemove(id)}>
                <span>
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </span>
              </button>
            </li>
          );
        })}
        <li className="fw-th">
          <PickFirstWork className="fw-th-b fw-th-add" label="+" ariaLabel={tu("qkAdd")} onPicked={onAdd} />
        </li>
      </ul>
      {ids.length > 1 ? <p className="fw-hint">{tu("qkOrderHint")}</p> : null}
    </div>
  );
}
