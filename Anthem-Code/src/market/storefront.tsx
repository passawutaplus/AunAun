import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Away, Grid } from "./buyer";
import { chatWithShop } from "./chat";
import { Codes, percentOff, useDeals } from "./deals";
import { Face } from "./face";
import { ALL, find, left, SORTS } from "./find";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { shrink } from "./photos";
import { ReviewList, ReviewSum } from "./reviews";
import { Follow, Share } from "./social";
import { categoryOf } from "./specs";
import { Ask, Back, BackBtn, Btn, Card, Field, Gone, Icon, KV, Sheet, useApp, useRows } from "./ui";
import { day, tx } from "./words";

/** The rows that fill themselves. A shop can switch each one off. */
export const ROWS = [["deals", "Hot deals"], ["new", "New"], ["best", "Best sellers"]] as const;
const MONTH = 30 * 864e5;
/** What is in each row of a shop, in the order a visitor sees them. Empty ones are left out. */
export function rowsOf(works: Row[], cats: Row[], best: Row[], deals: Map<string, Row>, hide: string[], now: Date) {
  const on = works.filter((l) => left(l) > 0);
  const by = (ids: string[]) => ids.flatMap((id) => works.find((l) => l.id === id) ?? []);
  const auto: Record<string, Row[]> = {
    deals: on.filter((l) => deals.has(l.id)),
    new: on.filter((l) => !l.created_at || +now - +new Date(l.created_at) < MONTH).slice(0, 8),
    best: by(best.map((b) => b.id)),
  };
  // What the artist pinned comes first. With one or two works, rows would only say the same thing again.
  const pins = on.filter((l) => l.pinned_at).sort((a, b) => +new Date(a.pinned_at) - +new Date(b.pinned_at));
  return [
    { key: "pins", title: "Picks", works: pins, auto: true },
    ...ROWS.filter(([k]) => !hide.includes(k)).map(([key, title]) => ({ key: key as string, title: title as string, works: auto[key], auto: true })),
    ...cats.map((c) => ({ key: c.id as string, title: c.title as string, works: by(c.works), auto: false })),
  ].filter((r) => r.works.length && (!r.auto || works.length > 2));
}
function useShopRows(id: string) {
  const { now } = useApp();
  const works = useRows("worksOfShop", [id]), cats = useRows("shopCats", [id]), best = useRows("shopBest", [id]), look = useRows("shopLook", [id]), deals = useDeals();
  if (!works || !cats || !best || !look || !deals) return null;
  return { works, look: look[0], rows: rowsOf(works, cats, best, deals, look[0]?.hide ?? [], now) };
}

/** Sort and search of a shop, for coming back from a work. */
const kept = new Map<string, { sort: string; words: string }>();

