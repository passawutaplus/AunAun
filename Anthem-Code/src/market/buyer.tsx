import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { addressArgs, province, ShipToFields, splitAddress, useShipTo, wrongAddress } from "./address";
import { needsText, stops, useCart, useCartCount, useSetCart, useSetText } from "./cart";
import { Bill, feeGroup, saleGroup, shippingGroup } from "./bill";
import { chatWithShop } from "./chat";
import { Facts } from "./details";
import { Codes, percentOff, ShopCoupons, useDeals, wasPrice } from "./deals";
import { ALL, find, Filters, left, Picked, picked, setFind, setOf, SORTS, useFind, useWindow, type Find } from "./find";
import { AskText, CartText, Notify } from "./extra";
import { Slides } from "./home";
import { ShopPage } from "./storefront";
import { categoryOf, kindName } from "./specs";
import { spread } from "./options";
import { MARKET_LINKS } from "./flag";
import type { Topic } from "./guide";
import type { Remote, Row } from "./market";
import { Stars } from "./order";
import { Pay, Unpaid, usePayPopup } from "./pay";
import { Face } from "./face";
import { ReviewList, ReviewSum } from "./reviews";
import { Big, Gallery } from "./photos";
import { Rules } from "./rules";
import { Follow, Like, Share } from "./social";
import { InPlace, PLACES, placeOf, sizeOf } from "./place";
import { Back, Btn, Card, Empty, Field, Gone, Icon, Info, KV, LeaveBtn, LoginFirst, Sheet, errorText, useApp, useRows } from "./ui";
import { AI, baht, copyNo, day, dayYear, grams, KIND, KINDS, tx } from "./words";

/** Nothing left: gone for good, or the artist may print or bring more. */
const goneWord = (l: Row) => (l.kind === "print" && (l.edition_size == null || l.sold < l.edition_size) ? "Out of stock" : "Sold");

/** How many there are and how many are left, the same words on a card, a page and in the cart. */
export const editionLine = (l: Row) => {
  if (l.kind === "digital") return "File";
  if (l.kind === "original") return "1 of 1";
  const n = Math.max(0, left(l) - (l.reserved ?? 0));
  return `${l.edition_size ? `Edition of ${l.edition_size}` : "Open edition"}${n > 0 && n <= 20 ? ` · ${n} left` : ""}`;
};

/** The shop window and the way to paying. What comes after is in my.tsx. */
export function BuyerApp() {
  const { path } = useApp();
  switch (path[0]) {
    case "work": return <Work key={path[1]} id={path[1]} />;
    case "shop": return <ShopPage id={path[1]} />;
    // A payment lies over the cart, so closing it or going back lands there.
    case "cart": case "pay": return <><Cart paying={path[0] === "pay"} />{path[0] === "pay" && path[1] && <Pay key={path[1]} id={path[1]} />}</>;
    case "checkout": return <Checkout />;
    case "rules": return <Rules />;
    case "certificate": return path[1] ? <Certificate code={path[1]} /> : <CheckCode />;
    default: return <Shop />;
  }
}

/** `bare` = on the shop's own page, where its name is said already. */
export const Grid = ({ rows, bare }: { rows: Row[]; bare?: boolean }) => {
  const { go } = useApp();
  const deals = useDeals();
  return (
    <div className="grid">
      {rows.map((l) => (
        <div key={l.id} className="cell">
          <button type="button" className="work" onClick={() => go(`${MARKET_LINKS.shop}/work/${l.id}`)}>
            <span className="pic"><img src={l.image} alt="" loading="lazy" />
              {left(l) <= 0 ? <em>{goneWord(l)}</em> : l.away ? <em>On vacation</em> : deals?.has(l.id) && <em className="off">{percentOff(deals.get(l.id)!)}</em>}
            </span>
            <b>{l.title}</b>{!bare && <small>{l.shop}</small>}<small>{editionLine(l)}</small>{l.rating?.n > 0 && <small className="rate"><Icon name="star" />{l.rating.stars.toFixed(1)} ({l.rating.n})</small>}<span className="price">{spread(l) && <small>from </small>}{baht(l.price_satang)}{deals?.has(l.id) && left(l) > 0 && <s>{baht(wasPrice(deals.get(l.id)!, l))}</s>}</span>
          </button>
          <Like l={l} on="picture" />
        </div>
      ))}
    </div>
  );
};

/** How many works are shown at first, and how many more each time. Remembered for coming back. */
const STEP = 24;
let seen = STEP;

function Shop() {
  const { go } = useApp();
  const f = useFind();
  const [n, setN] = useState(seen);
  const show = (n: number) => { seen = n; setN(n); };
  const set = (next: Find) => { setFind(next); show(STEP); };
  const { search } = useLocation();
  const navigate = useNavigate();
  // A slide or a link can lead to a category, or to a set our team put together.
  useEffect(() => {
    const at = new URLSearchParams(search), cat = at.get("cat"), one = at.get("set");
    if (!cat && !one) return;
    if (one) set({ ...ALL, set: one }); else if (categoryOf(cat!)) set({ ...ALL, cat: cat! });
    navigate(MARKET_LINKS.shop, { replace: true });
  }, [search]);
  const rows = useWindow();
  if (!rows) return null;
  const { shown, close } = find(rows, f);
  const own = f.set ? setOf(rows, f.set) : undefined;
  return (
    <div className="lay shop">
      <aside className="side filter-side" aria-label="Filters"><Filters f={f} set={set} rows={rows} /></aside>
      <div>
        {!f.cat && !picked(f, rows).length && <Slides />}
        <div className="filters">
          <input type="search" aria-label="Search" placeholder="Search works or artists" value={f.words} onChange={(e) => set({ ...f, words: e.target.value })} />
          <div className="chips">
            <span className="found">{shown.length} works</span>
            <select aria-label="Sort" value={f.sort} onChange={(e) => set({ ...f, sort: e.target.value })}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
        </div>
        <Picked f={f} set={set} rows={rows} />
        {own && <div className="set-head"><h2>{own.title}</h2>{own.line && <p>{own.line}</p>}</div>}
        {close && <p className="close-to">{tx("ไม่มีคำนี้ตรง ๆ นี่คืองานที่ใกล้เคียง", "Nothing with that exact name. These come close")}</p>}
        <section className="card">{shown.length ? <><Grid rows={shown.slice(0, n)} />{shown.length > n && <div className="acts more"><Btn kind="line" onClick={() => show(n + STEP)}>Show more</Btn></div>}</> : <Empty text={tx("ไม่พบงานที่ตรงกับที่ค้นหา", "Nothing matches")} action={<Btn kind="line" onClick={() => set(ALL)}>Show all</Btn>} />}</section>
        <p className="foot-links"><button type="button" className="link" onClick={() => go("rules")}>How it works</button><button type="button" className="link" onClick={() => go("certificate")}>Check a certificate</button><button type="button" className="link" onClick={() => go(MARKET_LINKS.studio)}>Sell your work</button></p>
      </div>
    </div>
  );
}

