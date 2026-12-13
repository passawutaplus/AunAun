import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { SC_LINKS } from "../routes";
import SamecorMark from "../text/SamecorMark";
import { useTouchWorks, type TouchWork } from "../text/useTouchWorks";
import { tg, type PagesKey } from "../text/pages";
import p1 from "../assets/people/p1.jpg";
import p2 from "../assets/people/p2.jpg";
import p3 from "../assets/people/p3.jpg";
import p4 from "../assets/people/p4.jpg";
import p5 from "../assets/people/p5.jpg";
import "../styles/app-intro.css";
import { APP_INTRO_KEY } from "./appIntroGate";

/**
 * First open of the store app (owner 2026-12-13, prototype "App first open: Get in touch").
 * Full-screen slides, one per swipe up, no Skip: the last one's Explore opens the Showcase home, and its works fly
 * into the feed's first tiles (transition B "Flow"). Shown once per install; until Explore is pressed it shows again.
 * When it shows: appIntroGate.ts.
 */
const PEOPLE = [p1, p2, p3, p4, p5];
const line = (k: PagesKey) => tg(k).split("|").join(" ");
const pic = (w: TouchWork | undefined, width: number): CSSProperties =>
  w ? { backgroundImage: `url("${proxiedImageUrl(w.src, width)}")` } : {};

