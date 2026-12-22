import { useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { SC_CATEGORIES } from "../lib/categories";
import { SC_LINKS } from "../routes";
import { tu } from "../text/upload";
import { mediaSrc } from "../upload/BasicEditor";
import type { Draft, Media } from "../upload/model";
import { UpSelect } from "../upload/UpSelect";

const OPTIONS = SC_CATEGORIES.map((c) => ({ value: c, label: c }));

export type QuickMissing = { image: boolean; title: boolean; category: boolean; agree: boolean };

type Props = {
  draft: Draft;
  media: Record<string, Media>;
  coverId: string | null;
  agree: boolean;
  busy: boolean;
  /** Post was pressed with something missing: say what, next to it. */
  tried: boolean;
  missing: QuickMissing;
  firstStep: ReactNode;
  onPick: () => void;
  onRemove: (index: number) => void;
  onRetry: (id: string) => void;
  onCover: (id: string) => void;
  onTitle: (v: string) => void;
  onCategory: (v: (typeof SC_CATEGORIES)[number]) => void;
  onAgree: (v: boolean) => void;
  onPost: () => void;
  onMore: () => void;
};

const Cross = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
const Plus = () => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/** The short form of Upload for a first work: pictures, title, category. The same draft as the full form ("add details" opens it). */
export function QuickForm(p: Props) {
  const ids = useId();
  const pics = p.draft.blocks.map((b, i) => ({ b, i })).filter(({ b }) => b.type !== "text");
  const mainId = p.coverId ?? pics[0]?.b.id ?? null;
  const main = mainId ? p.media[mainId] : undefined;
  const miss = (on: boolean, key: "qkNoImage" | "qkNoTitle" | "qkNoCategory" | "qkNoAgree") =>
    p.tried && on ? (
      <span className="fw-miss" role="alert">
        {tu(key)}
      </span>
    ) : null;

  return (
    <div className="fw-form">
      {main ? (
        <div className="fw-main" aria-busy={main.progress != null}>
          {main.kind === "video" ? <video src={main.preview ?? main.url} poster={main.poster} muted playsInline /> : <img src={mediaSrc(main, 960)} alt="" />}
          {main.progress != null ? (
            <span className="fw-bar" role="progressbar" aria-label={tu("qkUploading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={main.progress}>
              <span style={{ width: `${main.progress}%` }} />
            </span>
          ) : null}
        </div>
      ) : (
        <button type="button" className="fw-empty" onClick={p.onPick}>
          <Plus />
          {tu("qkPick")}
        </button>
      )}

      {pics.length ? (
        <ul className="fw-strip" aria-label={tu("qkPics")}>
          {pics.map(({ b, i }, n) => {
            const m = p.media[b.id];
            const isMain = b.id === mainId;
            return (
              <li key={b.id} className={isMain ? "fw-th fw-th-on" : "fw-th"}>
                {m?.error ? (
                  <button type="button" className="fw-th-b fw-th-err" onClick={() => p.onRetry(b.id)}>
                    {tu("beRetry")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="fw-th-b"
                    aria-label={tu("qkCover", { n: n + 1 })}
                    aria-pressed={isMain}
                    aria-busy={m?.progress != null}
                    style={m && m.kind === "image" ? { backgroundImage: `url("${mediaSrc(m, 200)}")` } : undefined}
                    onClick={() => m?.kind === "image" && p.onCover(b.id)}
                  />
                )}
                <button type="button" className="fw-th-x" aria-label={tu("qkRemove", { n: n + 1 })} onClick={() => p.onRemove(i)}>
                  <span>
                    <Cross />
                  </span>
                </button>
              </li>
            );
          })}
          <li className="fw-th">
            <button type="button" className="fw-th-b fw-th-add" aria-label={tu("qkAdd")} onClick={p.onPick}>
              <Plus />
            </button>
          </li>
        </ul>
      ) : null}
      {miss(p.missing.image, "qkNoImage")}

      <div className="up-f">
        <label className="fw-lab" htmlFor={`${ids}t`}>
          {tu("qkTitle")}
        </label>
        <input
          id={`${ids}t`}
          data-fw="title"
          className={p.tried && p.missing.title ? "up-fld up-fld-miss" : "up-fld"}
          type="text"
          value={p.draft.title}
          maxLength={120}
          enterKeyHint="done"
          aria-invalid={(p.tried && p.missing.title) || undefined}
          placeholder={tu("qkTitlePh")}
          onChange={(e) => p.onTitle(e.target.value)}
        />
        {miss(p.missing.title, "qkNoTitle")}
      </div>

      <div className="up-f">
        <span id={`${ids}cl`} className="fw-lab">
          {tu("qkCategory")}
        </span>
        <UpSelect id={`${ids}c`} labelledBy={`${ids}cl`} value={p.draft.category} options={OPTIONS} placeholder={tu("upCategoryPh")} invalid={p.tried && p.missing.category} onChange={p.onCategory} />
        {miss(p.missing.category, "qkNoCategory")}
      </div>

      {p.firstStep}

      <div>
        <label className="up-cf-agree fw-agree">
          <input type="checkbox" checked={p.agree} onChange={(e) => p.onAgree(e.target.checked)} />
          <span>
            {tu("ovAgree")}
            <Link to={SC_LINKS.terms} target="_blank" rel="noopener">
              {tu("ovTerms")}
            </Link>
          </span>
        </label>
        {miss(p.missing.agree, "qkNoAgree")}
      </div>

      <div className="fw-act">
        <button type="button" className="fw-post" aria-busy={p.busy} onClick={p.onPost}>
          {p.busy ? tu("qkPosting") : tu("qkPost")}
        </button>
        <button type="button" className="fw-more" onClick={p.onMore}>
          {tu("qkMore")}
        </button>
      </div>
    </div>
  );
}

/** "Your first work is up": share it, look at it, or post one more. */
export function QuickDone({ cover, title, workHref, onShare, onAgain }: { cover: string; title: string; workHref: string; onShare: () => void; onAgain: () => void }) {
  return (
    <div className="up-veil">
      <div className="up-box up-box-pub" role="dialog" aria-modal="true" aria-labelledby="fw-done-h">
        <span aria-hidden="true" className="up-pub-img" style={cover ? { backgroundImage: `url("${cover}")` } : undefined} />
        <h2 id="fw-done-h">{tu("qkDoneT")}</h2>
        <p>{tu("qkDoneSub", { name: title.trim() })}</p>
        <div className="up-box-row">
          <button type="button" className="up-btn-ink" autoFocus onClick={onShare}>
            {tu("qkShare")}
          </button>
          <Link to={workHref} className="up-btn-line">
            {tu("ovView")}
          </Link>
        </div>
        <button type="button" className="fw-more" onClick={onAgain}>
          {tu("qkAgain")}
        </button>
      </div>
    </div>
  );
}