/** Parcels inside Thailand usually take one to three days. The last day it may leave is a rule; the rest is what to expect. */
export const Arrives = ({ by, say = tx("ราว", "Around") }: { by: string; say?: string }) => {
  const plus = (n: number) => day(new Date(+new Date(by) + n * 864e5));
  return <>{say} {plus(1)} – {plus(3)}<br /><small>{tx("ศิลปินส่งไม่เกิน", "Leaves the artist by")} {day(by)}</small></>;
};

/** "9 – 11 Jan", or "30 Jan – 1 Feb". */
const arrives = (by: string) => { const at = (n: number) => day(new Date(+new Date(by) + n * 864e5)), [a, b] = [at(1), at(3)]; return `${a.split(" ").slice(1).join(" ") === b.split(" ").slice(1).join(" ") ? a.split(" ")[0] : a} – ${b}`; };

/** The artist's own words, never changed. Written in two languages, paragraph by paragraph: the reader's comes first. */
function Story({ text }: { text: string }) {
  const thai = (t: string) => /[ก-๙]/.test(t), lines = text.split("\n"), said = lines.filter((t) => t.trim());
  const two = said.some(thai) && said.some((t) => !thai(t) && /[a-z]{3}/i.test(t));
  const [other, setOther] = useState(false), [all, setAll] = useState(false), [long, setLong] = useState(false);
  const box = useRef<HTMLParagraphElement>(null);
  const th = (tx("th", "en") === "th") !== other;
  const show = two ? lines.filter((t) => thai(t) === th).join("\n").trim() : text;
  useEffect(() => {
    const el = box.current;
    if (!el || all) return;
    const look = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 2));
    look.observe(el);
    return () => look.disconnect();
  }, [show, all]);
  return (
    <section className="story">
      <h2>Story</h2>
      <p ref={box} className={all ? "pre" : "pre short"} lang={thai(show) ? "th" : undefined}>{show}</p>
      {(long || all || two) && <div>{(long || all) && <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "Read more"}</button>}{two && <button type="button" className="link" onClick={() => { setOther(!other); setAll(false); }}>{th ? "English" : "ภาษาไทย"}</button>}</div>}
    </section>
  );
}

/** On vacation now, or soon: said before anybody buys. */
export const Away = ({ l }: { l: Row }) => {
  if (!l.vacation_until) return null;
  return (
    <p className="box">{l.away ? `${tx("ร้านพักร้อน เปิดอีกครั้ง", "On vacation, open again")} ${day(l.vacation_until)}`
      : `${tx("ร้านจะพักร้อน", "Vacation planned")} ${day(l.vacation_from)} – ${day(l.vacation_until)} ${tx("ซื้อก่อนนั้นยังส่งตามกำหนด", "Orders before it still ship on time")}`}{l.vacation_note && <small>“{l.vacation_note}”</small>}</p>
  );
};

/** Size, paper: a row of choices for each. What is gone in the company of the other choice is struck through. */
function Options({ kinds, variants, pick, image, onPick }: { kinds: { name: string; values: string[] }[]; variants: Row[]; pick: (string | undefined)[]; image: string; onPick: (p: (string | undefined)[]) => void }) {
  const pictured = variants.some((v) => v.image);
  const left_ = (v: Row) => left(v) - v.reserved;
  return (
    <div className="options">
      {kinds.map((o, i) => (
        <div key={o.name} role="group" aria-label={o.name} data-missing={pick[i] ? undefined : ""}>
          <span className="lab">{o.name}{pick[i] && <em>{pick[i]}</em>}</span>
          <div className="chips">{o.values.map((v) => {
            const fits = variants.filter((x) => x.pick[i] === v && kinds.every((_, j) => j === i || !pick[j] || x.pick[j] === pick[j]));
            const none = !fits.some((x) => left(x) > 0);
            return <button type="button" key={v} className={none ? "none" : undefined} aria-pressed={pick[i] === v} aria-label={none ? `${v}, sold out` : v} onClick={() => onPick(kinds.map((_, j) => (j === i ? (pick[i] === v && o.values.length > 1 ? undefined : v) : pick[j])))}>{i === 0 && pictured && <img src={variants.find((x) => x.pick[0] === v)?.image ?? image} alt="" />}{v}</button>;
          })}</div>
        </div>
      ))}
      {(() => { const v = variants.find((x) => kinds.every((_, j) => x.pick[j] === pick[j])); const n = v ? left_(v) : Infinity; return n > 0 && n <= 5 && <small className="few">{tx(`เหลือ ${n} ชิ้น`, `Only ${n} left`)}</small>; })()}
    </div>
  );
}

