import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { setLang, useLang } from "@/lib/i18n";
import { onEscape, useBackCloses } from "@/redesign/shell/panels";
import { ALL, Filters, find, left, setFind, suggest, useFind, useWindow } from "./find";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { CATEGORIES } from "./specs";
import { Btn, Icon, Sheet, useApp, useRows } from "./ui";
import { baht, tx } from "./words";

const RECENT = "mk-recent";
const recentNow = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
const keepRecent = (v: string[]) => { try { localStorage.setItem(RECENT, JSON.stringify(v.slice(0, 6))); } catch { /* storage is off */ } };

/** Search over the whole screen, like the main app's (redesign/main/AppSearch): the box near the thumb, the closest works while typing. */
function SearchScreen({ onClose }: { onClose: () => void }) {
  const { go } = useApp();
  const f = useFind();
  const rows = useWindow() ?? [];
  const [value, setValue] = useState(f.words);
  const [recent, setRecent] = useState(recentNow);
  const input = useRef<HTMLInputElement>(null);
  const typed = value.trim();
  const hits = typed ? suggest(rows, typed) : [];
  const shops = typed ? [...new Map(rows.filter((l) => l.shop.toLowerCase().includes(typed.toLowerCase())).map((l) => [l.shop_id, l])).values()].slice(0, 2) : [];
  const maybe = rows.filter((l) => left(l) > 0 && !l.away).sort((a, b) => b.likes - a.likes).slice(0, 6);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Once the screen is up, so the keyboard doesn't fight the movement.
    const t = setTimeout(() => input.current?.focus(), still ? 0 : 320);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); document.body.style.overflow = was; };
  }, []);
  useEffect(() => onEscape(onClose), [onClose]);
  useBackCloses(true, onClose);
  const submit = (q: string) => {
    const words = q.trim();
    if (words) keepRecent([words, ...recent.filter((x) => x !== words)]);
    setFind({ ...ALL, words });
    onClose();
    go(MARKET_LINKS.shop);
  };
  const forget = (q: string) => { const next = recent.filter((x) => x !== q); setRecent(next); keepRecent(next); };
  const open = () => { if (typed) keepRecent([typed, ...recent.filter((x) => x !== typed)]); onClose(); };
  return createPortal(
    <div className="as mk-as" role="dialog" aria-modal="true" aria-label="Search Marketplace">
      <div className="as-in">
        <h2 className="as-h">Search Marketplace</h2>
        {typed ? (
          <div className="as-hits">
            {shops.map((l) => <Link key={l.shop_id} to={`${MARKET_LINKS.shop}/shop/${l.shop_id}`} className="sp-hit" onClick={open}><span className="mk-as-shop" aria-hidden="true"><Icon name="shop" /></span><span className="sp-name">{l.shop}</span><span className="sp-kind">SHOP</span></Link>)}
            {hits.map((l) => <Link key={l.id} to={`${MARKET_LINKS.shop}/work/${l.id}`} className="sp-hit" onClick={open}><img src={l.image} alt="" /><span className="sp-name">{l.title}<small>{l.shop}</small></span><span className="mk-as-price">{baht(l.price_satang)}</span></Link>)}
            {!hits.length && !shops.length && <p className="as-p">{tx("ยังไม่มีงานที่ใกล้เคียง ลองคำอื่น", "Nothing close yet. Try another word")}</p>}
          </div>
        ) : (
          <>
            {recent.length > 0 && <ul className="as-recent mk-as-recent">{recent.map((q) => (
              <li key={q}><button type="button" className="as-q" onClick={() => submit(q)}><span>{q}</span></button><button type="button" className="as-rm" aria-label={`Remove ${q}`} onClick={() => forget(q)}><Icon name="close" /></button></li>
            ))}</ul>}
            {maybe.length > 0 && <>
              <p className="as-flabel">You may like</p>
              <div className="mk-as-maybe">{maybe.map((l) => <Link key={l.id} to={`${MARKET_LINKS.shop}/work/${l.id}`} onClick={open}><img src={l.image} alt="" /><span>{l.title}</span></Link>)}</div>
            </>}
          </>
        )}
        <form className="as-form" role="search" onSubmit={(e) => { e.preventDefault(); submit(value); }}>
          <label className="as-box"><Icon name="search" /><input ref={input} type="search" className="as-t" enterKeyHint="search" autoComplete="off" maxLength={60} aria-label="Search works or artists" placeholder="Search works or artists" value={value} onChange={(e) => setValue(e.target.value)} /></label>
          <button type="button" className="as-x" aria-label="Close search" onClick={onClose}><Icon name="close" /></button>
        </form>
      </div>
    </div>, document.querySelector(".sc-app") ?? document.body);
}