export default function AppIntro({ onDone }: { onDone: () => void }) {
  const works = useTouchWorks();
  const navigate = useNavigate();
  const deckRef = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const [leaving, setLeaving] = useState(false);

  const n = works.length;
  const pick = (i: number): TouchWork | undefined => (n ? works[((i % n) + n) % n] : undefined);
  const space = [0, 1, 2, 3, 4, 5].map(pick);
  const opp = [6, 7, 8].map(pick);
  const prof = [9, 10, 11].map(pick);
  const last = [12, 13, 14, 15, 16, 17, 18, 19].map(pick);

  const SLIDES = 7;

  // page under the page stays still while the intro is open
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const deck = deckRef.current;
    if (!deck) return;
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting || e.intersectionRatio < 0.55) continue;
          const k = Number((e.target as HTMLElement).dataset.k);
          setCur(k);
          setSeen((s) => (s.has(k) ? s : new Set(s).add(k)));
        }
      },
      { root: deck, threshold: [0.55] },
    );
    deck.querySelectorAll("[data-k]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const explore = () => {
    if (leaving) return;
    try {
      localStorage.setItem(APP_INTRO_KEY, "1");
    } catch {
      /* private mode: it shows again next time */
    }
    setLeaving(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const deck = deckRef.current;
    const from = reduce || !deck ? [] : [...deck.querySelectorAll<HTMLElement>(".ai-col span")].filter((el) => el.style.backgroundImage);
    // the pictures leave the intro as loose copies, so they can fly while the intro fades away
    const flies = from.map((el) => {
      const r = el.getBoundingClientRect();
      const d = document.createElement("div");
      d.className = "ai-fly";
      d.style.backgroundImage = el.style.backgroundImage;
      Object.assign(d.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      document.body.appendChild(d);
      return d;
    });
    navigate(SC_LINKS.home);
    window.scrollTo(0, 0);

    const finish = () => {
      flies.forEach((d) => d.remove());
      onDone();
    };
    if (!flies.length) {
      window.setTimeout(finish, reduce ? 0 : 450);
      return;
    }
    // wait (at most ~1.2s) for the home feed's tiles, then fly each copy onto one
    const t0 = performance.now();
    const look = () => {
      const tiles = [...document.querySelectorAll<HTMLElement>(".mn-tile")]
        .map((t) => t.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.top < window.innerHeight && r.bottom > 0);
      if (tiles.length < Math.min(4, flies.length) && performance.now() - t0 < 1200) {
        requestAnimationFrame(look);
        return;
      }
      const ease = "cubic-bezier(.2,.8,.2,1)";
      const runs = flies.map((d, i) => {
        const to = tiles[i];
        const a = d.animate(
          to
            ? [
                { opacity: 1 },
                { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, borderRadius: "5px", opacity: 1, offset: 0.8 },
                { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, borderRadius: "5px", opacity: 0 },
              ]
            : [{ opacity: 1 }, { opacity: 0, transform: "scale(1.08)" }],
          { duration: 800, delay: i * 30, easing: ease, fill: "forwards" },
        );
        return a.finished;
      });
      Promise.all(runs).then(finish, finish);
    };
    requestAnimationFrame(look);
  };

  const on = (k: number) => (seen.has(k) ? " ai-on" : "");

  return (
    <div className={leaving ? "ai-root ai-leaving" : "ai-root"} role="dialog" aria-modal="true" aria-label={tg("aiLabel")}>
      <div className="ai-top" aria-hidden="true">
        <SamecorMark className="ai-top-mark" />
      </div>
      <div className="ai-dots" aria-hidden="true">
        {Array.from({ length: SLIDES }, (_, k) => (
          <i key={k} className={k === cur ? "ai-cur" : undefined} />
        ))}
      </div>
      <div className={cur === SLIDES - 1 ? "ai-hint ai-hide" : "ai-hint"} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M6 14l6-6 6 6" />
        </svg>
        {tg("aiSwipe")}
      </div>

      <div className="ai-deck" ref={deckRef}>
        <section data-k="0" className={"ai-s ai-s0" + on(0)}>
          <SamecorMark className="ai-mark" />
          <h1 className="ai-r" lang="en">
            {tg("aiHello1")}
            <br />
            <b>{tg("aiHello2")}</b>
          </h1>
          <p className="ai-tx ai-r">{line("gtWeSub")}</p>
        </section>

        <section data-k="1" className={"ai-s" + on(1)}>
          <h2 className="ai-r" lang="en">
            {tg("aiSpace1")}
            <br />
            <b>{tg("aiSpace2")}</b>
          </h2>
          <p className="ai-tx ai-r">{line("gtSpaceTx")}</p>
          <div className="ai-vis ai-grid" aria-hidden="true">
            {space.map((w, i) => (
              <span key={i} className="ai-pop" style={{ ...pic(w, 384), transitionDelay: `${0.1 + i * 0.06}s` }} />
            ))}
          </div>
        </section>

        <section data-k="2" className={"ai-s" + on(2)}>
          <h2 className="ai-r" lang="en">
            {tg("aiPeople1")}
            <br />
            <b>{tg("aiPeople2")}</b>
          </h2>
          <p className="ai-tx ai-r">{line("gtFriendTx")}</p>
          <div className="ai-vis" aria-hidden="true">
            <div className="ai-people ai-pop">
              {PEOPLE.map((src) => (
                <span key={src} className="ai-av" style={{ backgroundImage: `url("${src}")` }} />
              ))}
              <span className="ai-more">+4</span>
            </div>
            <div className="ai-chat">
              <span className="ai-bub ai-pop">{tg("gtBubble1")}</span>
              <span className="ai-bub ai-me ai-pop">{tg("gtBubble2")}</span>
            </div>
            <span className="ai-chip ai-pop">
              <span className="ai-av" style={{ backgroundImage: `url("${PEOPLE[3]}")` }} />
              {tg("gtFollowed")}
              <i />
            </span>
          </div>
        </section>

        <section data-k="3" className={"ai-s" + on(3)}>
          <h2 className="ai-r" lang="en">
            {tg("aiOpp1")}
            <br />
            <b>{tg("aiOpp2")}</b>
          </h2>
          <p className="ai-tx ai-r">{line("gtOppTx")}</p>
          <div className="ai-vis ai-card ai-opp" aria-hidden="true">
            {[
              { d: "30", m: tg("gtNov"), label: tg("gtOppClose"), red: true, title: "Riso Poster Open Call" },
              { d: "06", m: tg("gtDec"), label: tg("gtWorkshop"), red: false, title: "Zine Making Workshop" },
              { d: "29", m: tg("gtOct"), label: tg("gtExhibition"), red: false, title: "Bangkok Art Biennale 2026" },
            ].map((r, k) => (
              <div key={r.title} className="ai-row ai-pop" style={{ transitionDelay: `${0.15 + k * 0.12}s` }}>
                <span className="ai-date">
                  <b>{r.d}</b>
                  <small>{r.m}</small>
                </span>
                <span className="ai-pic" style={pic(opp[k], 256)} />
                <span className="ai-row-tx">
                  <span className="ai-row-t">{r.title}</span>
                  <span className={r.red ? "ai-tag" : "ai-row-k"}>{r.label}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section data-k="4" className={"ai-s" + on(4)}>
          <h2 className="ai-r" lang="en">
            {tg("aiProf1")}
            <br />
            <b>{tg("aiProf2")}</b>
          </h2>
          <p className="ai-tx ai-r">{line("gtProfileTx")}</p>
          <div className="ai-vis ai-card ai-prof ai-pop" aria-hidden="true">
            <span className="ai-av ai-av-l" style={{ backgroundImage: `url("${PEOPLE[1]}")` }} />
            <span className="ai-prof-n">{tg("aiYou")}</span>
            <span className="ai-mini">
              {prof.map((w, i) => (
                <span key={i} style={pic(w, 256)} />
              ))}
            </span>
            <span className="ai-link">
              <span>samecor.com/@you</span>
            </span>
          </div>
        </section>

        <section data-k="5" className={"ai-s" + on(5)}>
          <h2 className="ai-r" lang="en">
            {tg("aiStudio1")}
            <br />
            <b>{tg("aiStudio2")}</b>
          </h2>
          <p className="ai-tx ai-r">{line("gtStudioTx")}</p>
          <div className="ai-vis ai-card ai-studio" aria-hidden="true">
            <div className="ai-stats">
              {[
                ["1,284", "gtViews7"],
                ["312", "gtLikes"],
                ["86", "gtFollowers"],
              ].map(([v, k]) => (
                <span key={k}>
                  <b>{v}</b>
                  <small>{tg(k as PagesKey)}</small>
                </span>
              ))}
            </div>
            <div className="ai-bars">
              {[30, 45, 38, 60, 52, 70, 100].map((h, i) => (
                <i key={i} style={{ height: `${h}%`, transitionDelay: `${0.1 + i * 0.07}s` }} />
              ))}
            </div>
          </div>
        </section>

        <section data-k="6" className={"ai-s ai-last" + on(6)}>
          <h2 className="ai-r" lang="en">
            {tg("aiLast1")}
            <br />
            <b>{tg("aiLast2")}</b>
          </h2>
          <div className="ai-col ai-r" aria-hidden="true">
            {last.map((w, i) => (
              <span key={i} style={pic(w, 384)} />
            ))}
          </div>
          <button type="button" className="ai-go" onClick={explore} lang="en">
            {tg("aiExplore")}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </section>
      </div>
    </div>
  );
}
