import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { SC_LINKS } from "../routes";
import SamecorMark from "../text/SamecorMark";
import { useTouchWorks, type TouchWork } from "../text/useTouchWorks";
import { tg, type PagesKey } from "../text/pages";
import { formatDate, formatDateRange, getLang } from "@/lib/i18n";
import "../styles/app-intro.css";
import { APP_INTRO_KEY } from "./appIntroGate";
import { acceptAllCookies, acceptEssentialOnly, hasConsentBannerPending } from "@/lib/cookieConsent";
import { useT } from "@/lib/i18n";
import { SHELL } from "../text/shell";
import { useIntroContent, type IntroEvent, type IntroPerson } from "./useIntroContent";

/**
 * First open of the store app (owner 2026-12-13, prototype "App first open: Get in touch").
 * Full-screen slides, one per swipe up, no Skip: the last one's Explore opens the Showcase home, and its works fly
 * into the feed's first tiles (transition B "Flow"). Shown once per install; until Explore is pressed it shows again.
 * When it shows: appIntroGate.ts. Real works, profile pictures and events: useIntroContent.ts (owner 2026-12-13).
 */
const line = (k: PagesKey) => tg(k).split("|").join(" ");
const pic = (w: TouchWork | undefined, width: number): CSSProperties =>
  w ? { backgroundImage: `url("${proxiedImageUrl(w.src, width)}")` } : {};
const face = (p: IntroPerson | null | undefined, width = 128): CSSProperties =>
  p ? { backgroundImage: `url("${proxiedImageUrl(p.src, width)}")`, ...(p.pos ? { backgroundPosition: p.pos } : null) } : {};
/** Month as on the app's date chips: English short names (Thai keeps them, rule "Hybrid"), Chinese "12月". */
const mon = (iso: string) =>
  getLang() === "zh" ? formatDate(iso, { month: "short" }) : new Intl.DateTimeFormat("en-GB", { month: "short" }).format(new Date(`${iso.slice(0, 10)}T00:00:00`));
const closes = (e: IntroEvent) =>
  e.daysLeft == null ? tg("gtExhibition") : e.daysLeft <= 0 ? tg("aiCloseToday") : tg("aiCloseIn", { n: e.daysLeft });

/** Pinterest-like columns: each work keeps its own shape and goes to the shortest column (reading order kept). */
function masonry(list: TouchWork[], cols: number): TouchWork[][] {
  const out: TouchWork[][] = Array.from({ length: cols }, () => []);
  const h = new Array<number>(cols).fill(0);
  for (const w of list) {
    const k = h.indexOf(Math.min(...h));
    out[k].push(w);
    h[k] += 1 / Math.min(1.8, Math.max(0.5, w.ratio || 1));
  }
  return out;
}