/** Counted once a day for each browser. The artist sees how many, never who. */
async function seenToday(m: Remote, me: string | null, id: string) {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const was = JSON.parse(localStorage.getItem("mk-seen") ?? "{}"), ids: string[] = was.day === today ? was.ids : [];
    if (ids.includes(id)) return;
    localStorage.setItem("mk-seen", JSON.stringify({ day: today, ids: [...ids, id].slice(-500) }));
  } catch { /* storage is off: counted each time */ }
  await m.call(me, "view_add", id).catch(() => undefined);
}

function Work({ id }: { id: string }) {
  const { m, me, act, go, login, explain } = useApp();
  const setCart = useSetCart(), setNote = useSetText();
  const [zoom, setZoom] = useState(false);
  // `cover` = the picture of an option that is only half picked.
  const [cover, setCover] = useState<string | null>(null), [at, setAt] = useState(0);
  const rows = useRows("work", [id]);
  const w = rows?.[0];
  // The address may be an option's own (from a cart or an order): then that one is picked already.
  const [picked, setPicked] = useState<(string | undefined)[] | null>(null);
  const kinds = (w?.options ?? []) as { name: string; values: string[] }[], variants = (w?.variants ?? []) as Row[];
  const pick = picked ?? variants.find((v) => v.id === id)?.pick ?? kinds.map((o) => (o.values.length === 1 ? o.values[0] : undefined));
  const chosen = kinds.length ? variants.find((v) => kinds.every((_, i) => v.pick[i] === pick[i])) : undefined;
  const missing = kinds.filter((_, i) => !pick[i]).map((o) => o.name.toLowerCase());
  // From here on `l` is what would go in the cart: the option, once one is picked.
  const l = w && (chosen ? ({ ...w, ...chosen, image: chosen.image ?? w.image } as Row) : w);
  const reviews = useRows(w ? "reviewsOfWork" : null, [w?.id]);
  const shop = useRows(l ? "shop" : null, [l?.shop_id])?.[0];
  const said = useRows(l ? "reviewsOfShop" : null, [l?.shop_id]);
  const others = useRows(l ? "worksOfShop" : null, [l?.shop_id])?.filter((x) => x.id !== w!.id && left(x) > 0).slice(0, 4);
  const waiting = useRows(me ? "openCheckout" : null, [me])?.[0];
  const leaves = useRows("leavesBy")?.[0]?.t;
  const cart = useCart(true).rows, inCart = cart?.some((x) => x.id === l?.id);
  const deal = useDeals()?.get(w?.id);
  const extra = useRows(w ? "extraOf" : null, [w?.id])?.[0];
  const place = l ? placeOf(l) : "";
  const views = (useRows(place ? "viewsOf" : null, [w?.id])?.[0]?.views ?? []) as string[];
  const [text, setText] = useState(""), [noText, setNoText] = useState(false);
  const [wall, setWall] = useState(false);
  useEffect(() => { if (w && w.shop_id !== me) void seenToday(m, me, w.id); }, [w?.id]);
  if (!rows) return null;
  if (!w || !l) return <Empty text={tx("ไม่พบงานชิ้นนี้ อาจถูกนำออกแล้ว", "This work isn't here any more")} action={<Btn onClick={() => go("")}>Back to shop</Btn>} />;
  const mine = !!waiting?.listings?.includes(l.id);
  const gone = left(l) <= 0;
  const busy = !gone && l.edition_total != null && left(l) - l.reserved <= 0;
  const digital = l.kind === "digital";
  const own = l.shop_id === me;
  const pics: string[] = [chosen ? l.image : cover ?? l.image, ...(l.photos ?? [])];
  const chat = chatWithShop(l.shop_id, l.id);
  const write = () => { setNoText(true); document.querySelector<HTMLElement>(".ask-text input, .ask-text textarea")?.focus(); };
  const choose = () => { const row = document.querySelector<HTMLElement>(".options [data-missing] button"); row?.scrollIntoView({ block: "center", behavior: "smooth" }); row?.focus({ preventScroll: true }); };
  const taken = (x: Row) => left(x) > 0 && x.edition_total != null && left(x) - x.reserved <= 0;
  const add = (x: Row, name = "") => <Btn disabled={x.away || taken(x)} onClick={() => (extra?.ask_must && !text.trim() ? write() : act(async () => { await setCart(x, 1); if (text.trim()) await setNote(x.id, text); }, tx("ใส่ตะกร้าแล้ว", "Added to cart")))}>{x.away ? `On vacation until ${day(x.vacation_until)}` : taken(x) ? "Someone is paying" : name ? `Add ${name} to cart · ${baht(x.price_satang)}` : <>Add to cart<span className="only-phone" aria-hidden="true"> · {baht(x.price_satang)}</span></>}</Btn>;
  /* "See it in place" has the sizes too. They are the same choice as here, so what is on the wall is what goes in the cart. */
  const sized = (size: string) => variants.filter((v) => (sizeOf(v) || sizeOf(w)) === size);
  const pickFor = (size: string) => kinds.map((_, i) => { const all = [...new Set(sized(size).map((v) => v.pick[i] as string))]; return all.length === 1 ? all[0] : all.find((v) => v === pick[i]); });
  const fitting = [...new Set(variants.filter((v) => kinds.every((_, i) => !pick[i] || v.pick[i] === pick[i])).map((v) => sizeOf(v) || sizeOf(w)))];
  const pickSize = (size: string) => { if (!sized(size).length) return; const p = pickFor(size), v = variants.find((x) => x.pick[0] === p[0] && x.image); setPicked(p); setCover(v ? v.image : null); setAt(0); };
  const buyOf = (size: string) => {
    if (own || l.for_buyer) return undefined;
    const p = kinds.length ? pickFor(size) : [], v = variants.find((x) => kinds.every((_, i) => x.pick[i] === p[i])), x = kinds.length ? v && ({ ...w, ...v, image: v.image ?? w.image } as Row) : l;
    const lacks = kinds.filter((_, i) => !p[i]).map((o) => o.name.toLowerCase());
    if (!x) return <LeaveBtn then={() => { pickSize(size); setTimeout(choose, 60); }}>Choose {lacks.length === 1 ? lacks[0] : "options"}</LeaveBtn>;
    if (cart?.some((c) => c.id === x.id)) return <Btn kind="line" onClick={() => go("cart")}>In your cart · View</Btn>;
    if (left(x) <= 0) return <Btn disabled>{goneWord(x)}</Btn>;
    if (extra?.ask_must && !text.trim()) return <LeaveBtn then={write}>Add your text first</LeaveBtn>;
    return add(x, x.pick?.[0] ? kinds.map((k, i) => (k.values.length > 1 ? x.pick[i] : "")).filter(Boolean).join(" · ") : "");
  };
  return (
    <>
      <button type="button" className="back" onClick={() => (history.state?.idx > 0 ? history.back() : go(""))}><Icon name="back" />{history.state?.idx > 0 ? "Back" : "Marketplace"}</button>
      <div className="two art">
        <div className="hero-side"><Gallery pics={pics} at={at} onAt={setAt} label={l.title} onZoom={() => setZoom(true)} />
          {pics.length > 1 && <div className="thumbs">{pics.map((src, i) => <button type="button" key={i} aria-label={`Picture ${i + 1}`} aria-pressed={at === i} onClick={() => setAt(i)}><img src={src} alt="" /></button>)}</div>}</div>
        {wall && <InPlace l={l} variants={variants} views={views} size={fitting.length === 1 ? fitting[0] : sizeOf(l)} onSize={pickSize} buy={buyOf} onClose={() => setWall(false)} />}
        {zoom && <Big src={pics[0]} pics={pics} at={at} onAt={setAt} label={l.title} onClose={() => setZoom(false)} />}
        <div className="buy-side">
          <Card look="buy">
            <div className="head"><h1 lang={/[ก-๙]/.test(l.title) ? "th" : undefined}>{l.title}</h1>{!l.for_buyer && <span>{own && <Like l={w} />}{place && !extra?.place_off && <button type="button" className="round soft on-wall" aria-label={`See it: ${PLACES[place].button.toLowerCase()}`} title={PLACES[place].button} onClick={() => setWall(true)}><Icon name="room" /><span>{PLACES[place].button}</span></button>}<Share path={`${MARKET_LINKS.shop}/work/${w.id}`} title={`${l.title} · ${l.shop}`} image={l.image} /></span>}</div>
            <div className="by-line"><button type="button" className="by" onClick={() => go(`shop/${l.shop_id}`)}><Face look="face-s" src={shop?.avatar} name={l.shop} />{l.shop}<Icon name="badge" /></button>{shop && <Follow shop={shop} />}</div>
            <div className="price"><p className="big">{!chosen && spread(w) ? `${baht(w.price_satang)} – ${baht(w.price_to)}` : baht(l.price_satang)}{deal && <s>{!chosen && spread(w) ? wasRange(deal, w, variants) : baht(wasPrice(deal, l))}</s>}</p>
              {deal && <p className="deal"><em>{percentOff(deal)}</em>{tx("ถึง", "Until")} {day(deal.ends_at)}</p>}
              {!digital && <p className="edition">{editionLine(l)}{l.kind === "original" || l.edition_size ? <Info about="certificate" /> : null}</p>}</div>
            {(l.medium || l.size) && <p className="made">{l.medium}{l.medium && l.size && <br />}{l.size}{l.ai_use !== "none" && <><br />{AI[l.ai_use]}<Info about="ai" /></>}</p>}
            {l.for_buyer && <p className="box">{tx("ราคานี้ทำให้คุณคนเดียว", "This price is only for you")}</p>}
            {kinds.length > 0 && <Options kinds={kinds} variants={variants} pick={pick} image={w.image} onPick={(p) => { setPicked(p); const v = variants.find((x) => x.pick[0] === p[0] && x.image); setCover(v ? v.image : null); setAt(0); }} />}
            <Away l={l} />
            {mine ? <Unpaid /> : busy && <p className="box">{tx("มีคนกำลังจ่ายเงินอยู่ ถ้าไม่สำเร็จงานจะกลับมาใน 30 นาที", "Someone is paying for it now. If they don't, it is back within 30 minutes")}</p>}
            {!own && !l.for_buyer && !gone && <Codes shop={l.shop_id} work={w.id} price={l.price_satang} />}
            {!own && extra?.ask && !gone && !inCart && <AskText ask={extra} value={text} onChange={(t) => { setText(t); setNoText(false); }} bad={noText} />}
            <div className="acts stick">
              {own ? <Btn onClick={() => go(`${MARKET_LINKS.studio}/works?edit=${w.id}`)}>Edit this work</Btn> : (gone || busy) && !inCart && !l.for_buyer && !mine ? <Notify l={l} say={gone ? goneWord(l) : "Someone is paying"} /> : gone ? <Btn disabled>{goneWord(l)}</Btn> : !own && missing.length > 0 ? <Btn onClick={choose}>Choose {missing.length > 1 ? "options" : missing[0]}</Btn> : inCart ? <Btn onClick={() => go("cart")}>In your cart · View</Btn>
                : add(l)}
              {!own && (
                <span className="pair">
                  <button type="button" aria-label="Ask the artist" title="Ask the artist" onClick={() => (me ? go(chat) : login(chat))}><Icon name="chat" /></button>
                  {!l.for_buyer && <Like l={w} on="bar" />}
                </span>
              )}
            </div>
            <ul className="sure">
              {!digital && !gone && !l.away && leaves && <li><Icon name="truck" /><span>{tx("ถึงราว", "Arrives")} {arrives(leaves)}</span></li>}
              <li><Icon name="box" /><span>{digital ? tx("ดาวน์โหลดทันที", "Download at once") : `${tx("ค่าส่ง", "Shipping")} ${!chosen && variants.some((v) => v.shipping_satang > l.shipping_satang) ? `${tx("เริ่ม", "from")} ` : ""}${baht(l.shipping_satang)} · ${tx("ในไทย", "Thailand only")}`}</span>{!digital && <Info about="shipping" />}</li>
              <li><Icon name="lock" /><button type="button" onClick={() => explain("protection")}>Money held safely</button><Info about="protection" /></li>
            </ul>
          </Card>
        </div>
        <div className="about">
          {l.story && <Story text={l.story} />}
          <Facts l={l} onAsk={own ? undefined : (what) => { const to = `${chat}&ask=${encodeURIComponent(what)}`; if (me) go(to); else login(to); }}
            type={categoryOf(l.category) ? `${kindName(l)} · ${categoryOf(l.category)!.label}` : kindName(l)}
            more={[
              ...(categoryOf(l.category) ? [] : [["Medium", l.medium], ...(l.size ? [["Size", l.size]] : [])] as [string, string][]),
              ...(l.kind === "print" && l.edition_size && l.number_look !== "none" && left(l) > 0 ? [["Your number", l.number_order === "random" ? tx("สุ่มจากที่เหลือ", "Picked at random from what is left") : tx("เลขถัดไปที่ยังว่าง", "The next one free")] as [string, string]] : []),
              ["AI", AI[l.ai_use], "ai"],
            ]}
            buying={[
              ...(!digital && l.shipping_extra_satang != null ? [["Each extra piece", `+${baht(l.shipping_extra_satang)}`] as [string, string]] : []),
              ...(!digital && !gone && !l.away && leaves ? [["Leaves the artist", `${tx("ไม่เกิน", "by")} ${day(leaves)}`] as [string, string]] : []),
              ["Payment", l.card ? tx("PromptPay หรือบัตรเครดิต", "PromptPay or card") : "PromptPay only", "pay"],
              ...((l.weight_g || l.parcel) && !missing.length ? [["Packed", [l.weight_g && grams(l.weight_g), l.parcel].filter(Boolean).join(" · ")] as [string, string]] : []),
            ]}
            artist={(l.profile || !!said?.length) && <p className="facts">{!!said?.length && <span><Icon name="star" />Shop {(said.reduce((n, r) => n + r.stars, 0) / said.length).toFixed(1)} ({said.length})</span>}{l.profile && <Link className="link" to={`/@${l.profile}`}>@{l.profile}</Link>}</p>}
            foot={l.post && <Link className="link more" to={`/showcase/${l.post}`}>See the post on SAMECOR</Link>} />
          {!!reviews?.length && (
            <Card title="Reviews" >
              <ReviewSum rows={reviews} file={digital} /><ReviewList rows={reviews} mine={own} />
            </Card>
          )}
        </div>
      </div>
      {!!others?.length && <section className="more-works"><header><h2>More from {l.shop}</h2><button type="button" className="link" onClick={() => go(`shop/${l.shop_id}`)}>See all</button></header><Grid rows={others} /></section>}
    </>
  );
}

