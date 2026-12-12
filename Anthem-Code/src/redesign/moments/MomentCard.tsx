import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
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

type Props = { m: EventMoment; person: ChatPersonRow | undefined; onOpen: () => void };

/** Wall card: the picture, then the name (+ Attended tick) with the ♡ count and one line of the person's words. */
export default function MomentCard({ m, person, onOpen }: Props) {
  const name = personName(person);
  return (
    <button type="button" className="mo-card" onClick={onOpen} aria-label={`${name}: ${m.line}${m.venue_title ? ` · ${u("moAtVenue", { name: m.venue_title })}` : ""}`}>
      <span className="mo-img" style={{ aspectRatio: String(cardRatio(m)) }}>
        <MomentThumb m={m} />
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
