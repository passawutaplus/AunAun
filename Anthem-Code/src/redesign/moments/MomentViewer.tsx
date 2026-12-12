import { useEffect, useRef, useState } from "react";
import { proxiedImageUrl } from "@/lib/imageProxy";
import type { ChatPersonRow } from "@/server/queries/chatRooms";
import type { EventMoment } from "@/server/queries/eventMoments";
import { Check, personName } from "./MomentCard";
import { enLang, u } from "../text/ui";
import { formatShortDate, getLang } from "@/lib/i18n";

type Props = {
  items: EventMoment[];
  index: number;
  people: Record<string, ChatPersonRow>;
  total: number;
  userId: string | undefined;
  canRemoveAny: boolean;
  onIndex: (i: number) => void;
  onClose: () => void;
  onAppreciate: (m: EventMoment) => void;
  onReport: (m: EventMoment) => void;
  onRemove: (m: EventMoment) => void;
};

const two = (n: number) => String(n).padStart(2, "0");
/** "6 Dec 2026" (Thai and English, as the mock); 中文 "2026年12月6日". */
const day = (iso: string) =>
  getLang() === "zh" ? formatShortDate(iso) : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * One moment as a gallery plate (owner 2026-12-06: not a review card): the picture in a white mat, the person's line as
 * the title, a small label (Seen by / Posted / Verified), then Appreciate · Report. Swipe or ← → for the next one.
 */
export default function MomentViewer({ items, index, people, total, userId, canRemoveAny, onIndex, onClose, onAppreciate, onReport, onRemove }: Props) {
  const m = items[index];
  const [shot, setShot] = useState(0);
  const shotRef = useRef(0);
  shotRef.current = shot;
  const start = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setShot(0), [m?.id]);
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const n = items[index]?.media.length ?? 1;
      const shot = shotRef.current;
      if (e.key === "ArrowLeft") {
        if (shot > 0) setShot(shot - 1);
        else if (index > 0) onIndex(index - 1);
      }
      if (e.key === "ArrowRight") {
        if (shot < n - 1) setShot(shot + 1);
        else if (index < items.length - 1) onIndex(index + 1);
      }
    };
    document.addEventListener("keydown", k);
    const keep = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = keep;
      prevFocus?.focus?.();
    };
  }, [index, items, onClose, onIndex]);

  if (!m) return null;
  const name = personName(people[m.user_id]);
  const f = m.media[shot] ?? m.media[0];
  const mine = userId === m.user_id;

  return (
    <div className="mo-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Moment ${index + 1}`}
        className="mo-plate"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (start.current == null) return;
          const dx = e.changedTouches[0].clientX - start.current;
          start.current = null;
          if (dx < -60 && index < items.length - 1) onIndex(index + 1);
          if (dx > 60 && index > 0) onIndex(index - 1);
        }}
      >
        <div className="mo-bar">
          <button type="button" className="mo-back" onClick={onClose}>
            ← Moments
          </button>
          <span lang="en">
            {two(index + 1)} / {total}
          </span>
        </div>

        <div className="mo-mat">
          {f?.kind === "video" ? (
            <video key={f.url} src={f.url} poster={f.poster ? proxiedImageUrl(f.poster, 1080) : undefined} controls playsInline preload="none" />
          ) : f ? (
            <img src={proxiedImageUrl(f.url, 1080)} alt={m.line} decoding="async" />
          ) : null}
        </div>
        {m.media.length > 1 ? (
          <div className="mo-dots" role="tablist" aria-label={u("mvFiles")}>
            {m.media.map((x, i) => (
              <button key={x.url} type="button" role="tab" aria-selected={i === shot} aria-label={`${i + 1} / ${m.media.length}`} data-on={i === shot ? "" : undefined} onClick={() => setShot(i)} />
            ))}
          </div>
        ) : null}

        <p className="mo-eb" lang={enLang()}>
          {u("mvEyebrow", { n: two(index + 1), name })}
        </p>
        <h2 className="mo-title">{m.line}</h2>

        <dl className="mo-spec">
          <div>
            <dt lang={enLang()}>{u("mvSeenBy")}</dt>
            <dd>{name}</dd>
          </div>
          <div>
            <dt lang={enLang()}>{u("mvPosted")}</dt>
            <dd>{day(m.created_at)}</dd>
          </div>
          {m.venue_title ? (
            <div>
              <dt lang={enLang()}>{u("mvVenue")}</dt>
              <dd>{m.venue_title}</dd>
            </div>
          ) : null}
          {m.attended ? (
            <div>
              <dt lang={enLang()}>{u("mvVerified")}</dt>
              <dd>
                <span className="mo-bd" lang={enLang()}>
                  <i className="mo-ok">
                    <Check />
                  </i>
                  {u("mcAttended")}
                </span>
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="mo-acts">
          <button type="button" className="mo-ap" aria-pressed={m.appreciated} onClick={() => onAppreciate(m)}>
            {m.appreciated ? "♥" : "♡"} {u("mvAppreciate")}{m.appreciate_count ? ` · ${m.appreciate_count}` : ""}
          </button>
          {mine || canRemoveAny ? (
            <button type="button" className="mo-sub" onClick={() => onRemove(m)}>
              {u("mvDelete")}
            </button>
          ) : (
            <button type="button" className="mo-sub" onClick={() => onReport(m)}>
              {u("mvReport")}
            </button>
          )}
        </div>

        <div className="mo-step" lang="en">
          <button type="button" disabled={index === 0} onClick={() => onIndex(index - 1)}>
            ← {index > 0 ? two(index) : ""}
          </button>
          <button type="button" disabled={index >= items.length - 1} onClick={() => onIndex(index + 1)}>
            {index < items.length - 1 ? two(index + 2) : ""} →
          </button>
        </div>
      </div>
    </div>
  );
}
