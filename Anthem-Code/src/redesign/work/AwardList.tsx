import { awardLine, awardMark, awardName, type AwardItem } from "../lib/awards";
import "../styles/awards.css";

/** A flat monogram badge for one award (lib/awards). */
export function AwardMark({ a }: { a: AwardItem }) {
  const mark = awardMark(a);
  return (
    <span aria-hidden="true" className="aw-mark" data-long={mark.length > 2 ? "" : undefined}>
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
        <circle cx="20" cy="17" r="13" stroke="currentColor" strokeWidth="1.4" />
        <path d="M13.5 28.5 11 37l5-2.6 4 3.1 4-3.1 5 2.6-2.5-8.5" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <span className="aw-mk">{mark}</span>
    </span>
  );
}

/** Awards as rows: badge, name, "Gold · Brand Design · 2026", and an optional note (the work it is for). */
export default function AwardList({ items, label }: { items: ReadonlyArray<AwardItem & { note?: string; href?: string }>; label: string }) {
  if (!items.length) return null;
  return (
    <ul className="aw-list" aria-label={label}>
      {items.map((a, i) => (
        <li key={i} className="aw-row">
          <AwardMark a={a} />
          <span className="aw-txt">
            <b>{awardName(a)}</b>
            {awardLine(a) ? <span>{awardLine(a)}</span> : null}
            {a.note ? a.href ? <a href={a.href}>{a.note}</a> : <span>{a.note}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
