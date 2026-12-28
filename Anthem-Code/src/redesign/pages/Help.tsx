import { lazy, Suspense, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MARKET_ON } from "@/market/flag";
import { SC_LINKS } from "../routes";
import { HELP_TOPICS, articlePath, topicPath } from "../lib/helpGuides";
import { HelpMore } from "../text/HelpParts";
import { usePageSeo } from "../lib/usePageSeo";
import { helpTopicTitle, tg, type PagesKey } from "../text/pages";
import "../styles/help.css";

/** Marketplace preview. Not in samecor.com's build. */
const HelpMarket = MARKET_ON ? lazy(() => import("@/market/site").then((m) => ({ default: m.HelpMarket }))) : null;

const TOPICS = ["All", "Account", "Posting", "Explore", "Collections", "Pricing"] as const;
type Topic = (typeof TOPICS)[number];
/** Chip words of the topics (the English names above are the URL values). */
const TOPIC_KEY: Record<Topic, PagesKey> = {
  All: "hpAll",
  Account: "hpAccount",
  Posting: "hpPosting",
  Explore: "hpExplore",
  Collections: "hpCollections",
  Pricing: "hpPricing",
};

/** Questions and answers as written in the mock (pages/Help.dc.html), as text/pages keys. */
const FAQ: ReadonlyArray<{ topic: Exclude<Topic, "All">; q: PagesKey; a: PagesKey }> = [
  { topic: "Account", q: "hpQ1", a: "hpA1" },
  { topic: "Posting", q: "hpQ2", a: "hpA2" },
  { topic: "Posting", q: "hpQ3", a: "hpA3" },
  { topic: "Explore", q: "hpQ4", a: "hpA4" },
  { topic: "Collections", q: "hpQ5", a: "hpA5" },
  { topic: "Pricing", q: "hpQ6", a: "hpA6" },
];

/**
 * The old site's help articles, linked from here (owner 2026-11-28, Beam 24), on their old URLs
 * (/help/<topic>/<article>: HelpCategory, HelpArticle). Hiring and job topics are hidden features, so they are not linked.
 */
const guides = () => HELP_TOPICS.map((c) => ({ title: helpTopicTitle(c), to: topicPath(c) }));

const topicOf = (raw: string | null): Topic => TOPICS.find((t) => t.toLowerCase() === raw) ?? "All";

/** Help Center (mock: pages/Help.dc.html). Topic and search text live in the URL: ?topic=posting&q=… */
export default function Help() {
  usePageSeo({ title: "Help Center", description: "คำถามที่พบบ่อยและวิธีใช้ SAMECOR ตั้งแต่ลงงาน จัดโปรไฟล์ ไปจนถึงอีเว้นท์", path: SC_LINKS.help }); // i18n-ok: SEO meta stays as is (owner decides SEO language)
  const [params, setParams] = useSearchParams();
  const topic = topicOf(params.get("topic"));
  // Typed text is local state so the field never waits for a router transition; the URL follows it.
  const [q, setQ] = useState(() => params.get("q") ?? "");
  const needle = q.trim().toLowerCase();
  // The mock opens the first question on arrival.
  const [open, setOpen] = useState(0);
  const uid = useId();

  const setParam = (key: "topic" | "q", value: string) => {
    // From the address bar, not the last render: two quick changes must not undo each other.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const list = FAQ.map((f, i) => ({ topic: f.topic, q: tg(f.q), a: tg(f.a), i })).filter(
    (f) => (topic === "All" || f.topic === topic) && (!needle || (f.q + f.a).toLowerCase().includes(needle)),
  );

  // R13 · the search also reads the full guides (QA C16: "รหัสผ่าน" found nothing though a guide covers it).
  const guideHits = needle
    ? HELP_TOPICS.flatMap((c) =>
        c.articles
          .filter((a) => [a.title, a.summary, ...a.body, ...(a.steps ?? []), ...(a.keywords ?? [])].join(" ").toLowerCase().includes(needle))
          .map((a) => ({ key: `${c.id}/${a.slug}`, title: a.title, topic: helpTopicTitle(c), to: articlePath(c, a) })),
      ).slice(0, 6)
    : [];

  return (
    <main className="sc-main hp-main">
      <div className="hp-card">
        {HelpMarket ? <Suspense><HelpMarket /></Suspense> : null}
        <h1>{tg("hpTitle")}</h1>
        <div className="hp-search">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input type="text" aria-label={tg("hpSearchAria")} value={q} onChange={(e) => { setQ(e.target.value); setParam("q", e.target.value); }} placeholder={tg("hpSearchPh")} />
        </div>
        <div role="group" aria-label={tg("hpTopics")} className="hp-topics">
          {TOPICS.map((t) => (
            <button key={t} type="button" aria-pressed={topic === t} onClick={() => setParam("topic", t === "All" ? "" : t.toLowerCase())}>
              {tg(TOPIC_KEY[t])}
            </button>
          ))}
        </div>
        <div>
          {list.map((f) => {
            const isOpen = open === f.i;
            const answerId = `${uid}-a${f.i}`;
            return (
              <div key={f.q} className="hp-item">
                <button type="button" aria-expanded={isOpen} aria-controls={isOpen ? answerId : undefined} onClick={() => setOpen(isOpen ? -1 : f.i)}>
                  {f.q}
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666666" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9.5l6 6 6-6" />
                  </svg>
                </button>
                {isOpen ? <p id={answerId}>{f.a}</p> : null}
              </div>
            );
          })}
          {guideHits.length ? (
            <nav aria-label={tg("hpFoundAria")} className="hp-found">
              <span>{tg("hpFromGuides")}</span>
              {guideHits.map((g) => (
                <Link key={g.key} to={g.to}>
                  {g.title}
                  <small>{g.topic}</small>
                </Link>
              ))}
            </nav>
          ) : null}
          {list.length || guideHits.length ? null : (
            <p className="hp-none">
              <span>{tg("hpNoResults")}</span>
              <small>{tg("hpNoAnswer", { q: q.trim() })}</small>
            </p>
          )}
        </div>
        <nav aria-label={tg("hpGuidesAria")} className="hp-guides">
          <span>{tg("hpGuides")}</span>
          <div>
            {guides().map((g) => (
              <Link key={g.to} to={g.to}>
                {g.title}
              </Link>
            ))}
          </div>
        </nav>
        <HelpMore />
      </div>
    </main>
  );
}
