import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { addressArgs, province, ShipToFields, splitAddress, useShipTo, wrongAddress } from "./address";
import { stops, useCart, useCartCount, useSetCart } from "./cart";
import { Bill, feeGroup, shippingGroup } from "./bill";
import { chatWithShop } from "./chat";
import { Facts } from "./details";
import { asked, CATEGORIES, categoryOf, told } from "./specs";
import { spread } from "./options";
import { MARKET_LINKS } from "./flag";
import type { Topic } from "./guide";
import type { Row } from "./market";
import { Stars } from "./order";
import { Pay, Unpaid } from "./pay";
import { Face } from "./face";
import { ReviewList, ReviewSum } from "./reviews";
import { Big } from "./photos";
import { Rules } from "./rules";
import { Artist, Follow, Like, Share } from "./social";
import { Back, Btn, Card, Empty, Field, Gone, Icon, Info, KV, LoginFirst, Sheet, errorText, useApp, useRows } from "./ui";
import { AI, baht, copyNo, day, dayYear, grams, KIND, KINDS, tx } from "./words";

/** Nothing left: gone for good, or the artist may print or bring more. */
const goneWord = (l: Row) => (l.kind === "print" && (l.edition_size == null || l.sold < l.edition_size) ? "Out of stock" : "Sold");
const left = (l: Row) => (l.edition_total == null ? Infinity : l.edition_total - l.sold);

/** The shop window and the way to paying. What comes after is in my.tsx. */
export function BuyerApp() {
  const { path } = useApp();
  switch (path[0]) {
    case "work": return <Work key={path[1]} id={path[1]} />;
    case "shop": return <ShopPage id={path[1]} />;
    case "cart": return <Cart />;
    case "checkout": return <Checkout />;
    case "rules": return <Rules />;
    case "pay": return <Pay id={path[1]} />;
    case "certificate": return path[1] ? <Certificate code={path[1]} /> : <CheckCode />;
    default: return <Shop />;
  }
}

export const Grid = ({ rows }: { rows: Row[] }) => {
  const { go } = useApp();
  return (
    <div className="grid">
      {rows.map((l) => (
        <div key={l.id} className="cell">
          <button type="button" className="work" onClick={() => go(`${MARKET_LINKS.shop}/work/${l.id}`)}>
            <span className="pic"><img src={l.image} alt="" loading="lazy" />
              {left(l) <= 0 ? <em>{goneWord(l)}</em> : l.away ? <em>On vacation</em> : l.kind === "original" && <em>1 of 1</em>}
            </span>
            <b>{l.title}</b><small>{l.shop}</small>{l.rating?.n > 0 && <small className="rate"><Icon name="star" />{l.rating.stars.toFixed(1)} ({l.rating.n})</small>}<span className="price">{spread(l) && <small>from </small>}{baht(l.price_satang)}</span>
          </button>
          <Like l={l} on="picture" />
        </div>
      ))}
    </div>
  );
};

/** What we promise, as three things to tap. */
export const Trust = ({ file }: { file?: boolean }) => {
  const { explain } = useApp();
  const items: [string, string, Topic][] = [["lock", "Money held safely", "protection"], ["user", "Verified artists", "verified"], file ? ["save", "Download at once", "files"] : ["badge", "Certificate included", "certificate"]];
  return <div className="trust">{items.map(([icon, label, about]) => <button type="button" key={about} onClick={() => explain(about)}><Icon name={icon} />{label}<i aria-hidden="true">i</i></button>)}</div>;
};

type Find = { kind: string; cat: string; shop: string; price: string; sort: string; words: string; sold: boolean };
const ALL: Find = { kind: "", cat: "", shop: "", price: "", sort: "new", words: "", sold: false };
/** Label and range in baht. */
const PRICES: Record<string, [string, number, number]> = { a: ["Under ฿1,000", 0, 1000], b: ["฿1,000 – 3,000", 1000, 3000], c: ["฿3,000 and up", 3000, Infinity] };

const inPrice = (l: Row, price: string) => {
  if (!price) return true;
  const [, from, to] = PRICES[price];
  const cost = l.price_satang / 100;
  return cost >= from && cost < to;
};

