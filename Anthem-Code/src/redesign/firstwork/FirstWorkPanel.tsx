import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import { useLang } from "@/lib/i18n";
import { onEscape, useBackCloses } from "../shell/panels";
import cover from "../assets/first-work-cover.webp";
import { ta } from "../text/auth";
import {
  putOffFirstWork,
  trackFirstWork,
  type FirstWorkStart,
} from "./firstWork";
import { PickFirstWork } from "./PickFirstWork";
import type { FirstWorkAsk } from "./useFirstWorkAsk";
import "../styles/login.css";
import "../styles/first-work.css";

// The upload code loads while the question is read, not with the page.
const loadQuickPost = () => import("./QuickPost");
const QuickPost = lazy(loadQuickPost);

/** Phone's Back asks to close, like "Later" or the form's ×. A new key arms it again when the popup stays open. */
function BackCloses({ onBack }: { onBack: () => void }) {
  useBackCloses(true, onBack);
  return null;
}

/** Same length as fw-gone in first-work.css. */
const FADE_MS = 280;

type Props = {
  uid: string;
  /** The question first … */
  ask: FirstWorkAsk | null;
  /** … or straight to posting, with the pictures already picked. */
  start: FirstWorkStart | null;
  onClose: () => void;
  /** "Explore" after posting: the Showcase home. */
  onExplore: () => void;
};

/**
 * The "first work" popup: question → short form → "it is up", in one box over the page the member was on
 * (owner 2026-12-22: the page behind never changes, so posting feels quick).
 */
export default function FirstWorkPanel({
  uid,
  ask,
  start,
  onClose,
  onExplore,
}: Props) {
  useLang(); // re-render when the language changes (ta() reads the saved language)
  const [posting, setPosting] = useState<FirstWorkStart | null>(start);
  const [backs, setBacks] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  /** The form decides itself what × does (it keeps a draft first); set while it is open. */
  const formClose = useRef<(() => void) | null>(null);
  const [never, setNever] = useState(false);

  const from = ask?.from;
  useEffect(() => {
    if (from) trackFirstWork("shown", from);
    void loadQuickPost().catch(() => undefined);
  }, [from]);

  /** Fades out first; the page behind comes back into focus on its own. */
  const [out, setOut] = useState(false);
  const fade = (then: () => void) => {
    if (out) return;
    setOut(true);
    window.setTimeout(then, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : FADE_MS);
  };
  const later = () => {
    if (out) return;
    if (from) trackFirstWork(never ? "never" : "later", from);
    void putOffFirstWork(uid, never);
    fade(onClose);
  };
  const close = () => (posting ? (formClose.current ?? onClose)() : later());
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => onEscape(() => closeRef.current()), []);
  const setFormClose = useCallback((f: (() => void) | null) => {
    formClose.current = f;
  }, []);

  // Keyboard and screen readers start in the box, and go back where they were after it.
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => {
      if (back?.isConnected) back.focus();
    };
  }, []);

  return (
    <div className={out ? "lg-wrap fw-ask fw-out" : "lg-wrap fw-ask"}>
      <BackCloses
        key={backs}
        onBack={() => {
          setBacks((n) => n + 1);
          close();
        }}
      />
      {/* A tap beside the box closes the question only: never a half-filled form. */}
      <div
        className="pv-veil"
        aria-hidden="true"
        onClick={posting ? undefined : later}
      />
      <div
        ref={box}
        className="fw-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-pop-h"
        tabIndex={-1}
      >
        {posting ? (
          <Suspense fallback={<div className="fw-load" aria-busy="true" />}>
            <QuickPost
              uid={uid}
              start={posting}
              setClose={setFormClose}
              onClose={onClose}
              onFade={() => fade(onClose)}
              onExplore={() => fade(onExplore)}
            />
          </Suspense>
        ) : ask ? (
          <>
            <div className="fw-cover" aria-hidden="true">
              <img className="fw-photo" src={cover} alt="" decoding="async" />
              <span className="fw-light" />
              <svg className="fw-logo" viewBox="165 780 330 360" fill="#FFFFFF">
                <path d="M478.54,902.67h-29.79c-6.31-.44-11.37-5.5-11.81-11.81v-26.43c0-6.81-5.33-12.38-12.05-12.76-.24-.01-.48-.02-.73-.02s-.49,0-.73.02h-190.47c-7.05,0-12.76,5.71-12.76,12.760v79.83c0,3.47-4.19,5.21-6.65,2.75l-39.12-39.18c-1.48-1.48-2.71-3.23-3.6-5.17-1.04-2.27-1.63-4.8-1.63-7.47v-18.93c.48-13.67,11.71-24.6,25.5-24.6h.04c13.62,0,24.74-10.68,25.47-24.12,0-.17.01-.34.02-.5,0-.29.01-.58.01-.88s0-.59-.01-.88c.45-13.43,11.27-24.22,24.7-24.62h127.79c8.81,0,16.79,3.57,22.55,9.35l41.66,41.66,44.35,44.35c2.45,2.45.72,6.65-2.75,6.65h0Z" />
                <path d="M178.6,1017.33h29.79c6.31.44,11.37,5.5,11.81,11.810v26.43c0,6.81,5.33,12.38,12.05,12.76.24.01.48.02.73.02s.49,0,.73-.02h190.47c7.05,0,12.76-5.71,12.76-12.76v-79.83c0-3.47,4.19-5.21,6.65-2.75l39.12,39.18c1.48,1.48,2.71,3.23,3.6,5.17,1.04,2.27,1.63,4.8,1.63,7.47v18.93c-.48,13.67-11.71,24.6-25.5,24.6h-.04c-13.62,0-24.74,10.68-25.47,24.12,0,.17-.01.34-.02.5,0,.29-.01.58-.01.88s0,.59.01.88c-.45,13.43-11.27,24.22-24.7,24.62h-127.79c-8.81,0-16.79-3.570-22.55-9.35l-41.66-41.66-44.35-44.35c-2.45-2.45-.72-6.650,2.75-6.65h0Z" />
              </svg>
            </div>
            <div className="fw-pop-b">
              <h2 id="fw-pop-h">{ta(ask.draftId ? "fwDraftT" : "fwT")}</h2>
              <p>{ta(ask.draftId ? "fwDraftSub" : "fwSub")}</p>
              <div className="fw-pop-row">
                {ask.draftId ? (
                  <Link
                    className="fw-btn fw-btn-ink"
                    to={`/portfolio/${ask.draftId}/edit`}
                    onClick={() => {
                      trackFirstWork("resume", ask.from);
                      onClose();
                    }}
                  >
                    {ta("fwResume")}
                  </Link>
                ) : (
                  <PickFirstWork
                    className="fw-btn fw-btn-ink"
                    label={ta("fwPick")}
                    onPicked={(files) => {
                      trackFirstWork("pick", ask.from);
                      setPosting({ files, category: ask.category });
                    }}
                  />
                )}
              </div>
              <button type="button" className="fw-later" onClick={later}>
                {ta("fwLook")}
              </button>
              {ask.canStop ? (
                <label className="fw-never">
                  <input
                    type="checkbox"
                    checked={never}
                    onChange={(e) => setNever(e.target.checked)}
                  />
                  {ta("fwNever")}
                </label>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
