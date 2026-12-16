import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BAHT } from "./baht";
import { useAuth } from "@/hooks/useAuth";
import {
  getMyWaitlist,
  joinWaitlist,
  leaveWaitlist,
  type FutureFeature,
  type FutureRole,
  type WaitlistRow,
} from "@/server/queries/futureWaitlist";
import { loginHref } from "../lib/loginHref";
import { SC_LINKS } from "../routes";
import SamecorMark from "../text/SamecorMark";
import { JobsApply, JobsChat, ShopFront, ShopMadeBy, ShopOrders, ShopProduct } from "./FutureSlides";
import { ToolCard } from "./FutureTools";
import { FUTURE_SEEN_KEY } from "./futureSeen";
import "../styles/future.css";

/**
 * Future Feature (owner 2026-12-15, in the account menu under My Studio, prototype "Future Feature"): what SAMECOR is building next, for the GroundControl ad.
 * Two views, Jobs and Shops (both 2027; owner 2026-12-16 dropped the quarters), switched by a pill; each is one full-screen slide per swipe up like
 * the app intro (AppIntro.tsx). English only (owner). The last slide of each lets a signed-in member join the
 * waitlist by role (anthem.future_waitlist); a guest is sent to log in first and comes back here.
 * The pictures are drawn examples, not real works or prices.
 */

type View = "jobs" | "shop";
type Feat = { key: FutureFeature; name: string; when: string; roles: ReadonlyArray<readonly [FutureRole, string, string]> };

const FEATS: Record<View, Feat> = {
  jobs: {
    key: "jobs",
    name: "Jobs",
    when: "2027",
    roles: [
      ["seek", "I'm looking for work", "Freelance, full-time or one-off gigs"],
      ["hire", "I'm hiring", "Studios, brands or anyone looking for a designer"],
    ],
  },
  shop: {
    key: "shops",
    name: "Shops",
    when: "2027",
    roles: [
      ["sell", "I want to sell my work", "Prints, art toys, crafts, digital files"],
      ["buy", "I want to shop", "Buy work from people you follow"],
    ],
  },
};
const LAST: Record<View, number> = { jobs: 5, shop: 5 };
const other = (v: View): View => (v === "jobs" ? "shop" : "jobs");

const Check = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/* ---------- Jobs feed: two columns of job cards (drawn examples) ---------- */
type Job = {
  badge: readonly [string, string];
  title: string;
  pay: string;
  unit: string;
  ini: string;
  studio: string;
  h: number;
  bg: string;
  art: "cafe" | "dot" | "blobs" | { word: string; color: string };
  hot?: string;
};
const JOBS: Job[] = [
  { badge: ["Freelance", "#EE3D29"], title: "Logo and CI for a new café", pay: BAHT + "15k–25k", unit: "", ini: "MS", studio: "Moho Studio", h: 150, bg: "#E9E4DA", art: "cafe" },
  { badge: ["Full-time", "#282929"], title: "Graphic Designer, brand team", pay: BAHT + "25k–32k", unit: "/mo", ini: "BR", studio: "Baan Roast", h: 110, bg: "#282929", art: { word: "Graphic|Designer", color: "#F2F2F0" } },
  { badge: ["Part-time", "#2F6FDB"], title: "Motion designer for short clips", pay: BAHT + "250", unit: "/hr", ini: "SF", studio: "Sanam Films", h: 120, bg: "#DDE6F4", art: "dot" },
  { badge: ["Freelance", "#EE3D29"], title: "LINE stickers, 8 characters", pay: BAHT + "4,000", unit: "", ini: "NN", studio: "Nok Noi Toys", h: 140, bg: "#FFF1C9", art: "blobs", hot: "Urgent" },
  { badge: ["Internship", "#3C9A5F"], title: "UI/UX intern, 3 months", pay: BAHT + "9,000", unit: "/mo", ini: "HD", studio: "Hok Design", h: 100, bg: "#E4EBE3", art: { word: "UI/UX|Intern", color: "#2E5B3C" } },
  { badge: ["Freelance", "#EE3D29"], title: "Live music poster, A2", pay: BAHT + "3,500", unit: "", ini: "LR", studio: "Lantern Room", h: 120, bg: "#EE3D29", art: { word: "Live|Poster", color: "#fff" } },
];