/** A shop's own page. ?in= says which part of it is open, so a link can lead to one category. */
export function ShopPage({ id }: { id: string }) {
  const { me, go, login } = useApp();
  const { search, pathname } = useLocation(), navigate = useNavigate();
  const found = useRows("shop", [id]), shop = found?.[0];
  const all = useShopRows(id);
  const reviews = useRows("reviewsOfShop", [id]);
  const [about, setAbout] = useState(false);
  const tabs = useRef<HTMLDivElement>(null), main = useRef<HTMLDivElement>(null), went = useRef(false);
  const asked = new URLSearchParams(search).get("in") ?? "", at = `${id} ${asked}`;
  const [look2, setLook2] = useState(kept.get(at) ?? { sort: "new", words: "" }), { sort, words } = look2;
  const pick = (next: Partial<typeof look2>) => { const v = { ...look2, ...next }; kept.set(at, v); setLook2(v); };
  useEffect(() => setLook2(kept.get(at) ?? { sort: "new", words: "" }), [at]);
  useEffect(() => { if (shop) document.title = `${shop.name} | samecor.`; }, [shop?.name, at]);
  useEffect(() => { const el = tabs.current?.querySelector<HTMLElement>('[aria-current="page"]'); if (!el) return; tabs.current!.scrollTo({ left: el.offsetLeft - 24 }); if (document.activeElement === document.body && went.current) el.focus({ preventScroll: true }); }, [asked, !all]);
  if (found && !shop) return <Gone />;
  if (!shop || !all) return null;
  const { works, rows, look } = all;
  const row = rows.find((r) => r.key === asked), here = row ? row.key : asked === "all" || (asked === "reviews" && reviews?.length) ? asked : "";
  // Further down already: the chosen part starts at its first work, not in the middle.
  const toList = () => { const el = main.current; if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView(); };
  // Into a part of the shop is a step, so Back leads to the shop again; from part to part is not.
  const open = (key: string) => { went.current = true; if (key !== here || asked !== here) navigate(`${pathname}${key ? `?in=${key}` : ""}`, { replace: !!here || asked !== here, preventScrollReset: true }); toList(); };
  // A few works need no rows of a few works each.
  const small = works.length < 7, stars = reviews?.length ? reviews.reduce((n, r) => n + r.stars, 0) / reviews.length : 0;
  const list: [string, string][] = [["", small ? "All works" : "Shop"], ...(small ? [] : [["all", "All works"] as [string, string]]), ...rows.map((r) => [r.key, r.title] as [string, string]), ...(reviews?.length ? [["reviews", "Reviews"] as [string, string]] : [])];
  const first = rows.find((r) => r.key === "deals")?.works ?? [], chosen = row?.works ?? (here ? works : [...first, ...works.filter((l) => !first.includes(l))]), shown = sort === "new" && !words.trim() ? chosen : byTitle(find(chosen, { ...ALL, sort, words }).shown, sort === "new" ? words : "");
  const grid = (
    <section>
      {chosen.length > 3 && <div className="sf-tools">
        {chosen.length > 8 && <label className="sf-find"><Icon name="search" /><input type="search" aria-label="Search this shop" placeholder="Search" value={words} onChange={(e) => pick({ words: e.target.value })} /></label>}
        <small>{shown.length} works</small>
        <select aria-label="Sort" value={sort} onChange={(e) => pick({ sort: e.target.value })}>{SORTS.map(([k, l]) => <option key={k} value={k}>{k === "new" && here !== "all" ? "Shop's order" : l}</option>)}</select>
      </div>}
      {shown.length ? <Grid rows={shown} bare /> : <p className="th sf-none">{works.length ? tx("ไม่พบงานที่ตรง", "Nothing matches") : tx("ยังไม่มีงานขาย", "Nothing on sale yet")}</p>}
    </section>
  );
  const link = `${MARKET_LINKS.shop}/shop/${id}${row ? `?in=${row.key}` : ""}`;
  const closed = shop.status !== "approved";
  if (closed) return (
    <div className="sf">
      <Back to="" label="Marketplace" />
      <header className="sf-top" data-bare=""><div className="sf-id"><Face src={shop.avatar} name={shop.name} /><div className="sf-who"><h1>{shop.name}</h1><p className="sf-facts">{tx("ร้านนี้พักขายชั่วคราว", "This shop is paused for now")}</p></div></div></header>
    </div>
  );
  return (
    <div className="sf">
      <Back to="" label="Marketplace" />
      <header className="sf-top" data-bare={look?.cover || works.length ? undefined : ""}>
        {look?.cover ? <Cover look={look} works={works} /> : !!works.length && <Collage works={works} />}
        <div className="sf-id">
          <Face src={shop.avatar} name={shop.name} />
          <div className="sf-who">
            <h1>{shop.name}<span title="Verified"><Icon name="badge" /></span></h1>
            <p className="sf-facts">
              {stars > 0 && <button type="button" onClick={() => open("reviews")}><Icon name="star" />{stars.toFixed(1)} ({reviews!.length})</button>}
              <span>{works.length} {works.length === 1 ? "work" : "works"}</span>{!!shop.followers && <span>{shop.followers} {shop.followers > 1 ? "followers" : "follower"}</span>}
              <button type="button" onClick={() => setAbout(true)}>About<Icon name="right" /></button>
            </p>
          </div>
          <div className="sf-acts">
            {id === me ? <Btn onClick={() => go(`${MARKET_LINKS.studio}/page`)}>Edit page</Btn> : <><Follow shop={shop} /><Btn kind="line" label={`Message ${shop.name}`} onClick={() => (me ? go(chatWithShop(id)) : login(chatWithShop(id)))}><span className="with-icon"><Icon name="chat" />Message</span></Btn></>}
            <Share path={link} title={row ? `${row.title} · ${shop.name}` : shop.name} image={row?.works[0].image ?? works[0]?.image ?? ""} />
          </div>
        </div>
        {shop.bio && <p className="sf-bio">{shop.bio}</p>}
      </header>
      <Away l={shop} />
      {!!asked && !here && <p className="box" role="status">{asked === "deals" ? tx("ดีลจบแล้ว", "The deals have ended") : tx("หมวดนี้ไม่มีแล้ว", "This category is gone")}</p>}
      {/* Computers: the parts of the shop and its coupons stand on the left. Phones and tablets: a line of coupons and a strip. */}
      <div className="sf-body">
      <aside className="sf-side">
        {id !== me && <Codes shop={id} side />}
        {list.length > 2 && <nav className="sf-tabs" aria-label={shop.name} ref={tabs}>{list.map(([k, name], i) => <button type="button" key={k} data-own={(i && rows.find((r) => r.key === k)?.auto === false && rows.find((r) => r.key === list[i - 1][0])?.auto !== false) || undefined} aria-current={here === k ? "page" : undefined} onClick={() => { kept.delete(`${id} ${k}`); open(k); }}><span>{name}</span>{(!!k || small) && <small aria-hidden="true">{!k || k === "all" ? works.length : k === "reviews" ? reviews!.length : rows.find((r) => r.key === k)!.works.length}</small>}</button>)}</nav>}
      </aside>
      <div className="sf-main" ref={main}>
      {here === "reviews" ? <Card title="Reviews"><ReviewSum rows={reviews!} /><ReviewList rows={reviews!} work cols mine={id === me} /></Card>
        : here || small ? grid
        : <>
          <div className="sf-rows">{rows.map((r) => (
            <section className="sf-row" key={r.key} data-few={r.works.length < 3 || undefined}>
              <header><h2>{r.title}</h2><button type="button" className="link" aria-label={`See all in ${r.title}`} hidden={r.works.length < 3} onClick={() => open(r.key)}>See all</button></header>
              <Grid rows={r.works.slice(0, 8)} bare />
            </section>
          ))}</div>
          <div className="sf-more"><Btn kind="line" onClick={() => open("all")}>All {works.length} works</Btn></div>
        </>}
      </div>
      </div>
      {about && (
        <Sheet title={shop.name} onClose={() => setAbout(false)}>
          {shop.bio && <p className="pre">{shop.bio}</p>}
          <KV rows={[["Identity", "Verified", "verified"], ...(shop.since ? [["Since", day(shop.since)] as [string, string]] : []), ["Orders completed", String(shop.done ?? 0)], ["Payment", shop.card ? tx("PromptPay หรือบัตร", "PromptPay or card") : "PromptPay"],
            ...(shop.profile ? [["SAMECOR", <Link key="p" className="link" to={`/@${shop.profile}`}>@{shop.profile}</Link>] as [string, ReactNode]] : [])]} />
        </Sheet>
      )}
    </div>
  );
}