const THAI_KIND: Record<string, string> = { original: "ต้นฉบับ ภาพวาด original", print: "พริ้นท์ ภาพพิมพ์ โปสเตอร์ print", digital: "ดิจิทัล ไฟล์ ดาวน์โหลด digital" };
/** Does this work fit what was picked? `but` = leave one choice out, to count what it would give. */
const fits = (l: Row, f: Find, but?: "kind" | "cat" | "shop" | "price") => {
  const c = categoryOf(l.category);
  const text = `${l.title} ${l.shop} ${l.profile} ${l.medium} ${l.story} ${THAI_KIND[l.kind]} ${c ? `${c.label} ${c.th} ${asked(c, l.specs).filter((x) => x.type !== "yes").map((x) => told(x, l.specs)).join(" ")}` : ""}`.toLowerCase();
  return (but === "kind" || !f.kind || l.kind === f.kind) && (but === "kind" || but === "cat" || !f.cat || l.category === f.cat) && (but === "shop" || !f.shop || l.shop_id === f.shop) && (but === "price" || inPrice(l, f.price))
    && (!f.sold || left(l) > 0) && f.words.toLowerCase().split(/\s+/).every((w) => text.includes(w));
};

/** The same choices twice: a column beside the works on computers, a sheet on phones. */
function Filters({ f, set, rows }: { f: Find; set: (f: Find) => void; rows: Row[] }) {
  const shops = [...new Map(rows.map((l) => [l.shop_id, l.shop])).entries()];
  const cats = CATEGORIES.filter((c) => (!f.kind || c.kind === f.kind) && rows.some((l) => l.category === c.key));
  const group = (title: string, key: "kind" | "cat" | "shop" | "price", options: [string, string][], is: (l: Row, k: string) => boolean) => {
    const pool = rows.filter((l) => fits(l, f, key));
    return <fieldset className="pick">
      <legend>{title}</legend>
      {[["", "All"], ...options].map(([k, l]) => (
        <button type="button" key={k} aria-pressed={f[key] === k} onClick={() => set({ ...f, [key]: k, ...(key === "kind" ? { cat: "" } : {}) })}>{l}<small>{k ? pool.filter((r) => is(r, k)).length : pool.length}</small></button>
      ))}
    </fieldset>;
  };
  return (
    <>
      {group("Type", "kind", KINDS, (r, k) => r.kind === k)}
      {cats.length > 1 && group("Category", "cat", cats.map((c) => [c.key, c.label]), (r, k) => r.category === k)}
      {group("Price", "price", Object.entries(PRICES).map(([k, [l]]) => [k, l]), inPrice)}
      {group("Artist", "shop", shops, (r, k) => r.shop_id === k)}
      <label className="check"><input type="checkbox" checked={f.sold} onChange={(e) => set({ ...f, sold: e.target.checked })} />Hide sold works</label>
    </>
  );
}

/** What was picked, for coming back from a work or loading the page again. */
let kept = { ...ALL };
try { Object.assign(kept, JSON.parse(sessionStorage.getItem("mk-find") ?? "{}")); } catch { /* storage is off */ }
/** How many works are shown at first, and how many more each time. Remembered for coming back. */
const STEP = 24;
let seen = STEP;