function JobArt({ art }: { art: Job["art"] }) {
  if (art === "cafe")
    return (
      <>
        <i style={{ left: "16%", top: "22%", width: "42%", height: "52%", background: "#6B4E3D", borderRadius: 4 }} />
        <i style={{ left: "50%", top: "40%", width: "34%", aspectRatio: "1", background: "#F2F2F0", borderRadius: "50%" }} />
      </>
    );
  if (art === "dot") return <i style={{ left: "24%", top: "16%", width: "52%", aspectRatio: "1", background: "#2F6FDB", borderRadius: "50%" }} />;
  if (art === "blobs")
    return (
      <>
        <i style={{ left: "12%", top: "16%", width: "46%", aspectRatio: "1", background: "#F29A1F", borderRadius: "46% 54% 40% 60%" }} />
        <i style={{ left: "46%", top: "44%", width: "38%", aspectRatio: "1", background: "#282929", borderRadius: "60% 40% 55% 45%" }} />
      </>
    );
  const [a, b] = art.word.split("|");
  return (
    <span className="wd" style={{ color: art.color }}>
      {a}
      <br />
      {b}
    </span>
  );
}

function JobCard({ j, k }: { j: Job; k: number }) {
  return (
    <div className="jc pop" style={{ transitionDelay: `${(0.12 + k * 0.08).toFixed(2)}s` }}>
      <div className="cv" style={{ height: j.h, background: j.bg }}>
        <JobArt art={j.art} />
        <span className="bd">
          <b style={{ background: j.badge[1] }} />
          {j.badge[0]}
        </span>
        {j.hot ? <span className="ht">{j.hot}</span> : null}
      </div>
      <div className="ct">{j.title}</div>
      <div className="cp">
        {j.pay}
        <small>{j.unit}</small>
      </div>
      <div className="cf">
        <u>{j.ini}</u>
        {j.studio}
      </div>
    </div>
  );
}

/* ---------- Shops feed: categories and two columns of works for sale (drawn examples) ---------- */
type Prod = {
  title: string;
  studio: string;
  price: string;
  bg: string;
  fg: string;
  shape: CSSProperties;
  h: number;
  badge?: string;
  edition: string;
};
const PRODS: Prod[][] = [
  [
    { title: "Riso print: Floating market", studio: "Play Studio", price: BAHT + "890", bg: "#E9E4DA", fg: "#EE3D29", shape: { left: "22%", top: "12%", width: "56%", height: "76%", borderRadius: 3 }, h: 190, edition: "Limited 30" },
    { title: "Art toy “Kor”", studio: "Mook.toys", price: BAHT + "2,400", bg: "#DDE3E6", fg: "#282929", shape: { left: "26%", top: "22%", width: "48%", height: "78%", borderRadius: "50% 50% 6px 6px" }, h: 170, badge: "Pre-order", edition: "Limited 30" },
    { title: "Commission: portrait in my style", studio: "Pim Draws", price: "from " + BAHT + "1,500", bg: "#F4E3DF", fg: "#EE3D29", shape: { left: "24%", top: "18%", width: "52%", height: "64%", borderRadius: "50% 50% 40% 40%" }, h: 160, badge: "Commission open", edition: "3 slots left" },
  ],
  [
    { title: "Poster A2 “Same Core”", studio: "Not Graphic", price: BAHT + "690", bg: "#282929", fg: "#F2F2F0", shape: { left: "16%", top: "14%", width: "68%", height: "72%", borderRadius: 3 }, h: 150, edition: "Limited 50" },
    { title: "Watercolor painting, one of a kind", studio: "Fah Paints", price: BAHT + "4,800", bg: "#F2F2F0", fg: "#8BA888", shape: { left: "14%", top: "8%", width: "72%", height: "84%", borderRadius: "50%" }, h: 220, edition: "1 of 1" },
    { title: "Zine “Bangkok Nights”", studio: "Hok Press", price: BAHT + "250", bg: "#F1E7C9", fg: "#282929", shape: { left: "28%", top: "14%", width: "44%", height: "72%", borderRadius: 2 }, h: 160, edition: "Limited 100" },
  ],
];
const CATS = ["All", "1 of 1", "Limited", "Pre-order", "Commissions", "Prints", "Posters", "Art toys", "Figures", "Crafts", "Ceramics", "Digital files", "Zines", "Books", "Studio merch"];