/** Whose title has the words comes before whose description does. */
const byTitle = (rows: Row[], words: string) => { const w = words.trim().toLowerCase(); return w ? [...rows].sort((a, b) => +b.title.toLowerCase().includes(w) - +a.title.toLowerCase().includes(w)) : rows; };

/** The artist's own cover. A picture that can't be shown gives its place to the works. */
function Cover({ look, works }: { look: Row; works: Row[] }) {
  const [bad, setBad] = useState(false);
  return bad ? <Collage works={works} /> : <div className="sf-cover"><img src={look.cover} alt="" style={{ objectPosition: `50% ${look.cover_y ?? 50}%` }} onError={() => setBad(true)} /></div>;
}
/** No cover yet: the newest works side by side. */
const Collage = ({ works }: { works: Row[] }) => (
  <div className="sf-cover" data-n={Math.min(4, works.length)} aria-hidden="true">{works.slice(0, 4).map((l) => <img key={l.id} src={l.image} alt="" />)}</div>
);

// ---------------------------------------------------------------- My Store › Shop page

export function StorePage({ shop }: { shop: Row }) {
  const { m, me, act, go } = useApp();
  const all = useShopRows(me!), cats = useRows("shopCats", [me]), works = useRows("myWorks", [me]);
  const [edit, setEdit] = useState<Row | null>(null), [y, setY] = useState<number | null>(null);
  if (!all || !cats || !works) return null;
  const hide: string[] = all.look?.hide ?? [], n = (k: string) => all.rows.find((r) => r.key === k)?.works.length ?? 0;
  const say: Record<string, string> = { deals: tx("งานที่ลดราคาอยู่ ตั้งได้ใน Discounts", "Works on a deal. Set them under Discounts"), new: tx("ลงภายใน 30 วัน", "Added in the last 30 days"), best: tx("ขายได้มากสุด", "Sold the most") };
  const move = (i: number, by: number) => { const ids = cats.map((c) => c.id); [ids[i], ids[i + by]] = [ids[i + by], ids[i]]; const from = document.activeElement as HTMLElement | null; return act(() => m.call(me, "shop_cats_order", ids)).then(() => from?.focus({ preventScroll: true })); };
  // A start, from what is on sale: one tap makes it, nothing is made by itself.
  const ideas = [...new Set(works.map((w) => w.category as string))].flatMap((k) => { const c = categoryOf(k); return c ? [{ title: tx(c.th, c.label).slice(0, 40), works: works.filter((w) => w.category === k).map((w) => w.id as string) }] : []; })
    .filter((x) => !cats.some((c) => c.title.toLowerCase() === x.title.toLowerCase() || x.works.every((id) => c.works.includes(id)))).slice(0, 5);
  return (
    <div className="stack">
      <Card title="Cover" side={<span className="sf-view"><Btn kind="line" onClick={() => go(`${MARKET_LINKS.shop}/shop/${me}`)}>View shop</Btn></span>}>
        <div className="sf-edit">{all.look?.cover ? <div className="sf-cover"><img src={all.look.cover} alt="Your cover" style={{ objectPosition: `50% ${y ?? all.look.cover_y ?? 50}%` }} /></div> : <Collage works={all.works} />}</div>
        {all.look?.cover && <label className="sf-pos"><span className="lab">Position</span><input type="range" min={0} max={100} step={5} value={y ?? all.look.cover_y ?? 50} onChange={(e) => setY(Number(e.target.value))} onPointerUp={(e) => void act(() => m.call(me, "shop_cover_at", Number(e.currentTarget.value)))} onKeyUp={(e) => void act(() => m.call(me, "shop_cover_at", Number(e.currentTarget.value)))} /></label>}
        <div className="acts">
          <label className="btn ghost file-btn">{all.look?.cover ? "Change" : "Add a cover"}<input type="file" accept="image/*" aria-label="Cover picture" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; setY(null); if (file) void act(async () => m.call(me, "shop_cover", await wide(file)), tx("บันทึกแล้ว", "Saved")); }} /></label>
          {all.look?.cover && <Btn kind="line" onClick={() => act(() => m.call(me, "shop_cover", ""), tx("เอาออกแล้ว", "Removed"))}>Remove</Btn>}
        </div>
        <p className="th">{tx("แนวนอน กว้าง 1,600 พิกเซลขึ้นไป ไม่ใส่ก็ได้ เราเรียงงานของคุณให้", "Wide, 1,600 pixels or more. Without one, your works stand side by side")}</p>
      </Card>
      <Card title="Categories" info="shopCats" side={cats.length >= 12 ? <small>{tx("ครบ 12 หมวดแล้ว", "12 at most")}</small> : <Btn onClick={() => setEdit({})}>Add</Btn>}>
        {ROWS.map(([k, title]) => (
          <div className="sf-cat" key={k}><span className="sf-auto"><Icon name={k === "deals" ? "tag" : k === "new" ? "clock" : "star"} /></span><div><b>{title}</b><small>{hide.includes(k) ? say[k] : n(k) ? `${n(k)} ${tx("งาน", n(k) > 1 ? "works" : "work")}` : say[k]}</small></div>
            <button type="button" role="switch" className="switch" aria-label={`Show ${title}`} aria-checked={!hide.includes(k)} onClick={() => act(() => m.call(me, "shop_row", k, hide.includes(k)))}><i /></button></div>
        ))}
        {cats.map((c, i) => {
          const own = (c.works as string[]).flatMap((id) => works.find((w) => w.id === id) ?? []);
          return (
            <div className="sf-cat" key={c.id}>
              <span className="set-pics">{own.slice(0, 1).map((l) => <img key={l.id} src={l.image} alt="" />)}</span>
              <div><button type="button" onClick={() => setEdit(c)}><b>{c.title}</b></button><small>{own.length ? `${own.length} ${tx("งาน", own.length > 1 ? "works" : "work")}` : tx("ว่าง ยังไม่ขึ้นหน้าร้าน", "Empty, so buyers don't see it")}</small></div>
              <span className="sf-move">
                <button type="button" className="round" aria-label={`Move ${c.title} up`} aria-disabled={!i} onClick={() => i && move(i, -1)}><Icon name="down" /></button>
                <button type="button" className="round" aria-label={`Move ${c.title} down`} aria-disabled={i === cats.length - 1} onClick={() => i < cats.length - 1 && move(i, 1)}><Icon name="down" /></button>
                <button type="button" className="link" onClick={() => setEdit(c)}>Edit</button>
              </span>
            </div>
          );
        })}
        {ideas.length > 0 && cats.length < 12 && <div className="sf-ideas"><span className="lab">Quick add</span><div className="chips">{ideas.map((x) => <button type="button" key={x.title} onClick={() => act(() => m.call(me, "shop_cat_save", null, x.title, x.works), tx("เพิ่มแล้ว", "Added"))}>+ {x.title} · {x.works.length}</button>)}</div></div>}
      </Card>
      {edit && <CatForm c={edit} works={works} onClose={() => setEdit(null)} />}
    </div>
  );
}