/** Phones and tablets, in the header: filters on the shop's own page, search everywhere in the shop. */
export function HeaderTools({ home }: { home: boolean }) {
  const [open, setOpen] = useState<"" | "search" | "filters">("");
  const opener = useRef<HTMLButtonElement>(null);
  const f = useFind();
  const n = [f.kind, f.shop, f.price, f.size, f.colour, f.way, f.room, f.set, f.sold, f.sort !== "new"].filter(Boolean).length;
  return (
    <>
      {home && <button type="button" className="sc-ib mk-tool" aria-label={n ? `Filters, ${n} on` : "Filters"} aria-haspopup="dialog" onClick={() => setOpen("filters")}><Icon name="filter" />{!!n && <i className="mk-dot" />}</button>}
      <button type="button" ref={opener} className="sc-ib mk-tool" aria-label="Search" aria-haspopup="dialog" onClick={() => setOpen("search")}><Icon name="search" /></button>
      {open === "search" && <SearchScreen onClose={() => { setOpen(""); opener.current?.focus({ preventScroll: true }); }} />}
      {open === "filters" && createPortal(<div className="mk mk-layer"><FilterSheet onClose={() => setOpen("")} /></div>, document.querySelector(".sc-app") ?? document.body)}
    </>
  );
}
function FilterSheet({ onClose }: { onClose: () => void }) {
  const f = useFind();
  const rows = useWindow() ?? [];
  return <Sheet title="Filters" onClose={onClose}><Filters f={f} set={setFind} rows={rows} sort /><div className="acts"><Btn kind="line" onClick={() => setFind({ ...ALL, words: f.words })}>Clear</Btn><Btn onClick={onClose}>Show {find(rows, f).shown.length} works</Btn></div></Sheet>;
}

/** Second line of the header: what we sell, as words. The same row as on Home and Event. */
export function Categories() {
  const f = useFind();
  const rows = useWindow() ?? [];
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (on) row.current!.scrollLeft = on.offsetLeft - 60;
  }, [f.cat, rows.length]);
  return (
    <div className="mk-cats" role="group" aria-label="Category" ref={row}>
      {[["", "All"], ...CATEGORIES.filter((c) => rows.some((l) => l.category === c.key)).map((c) => [c.key, c.label])].map(([k, l]) => (
        <button type="button" key={k} aria-pressed={f.cat === k} onClick={() => { setFind({ ...f, cat: k, kind: "" }); scrollTo({ top: 0 }); }}>{l}</button>
      ))}
    </div>
  );
}

/** Ours to fill (Back office › Slides): a brand, an artist or a kind of work. Moves by itself until somebody touches it. */
export function Slides() {
  const { go } = useApp();
  const rows = useRows("slides")?.filter((s) => s.shown);
  const track = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const [at, setAt] = useState(0);
  const n = rows?.length ?? 0;
  const to = (i: number) => { const t = track.current, s = t?.children[i] as HTMLElement | undefined; if (t && s) t.scrollTo({ left: s.offsetLeft - (t.clientWidth - s.clientWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  useEffect(() => {
    if (n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!touched.current && !document.hidden) to((at + 1) % n); }, 6000);
    return () => clearInterval(t);
  }, [n, at]);
  if (!rows || !n) return null;
  const moved = () => {
    const t = track.current!, mid = t.scrollLeft + t.clientWidth / 2;
    const near = [...t.children].map((c) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).clientWidth / 2 - mid));
    setAt(near.indexOf(Math.min(...near)));
  };
  const stop = () => { touched.current = true; };
  return (
    <section className="slides" aria-label="Featured" onPointerDown={stop} onKeyDown={stop} onWheel={stop}>
      <div className="slides-row" ref={track} onScroll={moved}>
        {rows.map((s: Row) => {
          const inside = <><img src={s.image} alt="" /><span><b>{s.title}</b>{s.line && <small>{s.line}</small>}</span></>;
          return s.link ? <button type="button" key={s.id} onFocus={stop} onClick={() => go(s.link)}>{inside}</button> : <div key={s.id}>{inside}</div>;
        })}
      </div>
      {n > 1 && <div className="slides-dots">{rows.map((s, i) => <button type="button" key={s.id} aria-label={`Slide ${i + 1} of ${n}`} aria-current={at === i ? "true" : undefined} onClick={() => to(i)}><i /></button>)}</div>}
    </section>
  );
}

/** Phones: the header has no room for the language, so it is at the end of every page. */
export function LangLink() {
  const thai = useLang() === "th";
  return <button type="button" className="link lang-end" lang={thai ? "en" : "th"} aria-label={thai ? "English" : "ภาษาไทย"} onClick={() => setLang(thai ? "en" : "th")}>{thai ? "English" : "ภาษาไทย"}</button>;
}