export default function AppIntro({ onDone }: { onDone: () => void }) {
  const works = useTouchWorks();
  const real = useIntroContent();
  const navigate = useNavigate();
  const deckRef = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const [leaving, setLeaving] = useState(false);
  // owner 2026-12-19: the usage-stats question is one clean screen after the slides, never a bar over the feed
  const [asking, setAsking] = useState(false);
  const ts = useT(SHELL);

  const n = works.length;
  const pick = (i: number): TouchWork | undefined => (n ? works[((i % n) + n) % n] : undefined);
  const space = real.space.length >= 6 ? real.space : [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => pick(i) ?? []);
  const spaceCols = masonry(space, 3);
  const opp = [6, 7, 8].map(pick);
  const prof = real.profile?.works.length ? real.profile.works : [9, 10, 11].map(pick);
  // no AI-made people: real profile pictures of the app, else works as graphic circles
  const people: IntroPerson[] = real.people.length >= 3 ? real.people : [0, 1, 2, 3, 4].flatMap((i) => (pick(i + 20) ? [{ src: pick(i + 20)!.src }] : []));
  const chip = real.chip ?? people[1];
  const fallbackRows = [
    { d: "30", m: tg("gtNov"), label: tg("gtOppClose"), red: true, title: "Riso Poster Open Call" },
    { d: "06", m: tg("gtDec"), label: tg("gtWorkshop"), red: false, title: "Zine Making Workshop" },
    { d: "29", m: tg("gtOct"), label: tg("gtExhibition"), red: false, title: "Bangkok Art Biennale 2026" },
  ];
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
    if (!asking && hasConsentBannerPending()) {
      setAsking(true);
      return;
    }
    go();
  };

  const answer = (yes: boolean) => {
    if (yes) acceptAllCookies();
    else acceptEssentialOnly();
    go();
  };

  const go = () => {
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
      {asking ? (
        <section className={leaving ? "ai-ask ai-ask-out" : "ai-ask"} role="dialog" aria-modal="true" aria-labelledby="ai-ask-h">
          <svg className="ai-ask-ic" aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5 3.8 3.8 0 0 1-4.8-4.7A3.8 3.8 0 0 1 12 2.5z" />
            <path d="M8.5 8.5v.01M15.5 15.5v.01M12 12v.01M11 16.5v.01M7.5 13.5v.01" strokeWidth="2.2" />
          </svg>
          <h2 id="ai-ask-h">{ts("ckStatsAsk")}</h2>
          <p>
            {ts("ckStatsWhy")} {ts("ckStatsLater")}
          </p>
          <div className="ai-ask-btns">
            <button type="button" className="ai-ask-b" onClick={() => answer(false)}>
              {ts("ckNo")}
            </button>
            <button type="button" className="ai-ask-b ai-ask-pri" onClick={() => answer(true)}>
              {ts("ckYes")}
            </button>
          </div>
        </section>
      ) : null}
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
          <div className="ai-vis ai-masonry" aria-hidden="true">
            {spaceCols.map((col, c) => (
              <div key={c} className="ai-mcol">
                {col.map((w, i) => (
                  <span
                    key={w.id}
                    className="ai-pop"
                    style={{ ...pic(w, 384), aspectRatio: String(Math.min(1.8, Math.max(0.5, w.ratio || 1))), transitionDelay: `${0.1 + (i * 3 + c) * 0.05}s` }}
                  />
                ))}
              </div>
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
              {people.map((p) => (
                <span key={p.src} className="ai-av" style={face(p)} />
              ))}
              <span className="ai-more">+4</span>
            </div>
            <div className="ai-chat">
              <span className="ai-bub ai-pop">{tg("gtBubble1")}</span>
              <span className="ai-bub ai-me ai-pop">{tg("gtBubble2")}</span>
            </div>
            <span className="ai-chip ai-pop">
              <span className="ai-av" style={face(chip)} />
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
            {real.highlight && (
              <div className="ai-hl ai-pop" style={{ transitionDelay: ".1s" }}>
                <span className="ai-hl-pic" style={{ backgroundImage: `url("${proxiedImageUrl(real.highlight.cover_url!, 640)}")` }}>
                  <span className="ai-hl-tag">{tg("aiHighlight")}</span>
                </span>
                <span className="ai-row-t">{real.highlight.title}</span>
                <span className="ai-row-k">
                  {real.highlight.starts_on ? formatDateRange(real.highlight.starts_on, real.highlight.ends_on) : ""}
                  {real.highlight.location_name ? ` · ${real.highlight.location_name}` : ""}
                </span>
              </div>
            )}
            {real.openCalls.length
              ? real.openCalls.map((e, k) => (
                  <div key={e.id} className="ai-row ai-pop" style={{ transitionDelay: `${0.25 + k * 0.12}s` }}>
                    <span className="ai-date">
                      <b>{e.ends_on!.slice(8, 10)}</b>
                      <small>{mon(e.ends_on!)}</small>
                    </span>
                    <span className="ai-pic" style={{ backgroundImage: `url("${proxiedImageUrl(e.cover_url!, 256)}")` }} />
                    <span className="ai-row-tx">
                      <span className="ai-row-t ai-clamp">{e.title}</span>
                      <span className="ai-tag">{closes(e)}</span>
                    </span>
                  </div>
                ))
              : fallbackRows.slice(0, real.highlight ? 2 : 3).map((r, k) => (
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
            <span className="ai-av ai-av-l" style={real.profile?.avatar ? face({ src: real.profile.avatar, pos: "50% 25%" }, 192) : face(people[0], 192)} />
            <span className="ai-prof-n">{real.profile?.name ?? tg("aiYou")}</span>
            <span className="ai-mini">
              {prof.map((w, i) => (
                <span key={i} style={pic(w, 256)} />
              ))}
            </span>
            <span className="ai-link">
              <span>samecor.com/@{real.profile?.handle ?? "you"}</span>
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