function Shop() {
  const { go } = useApp();
  const [f, setF] = useState(kept);
  const [n, setN] = useState(seen);
  const show = (n: number) => { seen = n; setN(n); };
  const set = (next: Find) => { kept = next; setF(next); show(STEP); try { sessionStorage.setItem("mk-find", JSON.stringify(next)); } catch { /* storage is off */ } };
  const [open, setOpen] = useState(false);
  const rows = useRows("shopWindow");
  if (!rows) return null;
  const shown = rows
    .filter((l) => fits(l, f))
    .sort((a, b) => (f.sort === "low" ? a.price_satang - b.price_satang : f.sort === "high" ? b.price_satang - a.price_satang : 0));
  const more = [f.cat, f.shop, f.price, f.sold].filter(Boolean).length;
  return (
    <div className="lay shop">
      <aside className="side filter-side" aria-label="Filters"><Filters f={f} set={set} rows={rows} /></aside>
      <div>
        <div className="filters">
          <input type="search" aria-label="Search" placeholder="Search works or artists" value={f.words} onChange={(e) => set({ ...f, words: e.target.value })} />
          <div className="chips">
            <button type="button" className="phone" aria-pressed={!!more} onClick={() => setOpen(true)}><Icon name="filter" />Filters{!!more && ` · ${more}`}</button>
            {[["", "All"], ...KINDS].map(([k, l]) => <button type="button" className="phone" key={k} aria-pressed={f.kind === k} onClick={() => set({ ...f, kind: k, cat: "" })}>{l}</button>)}
            <span className="found">{shown.length} works</span>
            <select aria-label="Sort" value={f.sort} onChange={(e) => set({ ...f, sort: e.target.value })}>
              <option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
            </select>
          </div>
        </div>
        <Trust />
        <section className="card">{shown.length ? <><Grid rows={shown.slice(0, n)} />{shown.length > n && <div className="acts more"><Btn kind="line" onClick={() => show(n + STEP)}>Show more</Btn></div>}</> : <Empty text={tx("ไม่พบงานที่ตรงกับที่ค้นหา", "Nothing matches")} action={<Btn kind="line" onClick={() => set(ALL)}>Show all</Btn>} />}</section>
        <p className="foot-links"><button type="button" className="link" onClick={() => go("rules")}>How it works</button><button type="button" className="link" onClick={() => go("certificate")}>Check a certificate</button><button type="button" className="link" onClick={() => go(MARKET_LINKS.studio)}>Sell your work</button></p>
      </div>
      {open && <Sheet title="Filters" onClose={() => setOpen(false)}><Filters f={f} set={set} rows={rows} /><div className="acts"><Btn kind="line" onClick={() => set({ ...ALL, words: f.words, sort: f.sort })}>Clear</Btn><Btn onClick={() => setOpen(false)}>Show {shown.length} works</Btn></div></Sheet>}
    </div>
  );
}

/** Parcels inside Thailand usually take one to three days. The last day it may leave is a rule; the rest is what to expect. */
export const Arrives = ({ by, say = tx("ราว", "Around") }: { by: string; say?: string }) => {
  const plus = (n: number) => day(new Date(+new Date(by) + n * 864e5));
  return <>{say} {plus(1)} – {plus(3)}<br /><small>{tx("ศิลปินส่งไม่เกิน", "Leaves the artist by")} {day(by)}</small></>;
};