function ProdCard({ p, k }: { p: Prod; k: number }) {
  return (
    <div className="sc pop" style={{ transitionDelay: `${(0.12 + k * 0.08).toFixed(2)}s` }}>
      <div className="si" style={{ height: p.h, background: p.bg }}>
        <i style={{ background: p.fg, ...p.shape }} />
        <span className="sb">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 3h12v18l-6-4-6 4z" />
          </svg>
        </span>
        {p.badge ? <span className="spo">{p.badge}</span> : null}
      </div>
      <div className="st">{p.title}</div>
      <div className="ss">{p.studio}</div>
      <div className="sp">
        {p.price}
        <small className={p.edition === "1 of 1" ? "one" : undefined}>{p.edition}</small>
      </div>
    </div>
  );
}

function ShopFeed() {
  const [cat, setCat] = useState("All");
  return (
    <div className="vis sfeed">
      {/* only a look: the chips light up, the cards stay */}
      <div className="schips">
        {CATS.map((c) => (
          <button key={c} type="button" className={c === cat ? "on" : undefined} aria-pressed={c === cat} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="scols" aria-hidden="true">
        {PRODS.map((col, c) => (
          <div key={c} className="col">
            {col.map((p, i) => (
              <ProdCard key={p.title} p={p} k={c * 3 + i} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- the page ---------- */
export default function FuturePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const decks = { jobs: useRef<HTMLDivElement>(null), shop: useRef<HTMLDivElement>(null) };
  const [view, setView] = useState<View>("jobs");
  const [cur, setCur] = useState(0);
  const [seen, setSeen] = useState<Record<View, Set<number>>>(() => ({ jobs: new Set([0]), shop: new Set() }));
  const [fresh, setFresh] = useState(false);
  const viewRef = useRef(view);
  viewRef.current = view;

  // sheet: which feature, the roles ticked, "email me too", sending, error, done
  const [sheet, setSheet] = useState<View | null>(null);
  const [shown, setShown] = useState<View>("jobs"); // what the sheet shows, kept while it slides away
  const [pick, setPick] = useState<FutureRole[]>([]);
  const [emailOk, setEmailOk] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const firstInput = useRef<HTMLInputElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const { data: rows } = useQuery({
    queryKey: ["future-waitlist", user?.id],
    queryFn: () => getMyWaitlist(user!.id),
    enabled: !!user,
    staleTime: 60_000,
    retry: false,
  });
  const joined = (v: View): WaitlistRow | undefined => rows?.find((r) => r.feature === FEATS[v].key);

  // the red dot on Future Feature (account menu) goes once the page is seen
  useEffect(() => {
    try {
      localStorage.setItem(FUTURE_SEEN_KEY, "1");
      window.dispatchEvent(new Event("sc-future-seen"));
    } catch {
      /* private mode: no dot anyway */
    }
  }, []);

  // the page under this one stays still
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, []);

  // which slide is on screen: same rule as the app intro (more than 55% in view)
  useEffect(() => {
    const ios: IntersectionObserver[] = [];
    (Object.keys(decks) as View[]).forEach((v) => {
      const deck = decks[v].current;
      if (!deck) return;
      const io = new IntersectionObserver(
        (es) => {
          for (const e of es) {
            if (!e.isIntersecting || e.intersectionRatio < 0.55) continue;
            const k = Number((e.target as HTMLElement).dataset.k);
            setSeen((s) => (s[v].has(k) ? s : { ...s, [v]: new Set(s[v]).add(k) }));
            if (viewRef.current === v) setCur(k);
          }
        },
        { root: deck, threshold: [0.55] },
      );
      deck.querySelectorAll("[data-k]").forEach((el) => io.observe(el));
      ios.push(io);
    });
    return () => ios.forEach((io) => io.disconnect());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A slide still taller than the screen (short phones) shrinks its parts a little, never below 78%. */
  const fit = useCallback(() => {
    const deck = decks[viewRef.current].current;
    if (!deck) return;
    deck.querySelectorAll<HTMLElement>(".fs").forEach((sl) => {
      if (sl.matches(".feedpg, .storepg, .last")) return;
      const box = sl.matches(".chatpg") ? sl.querySelector<HTMLElement>(".chatv") : sl;
      if (!box) return;
      const kids = Array.from(box.children) as HTMLElement[];
      kids.forEach((c) => c.style.removeProperty("zoom"));
      let room: number;
      let need: number;
      if (box === sl) {
        const cs = getComputedStyle(sl);
        room = sl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        need = kids.reduce((a, c) => {
          const m = getComputedStyle(c);
          return a + c.offsetHeight + parseFloat(m.marginTop) + parseFloat(m.marginBottom);
        }, 0);
      } else {
        room = box.clientHeight;
        need = box.scrollHeight;
      }
      if (room > 0 && need > room + 1) {
        const z = String(Math.max(0.78, Math.floor((room / need) * 100) / 100));
        kids.forEach((c) => c.style.setProperty("zoom", z));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
  }, [fit, view, cur]);
  useEffect(() => {
    const on = () => requestAnimationFrame(fit);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [fit]);

  const reduce = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  /** Switch view: the other one starts again at its first slide. */
  const show = (v: View) => {
    if (v === view) return;
    setView(v);
    setCur(0);
    setSeen((s) => ({ ...s, [v]: new Set<number>() }));
    setFresh(false);
    requestAnimationFrame(() => {
      const d = decks[v].current;
      if (d) d.scrollTop = 0;
      if (!reduce()) setFresh(true);
      setSeen((s) => ({ ...s, [v]: new Set([0]) }));
    });
  };

  const openSheet = (v: View, pre: FutureRole) => {
    if (!user) {
      navigate(loginHref(SC_LINKS.future));
      return;
    }
    const row = joined(v);
    setPick(row ? [...row.roles] : [pre]);
    setEmailOk(row ? row.email_ok : true);
    setErr("");
    setDone(false);
    setSheet(v);
    setShown(v);
    window.setTimeout(() => firstInput.current?.focus(), 320);
  };
  const closeSheet = () => {
    if (!busy) setSheet(null);
  };

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSheet();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const save = async () => {
    if (!user || !sheet || !pick.length || busy) return;
    setBusy(true);
    setErr("");
    try {
      await joinWaitlist(user.id, FEATS[sheet].key, pick, emailOk);
      await queryClient.invalidateQueries({ queryKey: ["future-waitlist", user.id] });
      setDone(true);
      window.setTimeout(() => closeBtn.current?.focus(), 50);
    } catch {
      setErr("Couldn't save just now. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const leave = async () => {
    if (!user || !sheet || busy) return;
    setBusy(true);
    setErr("");
    try {
      await leaveWaitlist(user.id, FEATS[sheet].key);
      await queryClient.invalidateQueries({ queryKey: ["future-waitlist", user.id] });
      setSheet(null);
    } catch {
      setErr("Couldn't save just now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const cls = (v: View, k: number, extra = "") => `fs${extra ? ` ${extra}` : ""}${seen[v].has(k) ? " on" : ""}`;
  const roleName = (v: View, r: FutureRole) => FEATS[v].roles.find((x) => x[0] === r)?.[1] ?? r;

  const switcher = () => (
    <div className="switch" role="group" aria-label="Switch view">
      <p>Keep exploring</p>
      <div className="mini big">
        <button type="button" aria-pressed={view === "jobs"} onClick={() => show("jobs")}>
          Jobs
        </button>
        <button type="button" aria-pressed={view === "shop"} onClick={() => show("shop")}>
          Shops
        </button>
      </div>
    </div>
  );

  const join = (v: View) => {
    const row = joined(v);
    const [a, b] = FEATS[v].roles;
    return (
      <>
        <div className="join r">
          <button type="button" className="main" onClick={() => openSheet(v, a[0])}>
            {a[1]}
          </button>
          <button type="button" onClick={() => openSheet(v, b[0])}>
            {b[1]}
          </button>
        </div>
        <div className="state" aria-live="polite">
          {row ? (
            <p>
              <Check /> You&rsquo;re on the waitlist: <b>{row.roles.map((r) => roleName(v, r)).join(" and ")}</b>. Tap a button to edit.
            </p>
          ) : null}
        </div>
      </>
    );
  };

  const f = FEATS[shown];

  return (
    <main className={sheet ? "fu fu-open" : "fu"} lang="en" aria-label="Future">
      <div className="ftop">
        <Link to={SC_LINKS.home} aria-label="SAMECOR home">
          <SamecorMark />
        </Link>
        <div className="mini" role="group" aria-label="Switch view">
          <button type="button" aria-pressed={view === "jobs"} onClick={() => show("jobs")}>
            Jobs
          </button>
          <button type="button" aria-pressed={view === "shop"} onClick={() => show("shop")}>
            Shops
          </button>
        </div>
      </div>
      <div className="dots" aria-hidden="true">
        {Array.from({ length: LAST[view] + 1 }, (_, k) => (
          <i key={k} className={k === cur ? "cur" : undefined} />
        ))}
      </div>
      <div className={cur === LAST[view] ? "fhint hide" : "fhint"} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M6 14l6-6 6 6" />
        </svg>
        Swipe up
      </div>

      {/* ---------- Jobs ---------- */}
      <div ref={decks.jobs} className={view === "jobs" && fresh ? "deck in" : "deck"} hidden={view !== "jobs"} aria-label="Jobs">
        <section data-k="0" className={cls("jobs", 0, "feedpg")}>
          <span className="pill r">Jobs · 2027</span>
          <h2 className="r">
            Find work
            <br />
            <b>with your work.</b>
          </h2>
          <div className="vis jfeed" aria-hidden="true">
            <div className="col">
              {[0, 2, 4].map((i) => (
                <JobCard key={i} j={JOBS[i]} k={i} />
              ))}
            </div>
            <div className="col">
              {[1, 3, 5].map((i) => (
                <JobCard key={i} j={JOBS[i]} k={i} />
              ))}
            </div>
          </div>
        </section>
        <section data-k="1" className={cls("jobs", 1)}>
          <h2 className="r">
            Apply with
            <br />
            <b>your portfolio.</b>
          </h2>
          <JobsApply />
        </section>
        <section data-k="2" className={cls("jobs", 2, "chatpg")}>
          <h2 className="r">
            Get hired
            <br />
            <b>in chat.</b>
          </h2>
          <JobsChat />
        </section>
        <section data-k="3" className={cls("jobs", 3, "tslide")}>
          <span className="pill r">SAMECOR tools for you</span>
          <h2 className="r">
            Quote and file,
            <br />
            <b>in seconds.</b>
          </h2>
          <div className="vis tcs">
            <ToolCard k={0} delay={0} active={view === "jobs" && cur === 3} />
            <ToolCard k={1} delay={260} active={view === "jobs" && cur === 3} />
          </div>
        </section>
        <section data-k="4" className={cls("jobs", 4, "tslide")}>
          <span className="pill r">SAMECOR tools for you</span>
          <h2 className="r">
            Tax and clients,
            <br />
            <b>in one place.</b>
          </h2>
          <div className="vis tcs">
            <ToolCard k={2} delay={0} active={view === "jobs" && cur === 4} />
            <ToolCard k={3} delay={260} active={view === "jobs" && cur === 4} />
          </div>
        </section>
        <section data-k="5" className={cls("jobs", 5, "last")}>
          <span className="pill r">Jobs · 2027</span>
          <h2 className="r">
            Be the first
            <br />
            <b>to know.</b>
          </h2>
          {join("jobs")}
          {switcher()}
        </section>
      </div>

      {/* ---------- Shops ---------- */}
      <div ref={decks.shop} className={view === "shop" && fresh ? "deck in" : "deck"} hidden={view !== "shop"} aria-label="Shops">
        <section data-k="0" className={cls("shop", 0, "feedpg")}>
          <span className="pill r">Shops · 2027</span>
          <h2 className="r">
            Your shop,
            <br />
            <b>your potential.</b>
          </h2>
          <ShopFeed />
        </section>
        <section data-k="1" className={cls("shop", 1)}>
          <h2 className="r">
            Buy straight
            <br />
            <b>from the artist.</b>
          </h2>
          <ShopProduct />
        </section>
        <section data-k="2" className={cls("shop", 2, "storepg")}>
          <h2 className="r">
            Your own
            <br />
            <b>shop front.</b>
          </h2>
          <ShopFront />
        </section>
        <section data-k="3" className={cls("shop", 3)}>
          <h2 className="r">
            Made by
            <br />
            <b>creatives only.</b>
          </h2>
          <ShopMadeBy onToggle={() => window.setTimeout(fit, 340)} />
        </section>
        <section data-k="4" className={cls("shop", 4)}>
          <h2 className="r fu-oh">
            Orders in
            <br />
            <b>your pocket.</b>
            <span className="o-bell" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
                <path d="M12 3v2" />
                <g className="o-clap">
                  <path d="M10 20.5a2 2 0 0 0 4 0" />
                </g>
              </svg>
              <i className="o-dot" />
            </span>
          </h2>
          <ShopOrders />
        </section>
        <section data-k="5" className={cls("shop", 5, "last")}>
          <span className="pill r">Shops · 2027</span>
          <h2 className="r">
            See you
            <br />
            <b>in 2027.</b>
          </h2>
          {join("shop")}
          {switcher()}
        </section>
      </div>

      {/* ---------- waitlist sheet ---------- */}
      <div className="scrim" onClick={closeSheet} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="fu-sheet-title" aria-hidden={!sheet}>
        <div className="grab" />
        {!done ? (
          <>
            <h3 id="fu-sheet-title">Get {f.name} updates</h3>
            <p className="sub">Opens in {f.when}. Which one is you?</p>
            {f.roles.map(([k, t, d], i) => (
              <label key={k} className="opt">
                <input
                  ref={i === 0 ? firstInput : undefined}
                  type="checkbox"
                  value={k}
                  checked={pick.includes(k)}
                  onChange={(e) => setPick((p) => (e.target.checked ? [...p.filter((x) => x !== k), k] : p.filter((x) => x !== k)))}
                />
                <span>
                  <em>
                    <b>{t}</b>
                    <small>{d}</small>
                  </em>
                  <i className="box">
                    <Check />
                  </i>
                </span>
              </label>
            ))}
            <label className="sw">
              Email me too
              <input type="checkbox" checked={emailOk} onChange={(e) => setEmailOk(e.target.checked)} />
            </label>
            {err ? (
              <p className="fine err" role="alert">
                {err}
              </p>
            ) : null}
            <button type="button" className="go" disabled={!pick.length || busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Join the waitlist"}
            </button>
            {joined(shown) ? (
              <button type="button" className="ghost" disabled={busy} onClick={() => void leave()}>
                Leave the waitlist
              </button>
            ) : null}
          </>
        ) : null}
        {done ? (
          <div className="ok">
            <div className="tick">
              <Check size={34} />
            </div>
            <h3 id="fu-sheet-title">You&rsquo;re on the waitlist</h3>
            <p className="sub">
              We&rsquo;ll let you know before {f.name} opens in {f.when}.
            </p>
            <div className="roles">
              {pick.map((r) => (
                <span key={r}>{roleName(shown, r)}</span>
              ))}
            </div>
            {joined(other(shown)) ? null : (
              <button
                type="button"
                className="go"
                onClick={() => {
                  const o = other(shown);
                  setSheet(null);
                  show(o);
                }}
              >
                See {FEATS[other(shown)].name}
              </button>
            )}
            <button ref={closeBtn} type="button" className="ghost" onClick={closeSheet}>
              Close
            </button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