const wasRange = (d: Row, w: Row, variants: Row[]) => { const all = variants.map((v) => wasPrice(d, v)).sort((a, b) => a - b); return all.length ? `${baht(all[0])} – ${baht(all.at(-1)!)}` : baht(wasPrice(d, w)); };

/** What each work cost when the cart was last looked at, so a price that went up is said and not found out. */
const SEEN = "mk-cart-prices";
const seenPrices = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SEEN) ?? "{}"); } catch { return {}; } };

function Cart({ paying }: { paying: boolean }) {
  const { m, me, act, go, login } = useApp();
  const setCart = useSetCart();
  const { rows, aside, list, goods, ship, fullShip, full, codes, offers } = useCart();
  const { gone } = useCartCount();
  const waiting = !!useRows(me ? "openCheckout" : null, [me])?.length;
  const [asked, setAsked] = useState(false), [before] = useState(seenPrices), deals = useDeals();
  useEffect(() => { if (rows) try { localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(rows.map((l) => [l.id, l.price_satang])))); } catch { /* storage is off */ } }, [rows]);
  if (!rows) return null;
  const dealOf = (l: Row) => [...(deals?.values() ?? [])].find((d) => d.was[l.id]);
  const noCard = [...new Set(list.filter((g) => g.items.some((l) => !l.card)).map((g) => g.shop))];
  const taken = !!gone && <div className="banner"><span>{gone} {tx("งานในตะกร้าไม่ได้ขายแล้ว", gone > 1 ? "works in your cart left the shop" : "work in your cart left the shop")}</span><Btn kind="line" onClick={() => act(() => m.call(me, "cart_tidy"))}>Remove</Btn></div>;
  const why = (l: Row) => ({ gone: goneWord(l), away: `${tx("ร้านพักร้อนถึง", "On vacation until")} ${day(l.vacation_until)}`, few: tx(`เหลือ ${left(l)} คุณเลือก ${l.qty}`, `Only ${left(l)} left, you chose ${l.qty}`), busy: tx("มีคนกำลังจ่าย ว่างอีกครั้งใน 30 นาทีถ้าเขาไม่จ่าย", "Someone is paying. Free again within 30 minutes if they don't") })[l.stop as Exclude<ReturnType<typeof stops>, "">];
  const later = !!aside.length && (
    <Card title="Set aside" sub={tx("ไม่คิดเงิน จ่ายชิ้นอื่นได้เลย", "Not counted. You can pay for the rest")}>
      {aside.map((l) => (
        <div className="line" key={l.id}><img src={l.image} alt="" />
          <div><Link to={`${MARKET_LINKS.shop}/work/${l.id}`}><b>{l.title}</b></Link><small>{l.shop}</small><small className="warn">{why(l)}</small>
            <span className="qty">{l.stop === "few" && <button type="button" className="link" onClick={() => act(() => setCart(l, left(l)))}>Take {left(l)}</button>}<button type="button" className="link" onClick={() => act(() => setCart(l, 0), tx("เอาออกแล้ว", "Removed"))}>Remove</button></span></div>
          <span>{baht(l.price_satang * l.qty)}</span></div>
      ))}
    </Card>
  );
  if (!rows.length) return <><Unpaid watch={!paying} />{taken}{later}<Empty text={aside.length ? tx("ยังไม่มีชิ้นที่จ่ายได้ตอนนี้", "Nothing here can be paid right now") : tx("ตะกร้ายังว่าง", "Your cart is empty")} action={<Btn onClick={() => go("")}>Browse works</Btn>} /></>;
  return (
    <div className="two wide">
      <div className="stack">
        <Unpaid watch={!paying} />
        {taken}
        {list.map((g) => (
          <Card key={g.items[0].id} title={g.shop} info={g.digital ? undefined : "shipping"} side={<small>{g.digital ? "Files" : `Shipping ${baht(g.ship)}`}</small>}>
            {g.items.map((l) => (
              <div className="line" key={l.id}>
                <img src={l.image} alt="" />
                <div><Link to={`${MARKET_LINKS.shop}/work/${l.id}`}><b>{l.title}</b></Link><small>{[l.size && l.size !== "-" ? l.size : kindName(l), !g.digital && editionLine(l)].filter(Boolean).join(" · ")}</small>{l.vacation_from && <small>{tx("ร้านจะพักร้อน", "Shop on vacation")} {day(l.vacation_from)} – {day(l.vacation_until)}</small>}
                  {dealOf(l) && <small className="deal"><em>{percentOff(dealOf(l)!)}</em>{tx("ถึง", "Until")} {day(dealOf(l)!.ends_at)}</small>}
                  {before[l.id] < l.price_satang && <small className="warn">{tx(`ดีลจบแล้ว จาก ${baht(before[l.id])} เป็น ${baht(l.price_satang)}`, `The deal ended: ${baht(before[l.id])} is now ${baht(l.price_satang)}`)}</small>}
                  <span className="qty">
                    {l.kind === "print" && !l.for_buyer && <>
                      <button type="button" aria-label={`Less ${l.title}`} disabled={l.qty < 2} onClick={() => act(() => setCart(l, l.qty - 1))}>−</button>
                      <span>{l.qty}</span>
                      <button type="button" aria-label={`More ${l.title}`} disabled={l.qty >= Math.min(20, left(l) - l.reserved)} onClick={() => act(() => setCart(l, l.qty + 1))}>+</button>
                    </>}
                    <button type="button" className="link" onClick={() => act(() => setCart(l, 0), tx("เอาออกแล้ว", "Removed"))}>Remove</button>
                  </span>
                  <CartText l={l} bad={asked} />
                  {l.mine && <small className="warn">{tx("คุณมีไฟล์นี้แล้ว โหลดซ้ำได้ฟรีในออเดอร์เดิม", "You own this file already. Download it again from your order")}</small>}
                </div>
                <span>{(dealOf(l) || l.now < l.price_satang) && <s>{baht((dealOf(l)?.was[l.id] ?? l.price_satang) * l.qty)}</s>}{baht(l.now * l.qty)}</span>
              </div>
            ))}
            {!g.digital && <ShopCoupons shop={g.items[0].shop_id} used={codes.filter((c) => c.shop_id === g.items[0].shop_id)} offers={offers.filter((c) => c.shop_id === g.items[0].shop_id)} />}
          </Card>
        ))}
        {later}
      </div>
      <Card title="Total" info="protection">
        <KV rows={[["Works", baht(full)], ...(full > goods ? [["Discount", `−${baht(full - goods)}`] as [string, string]] : []), ["Shipping", fullShip ? baht(fullShip) : "–", "shipping"], ...(fullShip > ship ? [["Shipping coupon", `−${baht(fullShip - ship)}`] as [string, string]] : [])]} />
        <p className="big">{baht(goods + ship)}</p>
        <div className="acts stick pay-bar"><span className="only-phone"><small>Total</small><b>{baht(goods + ship)}</b></span><Btn kind={waiting ? "line" : undefined} onClick={() => { if (rows.some(needsText)) { setAsked(true); document.querySelector(".ask-line.bad, .ask-line[data-needed]")?.scrollIntoView({ block: "center", behavior: "smooth" }); return act(async () => { throw new Error("text_needed"); }); } return me ? go("checkout") : login(`${MARKET_LINKS.shop}/checkout`); }}>{me ? "Checkout" : "Log in to pay"}</Btn></div>
        <p className="note-i">{noCard.length ? tx(`${noCard.join(", ")} รับเฉพาะ PromptPay`, `${noCard.join(", ")} takes PromptPay only`) : tx("PromptPay ไม่มีค่าธรรมเนียม", "PromptPay has no fee")}<Info about="pay" /></p>
      </Card>
    </div>
  );
}