/** On vacation now, or soon: said before anybody buys. */
const Away = ({ l }: { l: Row }) => {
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

function Work({ id }: { id: string }) {
  const { me, act, go, login } = useApp();
  const setCart = useSetCart();
  const [zoom, setZoom] = useState(false);
  const [view, setView] = useState<string | null>(null);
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
  const inCart = useCart().rows?.some((x) => x.id === l?.id);
  if (!rows) return null;
  if (!w || !l) return <Empty text={tx("ไม่พบงานชิ้นนี้ อาจถูกนำออกแล้ว", "This work isn't here any more")} action={<Btn onClick={() => go("")}>Back to shop</Btn>} />;
  const mine = !!waiting?.listings?.includes(l.id);
  const gone = left(l) <= 0;
  const busy = !gone && l.edition_total != null && left(l) - l.reserved <= 0;
  const digital = l.kind === "digital";
  const own = l.shop_id === me;
  const chat = chatWithShop(l.shop_id, l.id);
  return (
    <>
      <Back to="" label="Shop" />
      <div className="two art">
        <div className="hero-side"><button type="button" className="hero" aria-label="Zoom" onClick={() => setZoom(true)}><img src={view ?? l.image} alt={l.title} /></button>
          {l.photos?.length > 0 && <div className="thumbs">{[l.image, ...l.photos].map((src: string, i: number) => <button type="button" key={i} aria-label={`Picture ${i + 1}`} aria-pressed={(view ?? l.image) === src} onClick={() => setView(src)}><img src={src} alt="" /></button>)}</div>}</div>
        {zoom && <Big src={view ?? l.image} label={l.title} onClose={() => setZoom(false)} />}
        <div className="stack">
          <Card>
            <div className="head"><h1 lang={/[ก-๙]/.test(l.title) ? "th" : undefined}>{l.title}</h1>{!l.for_buyer && <span>{own && <Like l={w} />}<Share path={`${MARKET_LINKS.shop}/work/${w.id}`} title={`${l.title} · ${l.shop}`} image={l.image} /></span>}</div>
            <div className="by-line"><button type="button" className="by" onClick={() => go(`shop/${l.shop_id}`)}><Face look="face-s" src={shop?.avatar} name={l.shop} />{l.shop}<Icon name="badge" /></button>{shop && <Follow shop={shop} what="shop" />}</div>
            {(l.profile || !!said?.length) && <p className="facts">{!!said?.length && <span><Icon name="star" />Shop {(said.reduce((n, r) => n + r.stars, 0) / said.length).toFixed(1)} ({said.length})</span>}{l.profile && <Link className="link" to={`/@${l.profile}`}>@{l.profile}</Link>}</p>}
            <p className="big">{!chosen && spread(w) ? `${baht(w.price_satang)} – ${baht(w.price_to)}` : baht(l.price_satang)}</p>
            {l.story && <p className="pre">{l.story}</p>}
            {l.for_buyer && <p className="box">{tx("ราคานี้ทำให้คุณคนเดียว", "This price is only for you")}</p>}
            {kinds.length > 0 && <Options kinds={kinds} variants={variants} pick={pick} image={w.image} onPick={(p) => { setPicked(p); const v = variants.find((x) => x.pick[0] === p[0] && x.image); setView(v?.image ?? null); }} />}
            <Away l={l} />
            {mine ? <Unpaid /> : busy && <p className="box">{tx("มีคนกำลังจ่ายเงินอยู่ ถ้าไม่สำเร็จงานจะกลับมาใน 30 นาที", "Someone is paying for it now. If they don't, it is back within 30 minutes")}</p>}
            <div className="acts stick">
              {own ? <Btn onClick={() => go(`${MARKET_LINKS.studio}/works?edit=${w.id}`)}>Edit this work</Btn> : gone ? <Btn disabled>{goneWord(l)}</Btn> : !own && missing.length > 0 ? <Btn onClick={() => { const row = document.querySelector<HTMLElement>(".options [data-missing] button"); row?.scrollIntoView({ block: "center", behavior: "smooth" }); row?.focus({ preventScroll: true }); }}>Choose {missing.length > 1 ? "options" : missing[0]}</Btn> : inCart ? <Btn onClick={() => go("cart")}>In your cart · View</Btn>
                : <Btn disabled={l.away || busy} onClick={() => act(() => setCart(l, 1), tx("ใส่ตะกร้าแล้ว", "Added to cart"))}>{l.away ? `On vacation until ${day(l.vacation_until)}` : busy ? "Someone is paying" : <>Add to cart<span className="only-phone" aria-hidden="true"> · {baht(l.price_satang)}</span></>}</Btn>}
              {!own && (
                <span className="pair">
                  <button type="button" aria-label="Ask the artist" title="Ask the artist" onClick={() => (me ? go(chat) : login(chat))}><Icon name="chat" /></button>
                  {!l.for_buyer && <Like l={w} on="bar" />}
                </span>
              )}
            </div>
          </Card>
          <Facts l={l} onAsk={own ? undefined : (what) => { const to = `${chat}&ask=${encodeURIComponent(what)}`; if (me) go(to); else login(to); }} />
          <Card title="Details">
            <KV rows={[
              ["Type", categoryOf(l.category) ? `${KIND[l.kind]} · ${categoryOf(l.category)!.label}` : KIND[l.kind]], ...(categoryOf(l.category) ? [] : [["Medium", l.medium], ...(l.size ? [["Size", l.size]] : [])] as [string, string][]),
              ["Edition", l.kind === "original" ? "1 of 1" : `${l.edition_size ? `${tx("ทั้งหมด", "Edition of")} ${l.edition_size}` : "Open edition"}${l.edition_total ? ` · ${tx("พร้อมส่ง", "ready now")} ${Math.max(0, left(l))}` : ""}`, "certificate"], ...(l.kind === "print" && l.edition_size && l.number_look !== "none" && left(l) > 0 ? [["Your number", l.number_order === "random" ? tx("สุ่มจากที่เหลือ", "Picked at random from what is left") : tx("เลขถัดไปที่ยังว่าง", "The next one free")] as [string, string]] : []),
              ["AI", AI[l.ai_use], "ai"],
              ["Shipping", digital ? tx("ดาวน์โหลดทันที", "Download at once") : `${!chosen && variants.some((v) => v.shipping_satang > l.shipping_satang) ? `${tx("เริ่ม", "from")} ` : ""}${baht(l.shipping_satang)} · ${tx("ในไทย", "Thailand only")}`, ...(digital ? [] : ["shipping"])] as [string, string, Topic?],
              ...(!digital && l.shipping_extra_satang != null ? [["Each extra piece", `+${baht(l.shipping_extra_satang)}`] as [string, string]] : []),
              ...(!digital && !gone && !l.away && leaves ? [["Arrives", <Arrives by={leaves} />] as [string, ReactNode]] : []),
              ["Payment", l.card ? tx("PromptPay หรือบัตรเครดิต", "PromptPay or card") : "PromptPay", "pay"],
              ...((l.weight_g || l.parcel) && !missing.length ? [["Packed", [l.weight_g && grams(l.weight_g), l.parcel].filter(Boolean).join(" · ")] as [string, string]] : []),
            ]} />
            {l.post && <Link className="link more" to={`/showcase/${l.post}`}>See the post on SAMECOR</Link>}
          </Card>
          <Trust file={digital} />
          {!!reviews?.length && (
            <Card title="Reviews" >
              <ReviewSum rows={reviews} file={digital} /><ReviewList rows={reviews} mine={own} />
            </Card>
          )}
        </div>
      </div>
      {!!others?.length && <section className="card more-works"><header><h2>More from {l.shop}</h2><button type="button" className="link" onClick={() => go(`shop/${l.shop_id}`)}>See all</button></header><Grid rows={others} /></section>}
    </>
  );
}

function ShopPage({ id }: { id: string }) {
  const { me, go, login } = useApp();
  const found = useRows("shop", [id]), shop = found?.[0];
  const rows = useRows("worksOfShop", [id]);
  const reviews = useRows("reviewsOfShop", [id]);
  if (found && !shop) return <Gone />;
  if (!shop || !rows) return null;
  return (
    <>
      <Back to="" label="Shop" />
      <section className="card shop-top">
        <Face src={shop.avatar} name={shop.name} />
        <div><h1>{shop.name}</h1><p className="pre">{shop.bio}</p>
          <p className="facts">{!!shop.followers && <span>{shop.followers} {shop.followers > 1 ? "followers" : "follower"}</span>}<span><Icon name="badge" />Verified<Info about="verified" /></span>{shop.since && <span>{tx("เปิดร้าน", "Since")} {day(shop.since)}</span>}<span>{rows.length} works</span><span>{shop.done ? tx(`ส่งสำเร็จ ${shop.done} ออเดอร์`, `${shop.done} ${shop.done > 1 ? "orders" : "order"} completed`) : tx("ร้านใหม่", "New shop")}</span>{!!reviews?.length && <span><Icon name="star" />{(reviews.reduce((n, r) => n + r.stars, 0) / reviews.length).toFixed(1)} ({reviews.length})</span>}</p></div>
        <div className="acts">
          {id === me ? <Btn onClick={() => go(MARKET_LINKS.studio)}>Manage store</Btn> : <><Follow shop={shop} what="shop" /><Btn kind="line" onClick={() => (me ? go(chatWithShop(id)) : login(chatWithShop(id)))}>Message</Btn></>}
          <Share path={`${MARKET_LINKS.shop}/shop/${id}`} title={shop.name} image={rows[0]?.image ?? ""} />
        </div>
      </section>
      <div className="stack">
        <Away l={shop} />
        <Artist shop={shop} />
        <section className="card">{rows.length ? <Grid rows={rows} /> : <p className="th">{tx("ยังไม่มีงานขาย", "Nothing on sale yet")}</p>}</section>
        {!!reviews?.length && <Card title="Reviews"><ReviewSum rows={reviews} /><ReviewList rows={reviews} work cols mine={id === me} /></Card>}
      </div>
    </>
  );
}

function Cart() {
  const { m, me, act, go, login } = useApp();
  const setCart = useSetCart();
  const { rows, aside, list, goods, ship } = useCart();
  const { gone } = useCartCount();
  if (!rows) return null;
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
  if (!rows.length) return <><Unpaid />{taken}{later}<Empty text={aside.length ? tx("ยังไม่มีชิ้นที่จ่ายได้ตอนนี้", "Nothing here can be paid right now") : tx("ตะกร้ายังว่าง", "Your cart is empty")} action={<Btn onClick={() => go("")}>Browse works</Btn>} /></>;
  return (
    <div className="two wide">
      <div className="stack">
        <Unpaid />
        {taken}
        {list.map((g) => (
          <Card key={g.items[0].id} title={g.shop} info={g.digital ? undefined : "shipping"} side={<small>{g.digital ? "Files" : `Shipping ${baht(g.ship)}`}</small>}>
            {g.items.map((l) => (
              <div className="line" key={l.id}>
                <img src={l.image} alt="" />
                <div><Link to={`${MARKET_LINKS.shop}/work/${l.id}`}><b>{l.title}</b></Link><small>{l.size && l.size !== "-" ? l.size : KIND[l.kind]}{!g.digital && ` · ${tx("ค่าส่ง", "shipping")} ${baht(l.ship)}`}</small>{l.vacation_from && <small>{tx("ร้านจะพักร้อน", "Shop on vacation")} {day(l.vacation_from)} – {day(l.vacation_until)}</small>}
                  <span className="qty">
                    {l.kind === "print" && !l.for_buyer && <>
                      <button type="button" aria-label={`Less ${l.title}`} disabled={l.qty < 2} onClick={() => act(() => setCart(l, l.qty - 1))}>−</button>
                      <span>{l.qty}</span>
                      <button type="button" aria-label={`More ${l.title}`} disabled={l.qty >= Math.min(20, left(l) - l.reserved)} onClick={() => act(() => setCart(l, l.qty + 1))}>+</button>
                    </>}
                    <button type="button" className="link" onClick={() => act(() => setCart(l, 0), tx("เอาออกแล้ว", "Removed"))}>Remove</button>
                  </span>
                  {l.mine && <small className="warn">{tx("คุณมีไฟล์นี้แล้ว โหลดซ้ำได้ฟรีในออเดอร์เดิม", "You own this file already. Download it again from your order")}</small>}
                </div>
                <span>{baht(l.price_satang * l.qty)}</span>
              </div>
            ))}
          </Card>
        ))}
        {later}
      </div>
      <Card title="Total" info="protection">
        <KV rows={[["Works", baht(goods)], ["Shipping", ship ? baht(ship) : "–", "shipping"]]} />
        <p className="big">{baht(goods + ship)}</p>
        <div className="acts stick"><Btn onClick={() => (me ? go("checkout") : login(`${MARKET_LINKS.shop}/checkout`))}>{me ? "Checkout" : "Log in to pay"}</Btn></div>
        <p className="note-i">{tx("PromptPay ไม่มีค่าธรรมเนียม", "PromptPay has no fee")}<Info about="pay" /></p>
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
export const payChoice = {
  read(): { card: boolean; code: string } { try { return { card: false, code: "", ...JSON.parse(sessionStorage.getItem(PAY_CHOICE) ?? "{}") }; } catch { return { card: false, code: "" }; } },
  set: (v: { card: boolean; code: string }) => sessionStorage.setItem(PAY_CHOICE, JSON.stringify(v)),
  clear: () => sessionStorage.removeItem(PAY_CHOICE),
};

function CheckoutForm({ last, saved }: { last?: Row; saved: Row[] }) {
  const { m, me, act, go } = useApp();
  const { rows, list, goods, ship } = useCart();
  // Kept for this tab, so coming back from a payment page finds the same choices.
  const kept = payChoice.read();
  const [wantsCard, setCard] = useState(kept.card);
  const [typed, setTyped] = useState(kept.code);
  const [code, setCode] = useState(kept.code);
  const noCard = list.filter((g) => g.items.some((l) => !l.card)).map((g) => g.shop);
  const card = wantsCard && !noCard.length;
  useEffect(() => payChoice.set({ card: wantsCard, code }), [wantsCard, code]);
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
          </Card>
        ) : <Card title="Digital only"><p>{tx("ดาวน์โหลดได้ทันทีหลังจ่าย", "Download as soon as you have paid")}</p></Card>}
        <Card title="Payment" info="pay">
          <div className="roles two-up">
            <button type="button" aria-pressed={!card} onClick={() => setCard(false)}><b>PromptPay</b><small>{tx("ไม่มีค่าธรรมเนียม", "No fee")}</small></button>
            <button type="button" aria-pressed={card} disabled={!!noCard.length} onClick={() => setCard(true)}><b>Card</b><small>{noCard.length ? tx(`${noCard[0]} ไม่รับบัตร`, `${noCard[0]} takes no cards`) : cardQuote ? `+${baht(cardQuote.fee - cardQuote.help)}` : tx("มีค่าธรรมเนียม", "With a fee")}</small></button>
          </div>
          {wantsCard && !!noCard.length && <p className="box">{tx(`${noCard[0]} ไม่รับบัตร เปลี่ยนเป็น PromptPay ให้แล้ว`, `${noCard[0]} takes no cards, so this is PromptPay now`)}</p>}
          {moved.map((l) => <p className="box warn" role="status" key={l.id}>{tx(`${l.title} เปลี่ยนราคาจาก ${baht(first[l.id])} เป็น ${baht(l.price_satang)}`, `${l.title} went from ${baht(first[l.id])} to ${baht(l.price_satang)}`)}</p>)}
          {ship > 0 && (code && !bill?.wrong
            ? <p className="code-on"><span><Icon name="check" />{code}</span><button type="button" className="link" onClick={() => { setCode(""); setTyped(""); }}>Remove</button></p>
            : <form className="code" onSubmit={(e) => { e.preventDefault(); setCode(typed.trim().toUpperCase()); }}>
                <Field label="Shipping code" bad={!!code && bill?.wrong && (bill.need ? tx(`ใช้ได้เมื่องานครบ ${baht(bill.need)} เพิ่มอีก ${baht(bill.need - goods)}`, `Works from ${baht(bill.need)}. Add ${baht(bill.need - goods)} more`) : errorText(new Error(bill.wrong)))}><input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="characters" /></Field>
                <Btn kind="line" type="submit" disabled={!typed.trim()}>Use</Btn>
              </form>)}
          <Bill total={total} groups={[
            ...list.map((g) => ({ title: `${g.shop}${g.digital ? " · files" : ""}`, sum: g.goods, open: true, lines: g.items.map((l) => [`${l.title}${l.qty > 1 ? ` × ${l.qty}` : ""}`, l.price_satang * l.qty] as [string, number]) })),
            ...shippingGroup(rows.map((l) => ({ ...l, ship: list.flatMap((g) => g.items).find((x) => x.id === l.id)?.ship })), ship, bill?.off, code),
            ...(bill ? feeGroup(bill.fee, bill.help, card) : []),
          ]} />
          <div className="acts stick">
            <Btn onClick={async () => {
              setTried(true);
              let id = "";
              if (await act(async () => { if (missing) throw new Error("missing_fields"); if (parcel && to.keep) await m.call(me, "address_save", null, "buyer", ...addressArgs(f), false); id = await m.call(me, "checkout_pay", request, ...(parcel ? addressArgs(f) : ["", "", ""]), total, card ? "card" : "qr", bill?.wrong ? "" : code); })) go(`pay/${id}`);
            }} disabled={!quote || quote !== bill}>Pay {baht(total)}</Btn>
          </div>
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
