import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { getWorkLike } from "@/server/queries/work";
import { setWorkLiked } from "@/server/mutations/work";
import { loginHref } from "../lib/loginHref";
import { useShellPanels } from "../shell/panels";
import { PEEK_SWIPE_PX, usePeek } from "./peekStore";
import { useSaveFlow } from "./useSaveFlow";
import "../styles/peek.css";
import { u } from "../text/ui";

const HINT_KEY = "samecor:peek-swipe-hint";

const Svg = ({ children, fill }: { children: React.ReactNode; fill?: string }) => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={fill ?? "none"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

/**
 * Quick view of a work: press and hold a card on a phone. Big picture, who made it, ♡ / save / chat / open;
 * swipe left or right for the next or previous work of the grid. One host for the whole site (RedesignShell).
 */
export default function WorkPeek() {
  const { list, index, step, close } = usePeek();
  const work = index === null ? null : list[index] ?? null;
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const saves = useSaveFlow();
  const { openChat } = useShellPanels();
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [hint, setHint] = useState(false);

  const id = work?.id;
  const likeKey = ["sc-peek-like", id, user?.id ?? ""];
  const { data: like } = useQuery({ queryKey: likeKey, enabled: !!id, queryFn: () => getWorkLike(id!) });
  const liked = !!like?.liked;

  useEffect(() => {
    if (!work) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [work, close, step]);

  // First time only: show that the picture can be swiped.
  const open = !!work;
  useEffect(() => {
    if (!open) return;
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      return;
    }
    setHint(true);
    const t = window.setTimeout(() => setHint(false), 2200);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!work || index === null) return saves.element;

  const toggleLike = () => {
    if (!user) {
      close();
      navigate(loginHref());
      return;
    }
    const next = !liked;
    qc.setQueryData(likeKey, { likes: Math.max(0, (like?.likes ?? 0) + (next ? 1 : -1)), liked: next });
    void setWorkLiked(user.id, work.id, next).catch(() => qc.invalidateQueries({ queryKey: likeKey }));
  };
  const openWork = () => {
    close();
    navigate(`/showcase/${work.id}`, { state: { backgroundLocation: location, scList: list.map((w) => w.id) } });
  };
  const chat = (el: HTMLElement) => {
    if (!user) {
      close();
      navigate(loginHref());
      return;
    }
    if (!work.ownerId || work.ownerId === user.id) return;
    close();
    openChat({ otherId: work.ownerId, work: { id: work.id, title: work.title, cover: proxiedImageUrl(work.cover, 96) } }, el).catch(() => undefined);
  };

  const down = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (s && s.id === e.pointerId) setDrag(e.clientX - s.x);
  };
  const up = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDrag(0);
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > PEEK_SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - s.y)) step(dx < 0 ? 1 : -1);
  };

  return createPortal(
    <div className="sc-app pk-veil" role="dialog" aria-modal="true" aria-label={work.title || u("pkWork")} onClick={close}>
      <div className="pk-card" onClick={(e) => e.stopPropagation()}>
        <div
          className="pk-pic"
          style={{ transform: drag ? `translateX(${drag * 0.5}px) rotate(${drag / 40}deg)` : undefined, transition: drag ? "none" : undefined }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            start.current = null;
            setDrag(0);
          }}
        >
          <img
            key={work.id}
            src={proxiedImageUrl(work.cover, 1080)}
            srcSet={proxiedImageSrcSet(work.cover, [640, 828, 1080, 1200, 1920]) || undefined}
            sizes="100vw"
            alt={work.title}
            draggable={false}
          />
          {hint ? <span className="pk-hint">‹ Swipe ›</span> : null}
        </div>
        <div className="pk-meta">
          <span className="pk-t">{work.title}</span>
          <span className="pk-s">{work.sub}</span>
        </div>
        <div className="pk-bar">
          <button type="button" className="pk-btn" aria-pressed={liked} aria-label={u("pkLike")} onClick={toggleLike}>
            <Svg fill={liked ? "currentColor" : "none"}>
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
            </Svg>
          </button>
          <button type="button" className="pk-btn" aria-pressed={saves.ids.has(work.id)} aria-label={u("pkSave")} onClick={(e) => saves.toggle({ id: work.id, title: work.title }, e.currentTarget)}>
            <Svg fill={saves.ids.has(work.id) ? "currentColor" : "none"}>
              <path d="M6 3h12v18l-6-4.5L6 21z" />
            </Svg>
          </button>
          {work.ownerId && work.ownerId !== user?.id ? (
            <button type="button" className="pk-btn" aria-label={u("pkChat")} onClick={(e) => chat(e.currentTarget)}>
              <Svg>
                <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3v-3H5A1.5 1.5 0 0 1 3.5 15.5V7A1.5 1.5 0 0 1 5 5.5z" />
              </Svg>
            </button>
          ) : null}
          <button type="button" className="pk-open" onClick={openWork}>
            {u("pkOpen")}
          </button>
        </div>
        <span className="pk-n" aria-hidden="true">
          {index + 1} / {list.length}
        </span>
      </div>
      {saves.element}
    </div>,
    document.body,
  );
}