/** A cover: wide, and small enough for the preview's database. */
async function wide(file: File) {
  for (const [most, good] of [[1600, 0.8], [1400, 0.7], [1100, 0.6]]) { const src = await shrink(file, most, good); if (src.length < 580000) return src; }
  throw new Error("photo_wrong");
}

function CatForm({ c, works, onClose }: { c: Row; works: Row[]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [title, setTitle] = useState<string>(c.title ?? ""), [on, setOn] = useState<string[]>(() => (c.works ?? []).filter((id: string) => works.some((w) => w.id === id))), [was] = useState(() => on.join());
  const [words, setWords] = useState(""), [tried, setTried] = useState(false);
  const shown = find(works, { ...ALL, sold: true, words }).shown;
  return (
    <Sheet title={c.id ? "Edit category" : "New category"} look="wide" onClose={onClose} dirty={title !== (c.title ?? "") || on.join() !== was}>
      <Field label="Name" hint={title.length > 28 ? `${title.length} / 40` : undefined} bad={tried && !title.trim() && tx("ตั้งชื่อหมวดก่อน", "Give it a name")}><input value={title} maxLength={40} placeholder={tx("เช่น สติกเกอร์", "Stickers")} onChange={(e) => setTitle(e.target.value)} data-first={c.id ? undefined : ""} /></Field>
      {works.length > 8 && <input type="search" className="set-find" aria-label="Search your works" placeholder="Search" value={words} onChange={(e) => setWords(e.target.value)} />}
      {works.length ? <PickWorks works={shown} on={on} onChange={setOn} /> : <p className="th">{tx("ลงงานชิ้นแรกก่อน แล้วค่อยใส่ในหมวด", "Add your first work, then put it in here")}</p>}
      <div className="acts end">{c.id && <Ask link label="Delete" title={`Delete ${c.title}?`} sub={tx("งานข้างในยังขายตามปกติ", "The works in it stay on sale")} ok="Delete" run={async () => { await m.call(me, "shop_cat_remove", c.id); setTimeout(onClose, 50); }} done={tx("ลบแล้ว", "Deleted")} />}<BackBtn />
        <Btn onClick={async () => { setTried(true); if (title.trim() && (await act(() => m.call(me, "shop_cat_save", c.id ?? null, title, on, ...(c.id ? [c.works] : [])), tx("บันทึกแล้ว", "Saved")))) onClose(); }}>{on.length ? `Save · ${on.length}` : "Save"}</Btn></div>
    </Sheet>
  );
}

/** Works as pictures to tap. `most` = how many at once. */
export function PickWorks({ works, on, onChange, most = 500 }: { works: Row[]; on: string[]; onChange: (ids: string[]) => void; most?: number }) {
  const deals = useDeals();
  if (!works.length) return <p className="th">{tx("ไม่พบงาน", "Nothing found")}</p>;
  return (
    <div className="set-pick" role="group" aria-label="Works">{works.map((l) => {
      const at = on.indexOf(l.id), d = deals?.get(l.id);
      return <button type="button" key={l.id} aria-pressed={at >= 0} disabled={at < 0 && on.length >= most} onClick={() => onChange(at >= 0 ? on.filter((x) => x !== l.id) : [...on, l.id])}><span><img src={l.image} alt="" loading="lazy" />{at >= 0 && <i><Icon name="check" /></i>}{d && <em>{percentOff(d)}</em>}</span><small>{l.title}</small></button>;
    })}</div>
  );
}

/** In the form of a work: which of the shop's categories it is in. */
export function CatChips({ cats, on, onChange }: { cats: Row[]; on: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="chips wrap" role="group" aria-label="Shop categories">{cats.map((c) => <button type="button" key={c.id} aria-pressed={on.includes(c.id)} onClick={() => onChange(on.includes(c.id) ? on.filter((x) => x !== c.id) : [...on, c.id])}>{c.title}</button>)}
      {!cats.length && <p className="th">{tx("สร้างหมวดได้ที่ My Store › Shop page", "Make them under My Store › Shop page")}</p>}</div>
  );
}
export const DropWork = ({ l, done }: { l: Row; done?: () => void }) => {
  const { m, me } = useApp();
  return <Ask link label="Delete" title={`Delete ${l.title}?`} sub={tx("ลบแล้วเอาคืนไม่ได้ ถ้าแค่พักขาย กด Hide", "It can't be brought back. To pause it, press Hide")} ok="Delete" run={async () => { await m.call(me, "listing_drop", l.id); done?.(); }} done={tx("ลบแล้ว", "Deleted")} />;
};