function Checkout() {
  const { me } = useApp();
  const last = useRows(me ? "lastAddress" : null, [me]);
  const saved = useRows(me ? "addresses" : null, [me, "buyer"]);
  if (!me) return <LoginFirst title="Log in to pay" text={tx("ของในตะกร้ายังอยู่ครบ", "Your cart is kept")} />;
  return last && saved && <CheckoutForm last={last[0]} saved={saved} />;
}

const PAY_CHOICE = "mk-pay";
/** `gift` = the words for the card; null = not a gift. */
type Choice = { card: boolean; code: string; gift: string | null };
export const payChoice = {
  read(): Choice { try { return { card: false, code: "", gift: null, ...JSON.parse(sessionStorage.getItem(PAY_CHOICE) ?? "{}") }; } catch { return { card: false, code: "", gift: null }; } },
  set: (v: Choice) => sessionStorage.setItem(PAY_CHOICE, JSON.stringify(v)),
  clear: () => sessionStorage.removeItem(PAY_CHOICE),
};

function CheckoutForm({ last, saved }: { last?: Row; saved: Row[] }) {
  const { m, me, act, go } = useApp();
  const popup = usePayPopup();
  const waiting = useRows("openCheckout", [me])?.[0];
  const { rows, list, goods, ship, fullShip, codes, offers } = useCart();
  // Kept for this tab, so coming back from a payment page finds the same choices.
  const kept = payChoice.read();
  const [wantsCard, setCard] = useState(kept.card);
  const [typed, setTyped] = useState(kept.code);
  const [code, setCode] = useState(kept.code);
  const noCard = list.filter((g) => g.items.some((l) => !l.card)).map((g) => g.shop);
  // With 022_pay_popup.sql the way to pay is chosen in the popup; before that, here.
  const card = !m.turns && wantsCard && !noCard.length;
  const [gift, setGift] = useState(kept.gift);
  const [codeBad, setCodeBad] = useState("");
  useEffect(() => payChoice.set({ card: wantsCard, code, gift }), [wantsCard, code, gift]);
  // The database does the sums; the page shows them and sends the total back to be checked.
  const quote = useRows("billQuote", [goods, ship, card ? "card" : "qr", code])?.[0];
  const cardQuote = useRows(noCard.length ? null : "billQuote", [goods, ship, "card", code])?.[0];
  // What each work cost when this page opened: if the artist changes it meanwhile, we say so.
  const [first, setFirst] = useState<Record<string, number>>({});
  useEffect(() => { if (rows) setFirst((f) => ({ ...Object.fromEntries(rows.map((l) => [l.id, l.price_satang])), ...f })); }, [rows?.length]);
  const moved = rows?.filter((l) => first[l.id] !== undefined && first[l.id] !== l.price_satang) ?? [];
  // The last bill stays on the page while a new one is worked out.
  const [bill, setBill] = useState<Row | undefined>();
  useEffect(() => { if (quote) setBill(quote); }, [quote]);
  const total = bill?.total ?? goods + ship;
  const [request] = useState(() => crypto.randomUUID());
  const [tried, setTried] = useState(false);
  const leaves = useRows("leavesBy")?.[0]?.t;
  // The main saved address, or without any the one used last.
  const to = useShipTo(saved, !saved.length && last ? splitAddress({ name: last.ship_name, phone: last.ship_phone, address: last.ship_address }) : undefined);
  const f = to.f;
  if (!rows) return null;
  if (!rows.length) return <Empty text={tx("ไม่มีชิ้นที่จ่ายได้ตอนนี้", "Nothing to pay for right now")} action={<Btn onClick={() => go("cart")}>View cart</Btn>} />;
  const parcel = list.some((g) => !g.digital);
  const missing = parcel && Object.values(wrongAddress(f)).some(Boolean);
  return (
    <>
      <Back to="cart" label="Cart" />
      <div className="two wide">
        {parcel ? (
          <Card title="Ship to" info="shipping" side={<span className="tag">Thailand</span>}>
            <ShipToFields s={to} tried={tried} />
            <div className="gift"><div className="gift-ask"><label className="check"><input type="checkbox" checked={gift !== null} onChange={(e) => setGift(e.target.checked ? "" : null)} />This is a gift</label><Info about="gift" /></div>
              {gift !== null && <Field label="Message on the card" hint={`${gift.length} / 300 · ${tx("ไม่มีราคาในกล่อง", "No price in the box")}`}><textarea rows={3} maxLength={300} value={gift} onChange={(e) => setGift(e.target.value)} placeholder={tx("เช่น สุขสันต์วันเกิดนะ จากมีนา", "For example: Happy birthday, from Mina")} /></Field>}</div>
          </Card>
        ) : <Card title="Digital only"><p>{tx("ดาวน์โหลดได้ทันทีหลังจ่าย", "Download as soon as you have paid")}</p></Card>}
        <Card title="Payment" info="pay">
          {!m.turns && <div className="roles two-up">
            <button type="button" aria-pressed={!card} onClick={() => setCard(false)}><b>PromptPay</b><small>{tx("ไม่มีค่าธรรมเนียม", "No fee")}</small></button>
            <button type="button" aria-pressed={card} disabled={!!noCard.length} onClick={() => setCard(true)}><b>Card</b><small>{noCard.length ? tx(`${noCard[0]} ไม่รับบัตร`, `${noCard[0]} takes no cards`) : cardQuote ? `+${baht(cardQuote.fee - cardQuote.help)}` : tx("มีค่าธรรมเนียม", "With a fee")}</small></button>
          </div>}
          {!m.turns && wantsCard && !!noCard.length && <p className="box">{tx(`${noCard[0]} ไม่รับบัตร เปลี่ยนเป็น PromptPay ให้แล้ว`, `${noCard[0]} takes no cards, so this is PromptPay now`)}</p>}
          {moved.map((l) => <p className="box warn" role="status" key={l.id}>{tx(`${l.title} เปลี่ยนราคาจาก ${baht(first[l.id])} เป็น ${baht(l.price_satang)}`, `${l.title} went from ${baht(first[l.id])} to ${baht(l.price_satang)}`)}</p>)}
          {list.filter((g) => !g.digital).map(({ items: [{ shop_id: shop }] }) => <ShopCoupons key={shop} shop={shop} used={codes.filter((c) => c.shop_id === shop)} offers={offers.filter((c) => c.shop_id === shop)} />)}
          {(code && !bill?.wrong
            ? <p className="code-on"><span><Icon name="check" />{code}</span><button type="button" className="link" onClick={() => { setCode(""); setTyped(""); }}>Remove</button></p>
            : <form className="code" onSubmit={async (e) => {
                e.preventDefault();
                const word = typed.replace(/\s/g, "").toUpperCase();
                setCodeBad("");
                // One box for both: a shop's own code first, then ours for shipping.
                const no = await m.call(me, "shop_code_use", word).then(() => "", (x: Error) => x.message);
                if (!no) { setTyped(""); setCode(""); await act(async () => undefined); } else if (no === "code_unknown" || no === "not_yet") setCode(word); else setCodeBad(no);
              }}>
                <Field label="Discount code" bad={codeBad ? errorText(new Error(codeBad)) : !!code && bill?.wrong && (bill.need ? tx(`ใช้ได้เมื่องานครบ ${baht(bill.need)} เพิ่มอีก ${baht(bill.need - goods)}`, `Works from ${baht(bill.need)}. Add ${baht(bill.need - goods)} more`) : errorText(new Error(bill.wrong)))}><input value={typed} onChange={(e) => { setTyped(e.target.value); setCodeBad(""); }} maxLength={20} autoComplete="off" autoCapitalize="characters" /></Field>
                <Btn kind="line" type="submit" disabled={!typed.trim()}>Use</Btn>
              </form>)}
          <Bill total={total} groups={[
            ...list.map((g) => ({ title: `${g.shop}${g.digital ? " · files" : ""}`, sum: g.full, open: true, lines: g.items.map((l) => [`${l.title}${l.qty > 1 ? ` × ${l.qty}` : ""}`, l.price_satang * l.qty] as [string, number]) })),
            ...codes.filter((c) => !c.wrong && c.slot !== "ship").flatMap((c) => saleGroup(c.code, c.off)),
            ...shippingGroup(rows.map((l) => ({ ...l, ship: list.flatMap((g) => g.items).find((x) => x.id === l.id)?.ship })), fullShip, bill?.off, code, fullShip - ship, codes.filter((c) => c.slot === "ship" && c.off).map((c) => c.code).join(" ")),
            ...(bill ? feeGroup(bill.fee, bill.help, card) : []),
          ]} />
          {waiting && <p className="note-i"><Icon name="clock" /><span>{tx(`แทนที่ยอดที่รอจ่าย ${baht(waiting.total_satang)} QR เดิมจะใช้ไม่ได้`, `Takes the place of the ${baht(waiting.total_satang)} payment waiting. Its QR stops working`)}</span></p>}
          <div className="acts stick">
            <Btn onClick={async () => {
              setTried(true);
              let id = "";
              if (await act(async () => { if (missing) throw new Error("missing_fields"); if (parcel && to.keep) await m.call(me, "address_save", null, "buyer", ...addressArgs(f), false); id = await m.call(me, "checkout_pay", request, ...(parcel ? addressArgs(f) : ["", "", ""]), total, card ? "card" : "qr", bill?.wrong ? "" : code); // Not the one just asked for? Then an earlier payment turned out to be paid: show that one, and leave it as it is.
                const [made] = await m.q(me, "checkout", [id]); if (parcel && gift !== null && made?.request_id === request) await m.call(me, "gift_set", id, gift); })) popup(id);
            }} disabled={!quote || quote !== bill}>Pay {baht(total)}</Btn>
          </div>
          {m.turns && <p className="note-i">{noCard.length ? tx(`${noCard[0]} รับเฉพาะ PromptPay`, `${noCard[0]} takes PromptPay only`) : tx("เลือก QR หรือบัตรในหน้าถัดไป", "Choose QR or card next")}<Info about="pay" /></p>}
          {parcel && leaves && <p className="note-i"><Icon name="clock" /><span><Arrives by={leaves} say={tx("ของถึงราว", "Arrives around")} /></span></p>}
          {parcel && !wrongAddress(f).zip && <p className="note-i"><Icon name="truck" />{tx("ส่งไป", "Ships to")} {province(f.zip)}, Thailand</p>}
          <p className="note-i"><Icon name="lock" />{tx("เราพักเงินไว้จนกว่าคุณจะได้ของ", "We hold the money until you have the work")}<Info about="protection" /></p>
        </Card>
      </div>
    </>
  );
}

