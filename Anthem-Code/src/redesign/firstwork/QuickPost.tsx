import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { saveWork } from "@/server/mutations/upload";
import { FirstStepInfo } from "../firststep/FirstStepInfo";
import { firstStepPhase } from "../firststep/firstStep";
import { SC_CATEGORIES } from "../lib/categories";
import { SC_LINKS } from "../routes";
import { tu } from "../text/upload";
import { mediaSrc } from "../upload/BasicEditor";
import { FirstStepField } from "../upload/FirstStepField";
import { hasFirstStepTag, withFirstStepTag } from "../upload/firstStepTags";
import { basicCoverId, emptyDraft, readiness, toWorkFields, type Draft } from "../upload/model";
import { UpSelect } from "../upload/UpSelect";
import { useWorkUploads } from "../upload/useWorkUploads";
import { trackFirstWork, type FirstWorkStart } from "./firstWork";
import { PickFirstWork } from "./PickFirstWork";
import "../styles/upload.css";

const OPTIONS = SC_CATEGORIES.map((c) => ({ value: c, label: c }));
const newId = () => `b${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
const AUTOSAVE_MS = 1500;

type Step = "form" | "leave" | "done";
type Props = {
  uid: string;
  start: FirstWorkStart;
  /** Tells the popup what ×, Esc and Back do here. */
  setClose: (f: (() => void) | null) => void;
  /** At once: on the way to another page. */
  onClose: () => void;
  /** Staying on this page: fades out. */
  onFade: () => void;
  onExplore: () => void;
};

const Cross = ({ size }: { size: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const blank = (category: string | null): Draft => ({ ...emptyDraft(newId()), category: SC_CATEGORIES.find((c) => c === category) ?? null });

/** Short form of a first work inside the popup: pictures, title, category, rights. Same draft and rules as Upload. */
export default function QuickPost({ uid, start, setClose, onClose, onFade, onExplore }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [workId, setWorkId] = useState(() => crypto.randomUUID());
  const [d, setD] = useState<Draft>(() => blank(start.category));
  const up = useWorkUploads(uid, workId);
  const { media, start: upload, latest } = up;
  const [step, setStep] = useState<Step>("form");
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fsPhase] = useState(() => firstStepPhase());
  const [fsInfo, setFsInfo] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  const add = useCallback(
    (files: File[]) => {
      const items = files.map((file) => ({ id: newId(), file }));
      setD((x) => ({ ...x, blocks: [...x.blocks, ...items.map(({ id }) => ({ id, type: "image" as const }))] }));
      items.forEach((it) => upload(it.id, it.file));
    },
    [upload],
  );
  const taken = useRef(false);
  useEffect(() => {
    if (taken.current) return;
    taken.current = true;
    add(start.files);
  }, [add, start.files]);

  // ---------- saving: one write at a time, always the newest draft ----------
  const live = useRef({ d, workId });
  useLayoutEffect(() => {
    live.current = { d, workId };
  });
  const inserted = useRef<string | null>(null);
  const savedFp = useRef("");
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const save = useCallback(
    (status: "Draft" | "Published") => {
      const run = async () => {
        const { d: now, workId: id } = live.current;
        const fields = toWorkFields("Basic", now, latest());
        await saveWork(id, uid, { ...fields, status }, { insert: inserted.current !== id, attest: status === "Published" });
        inserted.current = id;
        savedFp.current = JSON.stringify(fields);
        const keys = status === "Published" ? [["sc-showcase"], ["sc-profile-works", uid]] : [];
        for (const key of [["sc-my-works", uid], ["my-projects"], ["sc-studio-works", uid], ...keys]) void qc.invalidateQueries({ queryKey: key });
      };
      const p = chain.current.then(run, run);
      chain.current = p.catch(() => undefined);
      return p;
    },
    [latest, qc, uid],
  );

  const ready = readiness("Basic", d, media);
  const fp = useMemo(() => JSON.stringify(toWorkFields("Basic", d, media)), [d, media]);
  // Kept as a draft as soon as a picture is up, so closing the app loses nothing.
  useEffect(() => {
    if (busy || step !== "form" || !ready.hasImage || fp === savedFp.current) return;
    const t = window.setTimeout(() => void save("Draft").catch(() => undefined), AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [busy, step, ready.hasImage, fp, save]);

  // ---------- × and Back ----------
  const leaving = useRef<Promise<unknown> | null>(null);
  const askLeave = () => {
    if (step === "done") {
      onFade();
      return;
    }
    if (step === "leave") {
      setStep("form");
      return;
    }
    if (busy) return;
    if (!d.blocks.length && !d.title.trim()) {
      onFade();
      return;
    }
    leaving.current = up.settle().then(() => save("Draft"));
    leaving.current.catch(() => undefined);
    setStep("leave");
  };
  const askLeaveRef = useRef(askLeave);
  useEffect(() => {
    askLeaveRef.current = askLeave;
  });
  useEffect(() => {
    setClose(() => askLeaveRef.current());
    return () => setClose(null);
  }, [setClose]);
  // A new step is read out from its heading.
  const firstStepShown = useRef(true);
  useEffect(() => {
    if (firstStepShown.current) firstStepShown.current = false;
    else headRef.current?.focus();
  }, [step]);

  const leave = async (to?: string) => {
    setBusy(true);
    setErr("");
    try {
      await leaving.current;
      if (to) {
        onClose();
        navigate(to);
      } else onFade();
    } catch {
      setErr(tu("upSaveFailed"));
      setStep("form");
    } finally {
      setBusy(false);
    }
  };
  /** "Add more details": the full Upload page, with everything typed here in it. */
  const more = () => {
    trackFirstWork("more", "form");
    if (!d.blocks.length && !d.title.trim()) {
      onClose();
      navigate(SC_LINKS.upload);
      return;
    }
    leaving.current = up.settle().then(() => save("Draft"));
    void leave(`/portfolio/${workId}/edit`);
  };

  // ---------- posting ----------
  const missing = {
    // A picture still going up is fine: posting waits for it.
    image: !ready.hasImage && !d.blocks.some((b) => media[b.id]?.progress != null),
    title: !ready.hasTitle,
    category: !ready.hasCategory,
    agree: !agree,
  };
  const post = async () => {
    if (busy) return;
    setErr("");
    if (Object.values(missing).some(Boolean)) {
      setTried(true);
      if (!missing.image && missing.title) titleRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await up.settle();
      if (!readiness("Basic", live.current.d, latest()).ready) {
        setTried(true);
        return;
      }
      await save("Published");
      trackFirstWork("published", "form");
      setStep("done");
    } catch {
      setErr(tu("upSaveFailed"));
    } finally {
      setBusy(false);
    }
  };
  const again = (files: File[]) => {
    trackFirstWork("again", "form");
    const id = crypto.randomUUID();
    const next = blank(d.category);
    live.current = { d: next, workId: id };
    savedFp.current = "";
    setWorkId(id);
    up.replaceAll({});
    setD(next);
    setAgree(false);
    setTried(false);
    setErr("");
    setStep("form");
    add(files);
  };

  const coverId = basicCoverId(d, media) ?? d.blocks[0]?.id ?? null;
  const main = coverId ? media[coverId] : undefined;
  const miss = (on: boolean, key: "qkNoImage" | "qkNoTitle" | "qkNoCategory" | "qkNoAgree") =>
    tried && on ? (
      <span className="fw-miss" role="alert">
        {tu(key)}
      </span>
    ) : null;

  if (step === "done") {
    return (
      <div className="fw-step">
        <div className="fw-cover fw-cover-pic" aria-hidden="true" style={{ backgroundImage: `url("${mediaSrc(main, 960)}")` }} />
        <button type="button" className="fw-x" aria-label={tu("qkClose")} onClick={onFade}>
          <span>
            <Cross size={16} />
          </span>
        </button>
        <div className="fw-pop-b">
          <h2 id="fw-pop-h" ref={headRef} tabIndex={-1}>
            {tu("qkDoneT")}
          </h2>
          <p>{tu("qkDoneSub", { name: d.title.trim() })}</p>
          <div className="fw-pop-row fw-pop-row-2">
            <PickFirstWork className="fw-btn fw-btn-line" label={tu("qkAgain")} onPicked={again} />
            <button
              type="button"
              className="fw-btn fw-btn-ink"
              onClick={() => {
                trackFirstWork("explore", "form");
                onExplore();
              }}
            >
              {tu("qkExplore")}
            </button>
          </div>
          <Link
            className="fw-more fw-view"
            to={`/showcase/${workId}`}
            onClick={() => {
              trackFirstWork("view", "form");
              onClose();
            }}
          >
            {tu("ovView")}
          </Link>
        </div>
      </div>
    );
  }

  if (step === "leave") {
    return (
      <div className="fw-step fw-pop-b">
        <h2 id="fw-pop-h" ref={headRef} tabIndex={-1}>
          {tu("qkLeaveT")}
        </h2>
        <p>{tu("qkLeaveSub")}</p>
        <div className="fw-pop-row fw-pop-row-2">
          <button type="button" className="fw-btn fw-btn-line" aria-busy={busy} onClick={() => void leave()}>
            {tu("ovLeave")}
          </button>
          <button type="button" className="fw-btn fw-btn-ink" onClick={() => setStep("form")}>
            {tu("qkStay")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="fw-step fw-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void post();
      }}
    >
      <header className="fw-form-h">
        <h2 id="fw-pop-h" ref={headRef} tabIndex={-1}>
          {tu("qkHead")}
        </h2>
        <button type="button" className="fw-x fw-x-plain" aria-label={tu("qkClose")} onClick={askLeave}>
          <Cross size={20} />
        </button>
      </header>

      <div className="fw-form-b">
        {main ? (
          <div className="fw-main" aria-busy={main.progress != null}>
            <img src={mediaSrc(main, 960)} alt="" />
            {main.progress != null ? (
              <span className="fw-bar" role="progressbar" aria-label={tu("qkUploading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={main.progress}>
                <span style={{ width: `${main.progress}%` }} />
              </span>
            ) : null}
          </div>
        ) : (
          <PickFirstWork className="fw-empty" label={tu("qkPick")} onPicked={add} />
        )}

        {d.blocks.length ? (
          <ul className="fw-strip" aria-label={tu("qkPics")}>
            {d.blocks.map((b, i) => {
              const m = media[b.id];
              const on = b.id === coverId;
              return (
                <li key={b.id} className={on ? "fw-th fw-th-on" : "fw-th"}>
                  {m?.error ? (
                    <button type="button" className="fw-th-b fw-th-err" onClick={() => up.retry(b.id)}>
                      {tu("beRetry")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="fw-th-b"
                      aria-label={tu("qkCover", { n: i + 1 })}
                      aria-pressed={on}
                      aria-busy={m?.progress != null}
                      style={m ? { backgroundImage: `url("${mediaSrc(m, 200)}")` } : undefined}
                      onClick={() => setD((x) => ({ ...x, coverId: b.id }))}
                    />
                  )}
                  <button
                    type="button"
                    className="fw-th-x"
                    aria-label={tu("qkRemove", { n: i + 1 })}
                    onClick={() => {
                      up.cancel(b.id);
                      setD((x) => ({ ...x, blocks: x.blocks.filter((y) => y.id !== b.id) }));
                    }}
                  >
                    <span>
                      <Cross size={12} />
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="fw-th">
              <PickFirstWork className="fw-th-b fw-th-add" label="+" ariaLabel={tu("qkAdd")} onPicked={add} />
            </li>
          </ul>
        ) : null}
        {miss(missing.image, "qkNoImage")}

        <div className="up-f">
          <label className="fw-lab" htmlFor="fw-title">
            {tu("qkTitle")}
          </label>
          <input
            id="fw-title"
            ref={titleRef}
            className={tried && missing.title ? "up-fld up-fld-miss" : "up-fld"}
            type="text"
            value={d.title}
            maxLength={120}
            enterKeyHint="done"
            autoComplete="off"
            aria-invalid={(tried && missing.title) || undefined}
            placeholder={tu("qkTitlePh")}
            onChange={(e) => setD((x) => ({ ...x, title: e.target.value }))}
            onKeyDown={(e) => {
              // "Done" on the phone's keyboard closes it; only the button posts.
              if (e.key !== "Enter") return;
              e.preventDefault();
              e.currentTarget.blur();
            }}
          />
          {miss(missing.title, "qkNoTitle")}
        </div>

        <div className="up-f">
          <span id="fw-cat-l" className="fw-lab">
            {tu("qkCategory")}
          </span>
          <UpSelect
            id="fw-cat"
            labelledBy="fw-cat-l"
            value={d.category}
            options={OPTIONS}
            placeholder={tu("upCategoryPh")}
            invalid={tried && missing.category}
            onChange={(category) => setD((x) => ({ ...x, category }))}
          />
          {miss(missing.category, "qkNoCategory")}
        </div>

        {fsPhase === "open" ? (
          <FirstStepField
            phase="open"
            on={hasFirstStepTag(d.tags)}
            lockedIn={false}
            onToggle={(on) => setD((x) => ({ ...x, tags: withFirstStepTag(x.tags, on) }))}
            onInfo={() => setFsInfo(true)}
          />
        ) : null}

        <div>
          <label className="up-cf-agree fw-agree">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>
              {tu("ovAgree")}
              <Link to={SC_LINKS.terms} target="_blank" rel="noopener">
                {tu("ovTerms")}
              </Link>
            </span>
          </label>
          {miss(missing.agree, "qkNoAgree")}
        </div>
      </div>

      <div className="fw-act">
        {err ? (
          <span className="fw-miss fw-err" role="alert">
            {err}
          </span>
        ) : null}
        <button type="submit" className="fw-post" aria-busy={busy}>
          {busy ? tu("qkPosting") : tu("qkPost")}
        </button>
        <button type="button" className="fw-more" onClick={more}>
          {tu("qkMore")}
        </button>
      </div>
      {fsInfo ? <FirstStepInfo onClose={() => setFsInfo(false)} /> : null}
    </form>
  );
}
