import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { enLang } from "../text/upload";
import { ts, type WsKey } from "../text/workSafety";
import { useBackCloses } from "../shell/panels";
import { FlagIcon, ShieldIcon } from "./icons";
import { BotsPicture, CopiesPicture, NoSavePicture, OwnPicture, ReportPicture, RightsPicture, SafetyArt } from "./pictures";
import "../styles/work-safety.css";

type Slide = { a: WsKey; b: WsKey; p: WsKey; note?: WsKey; bg: string; pic: (name: string) => ReactNode };
const SLIDES: readonly Slide[] = [
  { a: "ownA", b: "ownB", p: "ownP", bg: "#F2F2F0", pic: (name) => <OwnPicture name={name} /> },
  { a: "saveA", b: "saveB", p: "saveP", bg: "#282929", pic: () => <NoSavePicture /> },
  { a: "copyA", b: "copyB", p: "copyP", note: "copyNote", bg: "#F2F2F0", pic: () => <CopiesPicture /> },
  { a: "repA", b: "repB", p: "repP", bg: "#EE3D29", pic: () => <ReportPicture /> },
  { a: "aiA", b: "aiB", p: "aiP", note: "aiNote", bg: "#E6E6E3", pic: () => <BotsPicture /> },
  { a: "rightsA", b: "rightsB", p: "rightsP", note: "again", bg: "#F2F2F0", pic: (name) => <RightsPicture name={name} /> },
];
const LAST = SLIDES.length - 1;

/** `{flag}` and `{shield}` become the icons. */
const withIcons = (text: string) =>
  text.split(/(\{flag\}|\{shield\})/).map((t, i) => (t === "{flag}" ? <FlagIcon key={i} /> : t === "{shield}" ? <ShieldIcon key={i} size={18} w={1.7} /> : t));
/** `[…]` stays on one line: Thai has no spaces, so a browser may break inside a phrase. */
const rich = (text: string) =>
  text.split(/(\[[^\]]+\])/).map((t, i) =>
    t.startsWith("[") ? (
      <span key={i} className="ws-nb">
        {withIcons(t.slice(1, -1))}
      </span>
    ) : (
      <Fragment key={i}>{withIcons(t)}</Fragment>
    ),
  );

const still = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * How SAMECOR looks after a work, in six pictures to swipe through (owner 2027-01-02). Opens from the shield on
 * New Work, and by itself the first time (`first`). Got it, ×, Esc and Back close it; the veil too, except the
 * first time, so a stray tap can't use up the one showing.
 */
export default function SafetyPopup({ name, first, onClose }: { name: string; first: boolean; onClose: () => void }) {
  const [cur, setCur] = useState(0);
  const deck = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  /** The slide on its way in: quick presses count from here, not from the slide still in view. */
  const aim = useRef(0);
  const going = useRef(false);
  const curNow = useRef(0);
  useLayoutEffect(() => {
    curNow.current = cur;
  });
  const who = name.trim() || ts("you");

  useBackCloses(true, onClose);

  const go = useCallback((i: number) => {
    const el = deck.current;
    if (!el) return;
    aim.current = Math.max(0, Math.min(LAST, i));
    going.current = true;
    el.scrollTo?.({ left: aim.current * el.clientWidth, behavior: still() ? "instant" : "smooth" });
    // No layout to scroll (tests, a hidden tab): go straight there.
    if (!el.clientWidth) setCur(aim.current);
  }, []);

  // The slide in view is read from where the deck stands, so a swipe and a press end the same way.
  const onScroll = () => {
    const el = deck.current;
    if (!el?.clientWidth) return;
    const at = el.scrollLeft / el.clientWidth;
    const i = Math.max(0, Math.min(LAST, Math.round(at)));
    if (Math.abs(at - i) < 0.25) setCur(i);
    if (Math.abs(at - i) < 0.01 && (!going.current || i === aim.current)) {
      aim.current = i;
      going.current = false;
    }
  };
  const byHand = () => {
    going.current = false;
  };

  // Only the slide in view takes focus and is read out.
  useLayoutEffect(() => {
    deck.current?.querySelectorAll(".ws-slide").forEach((s, i) => s.toggleAttribute("inert", i !== cur));
    // "Back" goes away on the first slide: its focus moves to Next.
    if (cur === 0 && document.activeElement === document.body) next.current?.focus();
  }, [cur]);

  // With the popup's first paint, never after it: closing at once must leave the focus on the shield.
  useLayoutEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const el = deck.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // Turning the phone: keep the same slide in view.
    const ro = new ResizeObserver(() => el.scrollTo?.({ left: curNow.current * el.clientWidth, behavior: "instant" }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      go(aim.current + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "Tab") {
      const all = [...(card.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
      const at = document.activeElement;
      if (e.shiftKey && (at === all[0] || at === card.current)) {
        e.preventDefault();
        all[all.length - 1]?.focus();
      } else if (!e.shiftKey && at === all[all.length - 1]) {
        e.preventDefault();
        all[0]?.focus();
      }
    }
  };

  const plain = (k: WsKey) => ts(k).replace(/[[\]]|\{flag\}|\{shield\}/g, "");
  const s = SLIDES[cur];

  // Inside .sc-app so the new design's styles apply; fixed to the screen, over the Upload bars.
  const host = document.querySelector(".sc-app") ?? document.body;
  return createPortal(
    <div className="ws-wrap" onKeyDown={onKey}>
      <div className="ws-veil" aria-hidden="true" onClick={first ? undefined : onClose} />
      <div ref={card} className="ws-card" role="dialog" aria-modal="true" aria-label={ts("about")} tabIndex={-1}>
        <SafetyArt />
        <button type="button" className="ws-x" aria-label={ts("close")} onClick={onClose}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div ref={deck} className="ws-deck" tabIndex={-1} onScroll={onScroll} onPointerDown={byHand} onTouchStart={byHand} onWheel={byHand}>
          {SLIDES.map((x, i) => (
            <section key={x.a} className={i === cur ? "ws-slide ws-now" : "ws-slide"} role="group" aria-label={ts("slideOf", { i: i + 1, n: SLIDES.length })}>
              <div className="ws-pic" style={{ background: x.bg }}>
                {x.pic(who)}
              </div>
              <div className="ws-words">
                <h2 lang={enLang()}>
                  {ts(x.a)} <b>{ts(x.b)}</b>
                </h2>
                <p>{rich(ts(x.p))}</p>
                {x.note ? <p className="ws-note">{rich(ts(x.note))}</p> : null}
              </div>
            </section>
          ))}
        </div>
        <div className="ws-foot">
          <div className="ws-dots" aria-hidden="true">
            {SLIDES.map((x, i) => (
              <i key={x.a} className={i === cur ? "ws-dot-on" : undefined} />
            ))}
          </div>
          <div className="ws-nav">
            {cur > 0 ? (
              <button type="button" className="ws-back" aria-label={ts("back")} onClick={() => go(aim.current - 1)}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.5 6l-6 6 6 6" />
                </svg>
              </button>
            ) : null}
            <button ref={next} type="button" className="ws-next" lang={enLang()} onClick={() => (cur === LAST ? onClose() : go(aim.current + 1))}>
              {ts(cur === LAST ? "gotIt" : "next")}
            </button>
          </div>
        </div>
        <div className="ws-sr" aria-live="polite">
          {cur > 0 || aim.current > 0 ? `${ts("slideOf", { i: cur + 1, n: SLIDES.length })}. ${plain(s.a)} ${plain(s.b)} ${plain(s.p)} ${s.note ? plain(s.note) : ""}` : ""}
        </div>
      </div>
    </div>,
    host,
  );
}
