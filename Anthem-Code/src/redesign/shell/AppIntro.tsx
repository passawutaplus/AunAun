import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { SC_LINKS } from "../routes";
import SamecorMark from "../text/SamecorMark";
import { useTouchWorks, type TouchWork } from "../text/useTouchWorks";
import { tg, type PagesKey } from "../text/pages";
import { useQuery } from "@tanstack/react-query";
import { getIntroEvents, getIntroPeople, getIntroProfile, getIntroSpace, type IntroEvent } from "@/server/queries/appIntro";
import "../styles/app-intro.css";
import { APP_INTRO_KEY } from "./appIntroGate";

/**
 * First open of the store app (owner 2026-12-13, prototype "App first open: Get in touch").
 * Full-screen slides, one per swipe up, no Skip: the last one's Explore opens the Showcase home, and its works fly
 * into the feed's first tiles (transition B "Flow"). Shown once per install; until Explore is pressed it shows again.
 * When it shows: appIntroGate.ts.
 */
const bg = (src: string | null | undefined, width: number): CSSProperties =>
  src ? { backgroundImage: `url("${proxiedImageUrl(src, width)}")` } : {};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`) : null);
const mon = (d: Date) => d.toLocaleDateString("en-GB", { month: "short" });
/** "18 – 28 Feb 2027" (or "29 Oct 2026 – 28 Feb 2027" across months). */
function span(e: IntroEvent): string {
  const a = day(e.starts_on);
  const b = day(e.ends_on);
  if (!a) return "";
  const full = (d: Date) => `${d.getDate()} ${mon(d)} ${d.getFullYear()}`;
  if (!b || +a === +b) return full(a);
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? `${a.getDate()} – ${full(b)}` : `${full(a)} – ${full(b)}`;
}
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
  const [today] = useState(() => ymd(new Date()));
  const q = { staleTime: 10 * 60_000, retry: 1 };
  const people = useQuery({ queryKey: ["sc-intro-people"], queryFn: getIntroPeople, ...q }).data ?? [];
  const profile = useQuery({ queryKey: ["sc-intro-profile"], queryFn: getIntroProfile, ...q }).data ?? null;
  const spaceSrc = useQuery({ queryKey: ["sc-intro-space"], queryFn: getIntroSpace, ...q }).data ?? [];
  const ev = useQuery({ queryKey: ["sc-intro-events", today], queryFn: () => getIntroEvents(today), ...q }).data;
  // the owner's picks, or (until they load / if they fail) six random works
  const space = spaceSrc.length >= 4 ? spaceSrc : [0, 1, 2, 3, 4, 5].map((i) => pick(i)?.src ?? "").filter(Boolean);
  // people row: real profile pictures, with a work picture woven in (owner: "ผสมภาพกราฟิก")
  const faces = people.slice(0, 4).map((p) => p.avatar);
  const row: string[] = [];
  faces.forEach((f, i) => {
    row.push(f);
    if (i === 0 || i === 2) row.push(pick(20 + i)?.src ?? "");
  });
  const more = Math.max(people.length - faces.length, 0) + 4;
  const closes = (e: IntroEvent) => {
    const end = day(e.ends_on);
    const n = end ? Math.round((+end - +new Date(`${today}T00:00:00`)) / 86_400_000) : -1;
    return n <= 0 ? tg("aiClosesToday") : tg(n === 1 ? "aiClosesTomorrow" : "aiClosesIn").replace("{n}", String(n));
  };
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
          <div className="ai-vis ai-pin" aria-hidden="true">
            {space.map((src, i) => (
              <img key={src} className="ai-pop" src={proxiedImageUrl(src, 384)} alt="" style={{ transitionDelay: `${0.1 + i * 0.06}s` }} />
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
              {row.map((src, i) => (
                <span key={i} className="ai-av" style={bg(src, 128)} />
              ))}
              <span className="ai-more">+{more}</span>
            </div>
            <div className="ai-chat">
              <span className="ai-bub ai-pop">{tg("gtBubble1")}</span>
              <span className="ai-bub ai-me ai-pop">{tg("gtBubble2")}</span>
            </div>
            <span className="ai-chip ai-pop">
              <span className="ai-av" style={bg(faces[1] ?? faces[0], 96)} />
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
            {ev?.highlight && (
              <div className="ai-hl ai-pop">
                <span className="ai-hl-pic" style={bg(ev.highlight.cover, 720)}>
                  <span className="ai-hl-tag">{tg("aiHighlight")}</span>
                </span>
                <span className="ai-hl-t">{ev.highlight.title}</span>
                <span className="ai-row-k">{span(ev.highlight)}</span>
              </div>
            )}
            {(ev?.calls ?? []).map((e, k) => {
              const end = day(e.ends_on);
              return (
                <div key={e.id} className="ai-row ai-pop" style={{ transitionDelay: `${0.2 + k * 0.12}s` }}>
                  <span className="ai-date">
                    <b>{end ? String(end.getDate()).padStart(2, "0") : ""}</b>
                    <small>{end ? mon(end) : ""}</small>
                  </span>
                  <span className="ai-pic" style={bg(e.cover, 256)} />
                  <span className="ai-row-tx">
                    <span className="ai-row-t">{e.title}</span>
                    <span className="ai-tag">{closes(e)}</span>
                  </span>
                </div>
              );
            })}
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
            <span className="ai-av ai-av-l" style={bg(profile?.avatar, 160)} />
            <span className="ai-prof-n">{profile?.name ?? tg("aiYou")}</span>
            <span className="ai-mini">
              {[0, 1, 2].map((i) => (
                <span key={i} style={profile?.works[i] ? bg(profile.works[i], 256) : pic(pick(9 + i), 256)} />
              ))}
            </span>
            <span className="ai-link">
              <span>samecor.com/@{profile?.username ?? "you"}</span>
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