/** Anyone holding a work can see whether its certificate is ours. */
function CheckCode() {
  const { go } = useApp();
  const [code, setCode] = useState("");
  return (
    <>
      <Back to="" label="Shop" />
      <div className="narrow"><Card title="Check a certificate" info="certificate">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (code.trim()) go(`certificate/${encodeURIComponent(code.trim().toUpperCase())}`); }}>
          <Field label="Code"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SCA-…" autoComplete="off" /></Field>
          <div className="acts"><Btn type="submit">Check</Btn></div>
        </form>
      </Card></div>
    </>
  );
}

function Certificate({ code }: { code: string }) {
  const { m, me, go } = useApp();
  const [c, setC] = useState<Row | null | undefined>();
  // Asked as nobody: anyone with the code can check it.
  useEffect(() => void m.q(null, "certificateFind", [decodeURIComponent(code)]).then((r) => setC(r[0] ?? null)), [m, code]);
  if (c === undefined) return null;
  if (!c) return <Empty text={tx("ไม่พบเลขนี้ ใบรับรองนี้อาจไม่ได้มาจากเรา", "We don't know this code. The certificate may not be ours")} action={<Btn onClick={() => go("certificate")}>Try another code</Btn>} />;
  return (
    <>
      {me ? <Back to={`${MARKET_LINKS.my}/certificates`} label="Certificates" /> : <Back to="" label="Shop" />}
      <div className="cert card">
        <img src={c.image} alt={c.title} />
        <div>
          <span className="lab">Certificate of authenticity<Info about="certificate" /></span>
          <h1>{c.title}</h1>
          <p>{c.artist}</p>
          <KV rows={[["Edition", copyNo(c) || "Open edition"], ["Medium", c.medium], ...(c.size && c.size !== "-" ? [["Size", c.size] as [string, string]] : []), ["Code", <b className="num">{c.code}</b>], ["Issued", c.issued_at ? dayYear(c.issued_at) : "–"],
            ["Status", <span className={c.status === "valid" ? "tag ok" : "tag"}>{c.status === "valid" ? "Valid" : c.status === "void" ? "Void" : "Pending"}</span>]]} />
          {c.status !== "valid" && <p className="th">{c.status === "void" ? tx("ใบนี้ถูกยกเลิกแล้ว", "This one was cancelled") : tx("ใช้ได้เมื่อออเดอร์เสร็จ", "Valid once the order is complete")}</p>}
        </div>
      </div>
    </>
  );
}
