import { useDeals } from "./deals";
import { CatChips } from "./storefront";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getWork } from "@/server/queries/work";
import { COLOURS, coloursOf, ROOMS } from "./colours";
import { cutOut, hanging, off, sheetPieces, stickersIn, useless, type Piece } from "./cutout";
import { countOf, InPlace, PLACES, placeOf, ratioOf, SHAPED, type Place } from "./place";
import { SpecForm } from "./details";
import { feeOn, useFee } from "./fee";
import type { Topic } from "./guide";
import type { Row } from "./market";
import { cellErrors, MOST_SHIP, combos, freshCell, heads, headErrors, type Cell, type Combo, type Head, NO_HEAD, sheetOf, sizeHead, startHeads, withBlank } from "./options";
import { PhotoInput, SAMPLE, shrink } from "./photos";
import { asked, catName, CATEGORIES, categoryOf, clean, filled, fitsKind, mediumText, SHEETS, sizeText, wrong, type Specs } from "./specs";
import { BackBtn, Btn, errorText, Field, Icon, Info, Sheet, useApp, useRows } from "./ui";
import { AI, baht, FILE_LINK, FILE_TYPES, FILES, grams, KINDS, num, toSatang, tx } from "./words";

const postId = (link: string) => link.toLowerCase().match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/)?.[0] ?? "";
const postLink = (id: string) => `samecor.com/showcase/${id}`;
const ART = ["tide", "suns", "hills", "grain", "grid", "vessel", "garden", "loop"].map((a) => `/images/market/${a}.webp`);
const money = (satang: number | null | undefined) => (satang == null ? "" : String(satang / 100));
const count = (n: number | null | undefined) => (n == null ? "" : String(n));

const NEEDS = { title: "Title", category: "Category", specs: "Details", file: "File", image: "Picture", options: "Options", table: "Price and stock of every option", parcels: "Shipping of every option", of: "Edition size", stock: "Ready now", weight: "Packed weight", price: "Price", ship: "Shipping", more: "Each extra piece", ask: "Text on the work" };
type Need = keyof typeof NEEDS;
type Part = { key: string; label: string; needs: Need[]; say: string; info?: Topic; body: ReactNode };

/** An unfinished work, kept in this browser until it goes on sale. */
const draftKey = (me: string | null) => `mk-draft-${me}`;
export const draftOf = (me: string | null) => { try { return JSON.parse(localStorage.getItem(draftKey(me)) ?? "null"); } catch { return null; } };
export const dropDraft = (me: string | null) => { try { localStorage.removeItem(draftKey(me)); } catch { /* storage is off */ } };

/**
 * A work, new or old. Computers and tablets: one long page, section after section, with the list of sections beside it.
 * Phones: the picture and title, then a row for every section; a tap opens it as a page of its own.
 */
export function ListingForm({ l, others, post, profile, onClose }: { l: Row | null; others: Row[]; post: string | null; profile: string; onClose: () => void }) {
  const fee = useFee();
  const { m, me, act } = useApp();
  const start = {
    category: (l?.category ?? "") as string, specs: (l?.specs ?? {}) as Specs, photos: null as string[] | null,
    kind: l?.kind ?? "print", title: l?.title ?? "", story: l?.story ?? "", medium: l?.medium ?? "", size: l?.size ?? "", image: l?.image ?? "",
    ai: l?.ai_use ?? "none", price: money(l?.price_satang), ship: money(l?.shipping_satang), more: money(l?.shipping_extra_satang), weight: count(l?.weight_g), parcel: l?.parcel ?? "", of: count(l?.edition_size), stock: count(l?.edition_total), file: "", link: "", post: l?.post ? postLink(l.post) : "",
    colours: null as string[] | null, views: null as string[] | null, placeOff: null as boolean | null, rooms: null as string[] | null, asks: null as { on: boolean; ask: string; max: string; must: boolean } | null,
    cats: null as string[] | null,
    ...startHeads(l),
  };
  const [first] = useState<typeof start>(() => (l || post ? start : { ...start, ...draftOf(me) }));
  const [f, setF] = useState(first);
  const [tried, setTried] = useState(false);
  const [postBad, setPostBad] = useState("");
  /** The section open as a page of its own. Only phones have the rows that open one. */
  const [open, setOpen] = useState("");
  const extra = useRows(l && l.photo_count ? "workPhotos" : null, [l?.id])?.[0]?.photos as string[] | undefined;
  // Colours are read from the picture until the artist picks their own.
  const was = useRows(l ? "extraOf" : null, [l?.id])?.[0];
  const [auto, setAuto] = useState<string[]>([]);
  useEffect(() => { let live = true; void coloursOf(f.image).then((c) => live && setAuto(c)); return () => void (live = false); }, [f.image]);
  const same = f.image === l?.image;
  const colours = f.colours ?? (same && was?.colours?.length ? (was.colours as string[]) : auto), rooms = f.rooms ?? (was?.rooms as string[] | undefined) ?? [];
  const asks = f.asks ?? { on: !!was?.ask, ask: was?.ask ?? "", max: String(was?.ask_max ?? 30), must: !!was?.ask_must };
  const setAsks = (more: Partial<typeof asks>) => setF((v) => ({ ...v, asks: { ...asks, ...more } }));
  const shopCats = useRows("shopCats", [me]) ?? [], inCats = f.cats ?? shopCats.filter((c) => l && c.works.includes(l.id)).map((c) => c.id as string);
  const deal = useDeals()?.get(l?.id);
  const photos = f.photos ?? extra ?? [];
  // "See it in place": the cover by itself, or pictures made for it.
  const madeViews = useRows(l ? "viewsOf" : null, [l?.id])?.[0]?.views as string[] | undefined;
  const views = f.views ?? madeViews ?? [], placeOff = f.placeOff ?? !!was?.place_off;
  const [tryIt, setTryIt] = useState(false), [cutting, setCutting] = useState(false);
  const cat = categoryOf(f.category);
  /** Title and picture come from the post, so a work already on SAMECOR is not typed twice. */
  const fromPost = async (link: string) => {
    setPostBad("");
    if (!link.trim()) return;
    const id = postId(link);
    if (!id) return setPostBad(tx("วางลิงก์แบบ samecor.com/showcase/…", "Paste a link like samecor.com/showcase/…"));
    const refused = await m.checkPost(me, id).then(() => "", errorText);
    if (refused) return setPostBad(refused);
    const w = await getWork(id).catch(() => null);
    if (w) setF((v) => ({ ...v, post: postLink(id), title: v.title || (w.title ?? "").slice(0, 120), story: v.story || (w.description ?? "").slice(0, 600), image: w.cover_url || v.image }));
  };
  useEffect(() => { if (!l && post) { setF((v) => ({ ...v, post: postLink(post) })); void fromPost(post); } }, []);
  type Text = "kind" | "category" | "title" | "story" | "image" | "ai" | "price" | "ship" | "more" | "weight" | "parcel" | "of" | "stock" | "link" | "post";
  const on = (k: Text) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const price = toSatang(f.price);
  const digital = f.kind === "digital", print = f.kind === "print";
  const locked = !!l && l.sold + l.reserved > 0;
  // Somebody owns one, or is paying for it: it stays the work they saw.
  const fixed = locked && !digital;
  const held = !!l && !l.sold && locked;

  const has = print && f.on;
  const rows = has ? combos(f.heads, l) : [];
  const cell = (c: Combo): Cell => f.cells[c.key] ?? f.cells[c.key.split("|")[0]] ?? freshCell(f, !!l?.variants);
  const setCells = (more: Record<string, Cell>) => setF((v) => ({ ...v, cells: { ...v.cells, ...more } }));
  const errors = new Map(rows.map((c) => [c.key, cellErrors(cell(c), c, has && f.apart)]));
  const headBad = has ? headErrors(f.heads, rows.length) : [];
  // Sizes written as A4 or 30 × 40 give every option its own centimetres.
  const sized = has ? sizeHead(f.heads) : -1;
  const specs: Specs = sized >= 0 ? { ...f.specs, ...sheetOf(heads(f.heads)[sized]?.values[0]?.v ?? "") } : f.specs;

  const place = digital ? "" : placeOf({ category: f.category, specs });

  const need = (v: string) => !v.trim() && tx("ต้องกรอก", "Needed");
  const one = !has;
  const bad: Record<Need, string | false> = {
    title: need(f.title), category: (!cat || !fitsKind(cat, f.kind)) && tx("เลือกหมวดก่อน", "Choose a category"),
    specs: !!cat && asked(cat, specs).some((x) => wrong(x, specs, cat.deep) && !(fixed && !filled(x, specs))) && tx("ยังไม่ครบ", "Not complete"),
    file: digital && (f.link.trim() ? !FILE_LINK.test(f.link.trim()) && tx("ใช้ลิงก์ Canva, Figma, Google Drive, Dropbox หรือ Notion", "Use a Canva, Figma, Google Drive, Dropbox or Notion link") : !l && !f.file && tx("เลือกไฟล์ หรือวางลิงก์", "Choose a file or paste a link")), image: !f.image && tx("เลือกรูป", "Choose a picture"),
    options: headBad.find(Boolean) ?? false,
    table: [...errors.values()].some((e) => e.price || e.of || e.stock) && tx("ยังไม่ครบ", "Not complete"),
    parcels: [...errors.values()].some((e) => e.ship || e.more || e.weight) && tx("ยังไม่ครบ", "Not complete"),
    of: one && print && !!f.of.trim() && !(Number.isInteger(num(f.of)) && num(f.of) >= 1 && num(f.of) <= 10000) && tx("เลขเต็ม 1 ขึ้นไป หรือเว้นว่าง", "A whole number from 1, or leave it empty"),
    stock: one && print && !!f.stock.trim() && !(Number.isInteger(num(f.stock)) && num(f.stock) >= 1 && num(f.stock) <= (num(f.of) || 10000)) && tx(`1 ถึง ${num(f.of) || 10000}`, `1 to ${num(f.of) || 10000}`),
    weight: !digital && !!f.weight.trim() && !(Number.isInteger(num(f.weight)) && num(f.weight) >= 10 && num(f.weight) <= 100000) && tx("เป็นกรัม เลขเต็ม 8.5 กิโล = 8500", "Whole grams: 8.5 kg is 8500"),
    price: one && (price < 2000 || price > 100000000) && tx("฿20 ถึง ฿1,000,000", "฿20 to ฿1,000,000"),
    ship: !digital && (!(num(f.ship) >= 0) ? tx("ต้องกรอก ส่งฟรีใส่ 0", "Needed. Free shipping is 0") : num(f.ship) > MOST_SHIP && tx("ไม่เกิน ฿50,000 งานใหญ่กว่านี้ทักทีมงานได้", "฿50,000 at most. Ask our team about anything bigger")),
    more: !!f.more.trim() && !(num(f.more) >= 0 && toSatang(f.more) <= toSatang(f.ship)) && tx("ต้องไม่แพงกว่าค่าส่งปกติ", "Not more than the shipping price"),
    ask: !digital && asks.on && (!asks.ask.trim() || !(num(asks.max) >= 1 && num(asks.max) <= 200)) && tx("บอกว่าให้พิมพ์อะไร และยาวได้กี่ตัว", "Say what to write, and how long it may be"),
  };
  const show = tried ? bad : ({} as Partial<typeof bad>);
  // Which details, by name, so nobody has to look for them.
  const which = cat ? asked(cat, specs).filter((x) => wrong(x, specs, cat.deep) && !(fixed && !filled(x, specs))).map((x) => x.label) : [];
  const alike = others.filter((x) => x.id !== l?.id && x.category && x.category === f.category);

  const kindField = <>
    <span className="lab">Type</span>
    <div className="chips">{KINDS.map(([k, v]) => <button type="button" key={k} disabled={locked} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k, category: cat && fitsKind(cat, k) ? f.category : "" })}>{v}</button>)}</div>
  </>;
  const table = (cols: Col[], fields: ReactNode) => (
    <OptionTable rows={rows} cols={cols} cell={cell} fixed={!!deal} errors={errors} tried={tried} onChange={setCells} image={(c) => f.pics[c.key.split("|")[0]] || f.image}>{fields}</OptionTable>
  );
  const prices = rows.map((c) => toSatang(cell(c).price)).filter(Boolean).sort((a, b) => a - b);
  const span = !prices.length ? "" : prices[0] === prices.at(-1) ? baht(prices[0]) : `${baht(prices[0])} – ${baht(prices.at(-1)!)}`;

  const all: (Part | false)[] = [
    { key: "basics", label: "Pictures and title", needs: ["image", "title"], say: "", body: <>
      {show.image && <p className="warn">{show.image}</p>}
      <span className="lab">Picture *</span>
      <div className="pics">
        {!fixed && <label className="add"><Icon name="camera" /><small>Upload</small><input type="file" accept="image/*" aria-label="Upload a picture" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void act(async () => { const image = await shrink(file); setF((v) => ({ ...v, image })); }); }} /></label>}
        {[...(f.image && (fixed || !ART.includes(f.image)) ? [f.image] : []), ...(fixed ? [] : ART)].map((a) => <button type="button" key={a} disabled={fixed} aria-label={a.startsWith("/images/market/") ? a.slice(15, -5) : "Your picture"} aria-pressed={f.image === a} onClick={() => setF({ ...f, image: a })}><img src={a} alt="" /></button>)}</div>
      {!fixed && <p className="th">{tx("อัปรูปของคุณ หรือเลือกรูปตัวอย่างของพรีวิว", "Upload yours, or pick one of the preview's sample pictures")}</p>}
      <PhotoInput label="More pictures" value={photos} max={6} sample={SAMPLE.pack} onChange={(v) => setF({ ...f, photos: v })} />
      <Field label="Title *" bad={show.title} hint={`${f.title.length} / 120`}><input aria-label="Title" value={f.title} disabled={fixed} maxLength={120} onChange={on("title")} /></Field>
    </> },
    { key: "story", label: "Description", needs: [], say: f.story.trim() ? f.story.trim().split("\n")[0] : tx("เล่าที่มา", "Tell its story"), body:
      <Field label="Story" hint={tx("เติมอังกฤษสักบรรทัด คนต่างชาติจะเข้าใจ", "Thai first, then a line of English")}><textarea rows={5} value={f.story} maxLength={3000} onChange={on("story")} /></Field> },
    { key: "category", label: "Category", needs: ["category"], info: "category", say: cat ? catName(cat) : "", body: <>
      {kindField}
      <Field label="Category *" bad={show.category}><select aria-label="Category" value={f.category} disabled={locked && !!l?.category} onChange={on("category")}><option value="">{tx("เลือก", "Choose")}</option>{CATEGORIES.filter((c) => fitsKind(c, f.kind)).map((c) => <option key={c.key} value={c.key}>{catName(c)}</option>)}</select></Field>
      {!l && alike.length > 0 && <Field label="Copy details from" hint={tx("ลงงานคล้ายกันได้เร็วขึ้น", "Quicker for similar works")}><select aria-label="Copy details from" value="" onChange={(e) => { const w = alike.find((x) => x.id === e.target.value); if (w) setF((v) => ({ ...v, specs: w.specs, ship: v.ship || money(w.shipping_satang), more: v.more || money(w.shipping_extra_satang), weight: v.weight || count(w.weight_g), parcel: v.parcel || w.parcel })); }}><option value="">{tx("เลือกงาน", "Choose a work")}</option>{alike.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select></Field>}
    </> },
    { key: "shop", label: "Shop categories", needs: [], say: shopCats.filter((c) => inCats.includes(c.id)).map((c) => c.title).join(", ") || tx("ไม่มี", "None"), body: <CatChips cats={shopCats} on={inCats} onChange={(cats) => setF((v) => ({ ...v, cats }))} /> },
    { key: "details", label: "Details", needs: ["specs"], say: cat ? which.length ? `${tx("ขาด", "Missing")} ${which.join(", ")}` : `${asked(cat, specs).filter((x) => filled(x, specs)).length} / ${asked(cat, specs).length}` : tx("เลือกหมวดก่อน", "Choose a category first"), body: cat
      ? <SpecForm key={cat.key} c={cat} value={specs} tried={tried} kept={fixed ? l!.specs : undefined} sized={sized >= 0} onChange={(next) => setF({ ...f, specs: next })} />
      : <p className="box">{tx("เลือกหมวดก่อน ช่องรายละเอียดจะขึ้นตามหมวดนั้น", "Choose a category and its details appear here")}</p> },
    digital && { key: "file", label: "File", needs: ["file"], say: f.link || f.file || l?.file_name || "", body: <>
      <div className={show.file && !f.link ? "field bad" : "field"}><span className="lab">File</span>
        <label className="file"><Icon name="save" /><span>{f.file || (l ? l.file_name : "") || tx("เลือกไฟล์ที่ลูกค้าจะได้", "Choose what the buyer gets")}</span><b>{f.file || l ? "Replace" : "Choose"}</b>
          <input type="file" accept={FILE_TYPES.map((x) => `.${x}`).join(",")} aria-label="File" onChange={(e) => { const file = e.target.files?.[0]; if (file) void act(async () => { if (!FILES.test(file.name)) throw new Error("file_type"); setF((v) => ({ ...v, file: file.name.slice(-200) })); }); }} /></label>
        {show.file && !f.link ? <small role="alert">{show.file}</small> : <small>{tx("หลายไฟล์ รวมเป็น ZIP พรีวิวเก็บแค่ชื่อไฟล์", "Several files? Put them in a ZIP. The preview keeps only the name")}</small>}</div>
      <Field label="Or a link" bad={!!f.link && show.file} hint={f.link ? tx("ตั้งให้คนมีลิงก์เปิดได้ เห็นเฉพาะคนซื้อ", "Let anyone with the link open it. Only buyers see it") : undefined}><input value={f.link} onChange={on("link")} placeholder="https://www.canva.com/design/…" autoComplete="off" /></Field>
    </> },
    print && { key: "options", label: "Options", needs: has ? ["options"] : [], info: "options", say: has ? `${heads(f.heads).map((h) => h.name).join(", ")} · ${rows.length}` : tx("ไม่มี", "None"), body: <>
      <label className="check"><input type="checkbox" checked={f.on} disabled={locked} onChange={(e) => setF({ ...f, on: e.target.checked, heads: f.heads.length ? f.heads : [NO_HEAD()] })} />This work has options</label>
      <p className="th">{locked ? tx("ขายไปแล้ว หัวข้อจึงคงเดิม แต่เพิ่มแบบใหม่ได้", "A copy is sold, so the headings stay. You can still add choices") : tx("เช่น ขนาด กระดาษ สี แต่ละแบบมีราคาและสต๊อกของตัวเอง", "Size, paper, colour: each with its own price and stock")}</p>
      {has && <OptionHeads list={f.heads} bad={tried ? headBad : []} locked={locked} sold={rows.filter((c) => c.sold)} pics={f.pics} cm={sized} onPics={(pics) => setF((v) => ({ ...v, pics: { ...v.pics, ...pics } }))} onChange={(next) => setF((v) => ({ ...v, heads: next }))} />}
    </> },
    { key: "price", label: print ? "Price and stock" : "Price", needs: has ? ["table"] : ["price", "of", "stock"], info: print ? "stock" : "commission", say: has ? span : price ? `${baht(price)}${print ? ` · ${f.stock || f.of || tx("ไม่จำกัด", "Open edition")}` : ""}` : "", body: has
      ? rows.length ? table(["price", "of", "stock"], <p className="th">{tx(`${fee.free_left ? `ขายได้อีก ${baht(fee.free_left)} ไม่มีค่าธรรมเนียม` : `คุณได้ ${100 - fee.bps / 100}% ของราคา`} · Edition คือจำนวนที่พิมพ์ทั้งหมด ว่าง = ไม่จำกัด`, `${fee.free_left ? `No fee on your next ${baht(fee.free_left)}` : `You get ${100 - fee.bps / 100}% of the price`} · Edition is how many will ever exist, empty = open`)}<Info about="commission" /></p>) : <p className="box">{tx("ใส่ตัวเลือกก่อน แล้วตารางราคาจะขึ้นที่นี่", "Add your options first and their prices appear here")}</p>
      : <>
        <Field label="Price (THB) *" info="commission" bad={show.price} hint={deal ? tx("กำลังลดราคาอยู่ แก้ราคาได้หลังจบดีล", "On a deal. Change the price after it ends") : price ? `${tx("คุณได้", "You get")} ${baht(price - feeOn(price, fee))}` : undefined}><input aria-label="Price (THB)" inputMode="decimal" value={f.price} disabled={!!deal || !!l && l.edition_size != null && l.sold >= l.edition_size} onChange={on("price")} /></Field>
        {print && <div className="two-up">
          <Field label="Edition size" info="certificate" bad={show.of} hint={locked ? held ? tx("มีคนกำลังจ่าย รอสักครู่", "Someone is paying, wait a moment") : tx("ขายแล้ว เปลี่ยนไม่ได้", "Sold, so it is fixed") : tx("ว่าง = ไม่จำกัด", "Empty = open edition")}><input inputMode="numeric" value={f.of} disabled={locked} onChange={on("of")} /></Field>
          {!locked && <Field label="Ready now" info="stock" bad={show.stock} hint={f.of.trim() ? tx("ว่าง = ทั้งหมด", "Empty = all of them") : tx("ว่าง = พิมพ์ตามสั่ง", "Empty = print on demand")}><input inputMode="numeric" value={f.stock} onChange={on("stock")} /></Field>}
        </div>}
      </> },
    !digital && { key: "shipping", label: "Shipping", needs: ["ship", "more", "weight", "parcels"], info: "shipPrice", say: f.ship.trim() ? [num(f.ship) ? baht(toSatang(f.ship)) : tx("ส่งฟรี", "Free"), num(f.weight) > 0 && grams(num(f.weight))].filter(Boolean).join(" · ") : "", body: <>
      <div className="two-up">
        <Field label="Shipping (THB) *" bad={show.ship} hint={Math.max(price, prices.at(-1) ?? 0) > 100000 ? tx("เกิน ฿1,000 รวมค่าประกันด้วย", "Over ฿1,000: include insurance") : undefined}><input aria-label="Shipping (THB)" inputMode="decimal" value={f.ship} onChange={on("ship")} /></Field>
        <Field label="Each extra piece" bad={show.more} hint={tx("ส่งรวมกล่อง บวกเท่านี้", "Added when it joins a box")}><input inputMode="decimal" value={f.more} onChange={on("more")} /></Field>
        <Field label="Packed weight (g)" bad={show.weight}><input inputMode="numeric" value={f.weight} onChange={on("weight")} placeholder="350" /></Field>
        <Field label="Packed size"><input value={f.parcel} maxLength={60} onChange={on("parcel")} placeholder="Tube 45 cm" /></Field>
      </div>
      {has && rows.length > 0 && <>
        <label className="check"><input type="checkbox" checked={f.apart} onChange={(e) => setF({ ...f, apart: e.target.checked, cells: e.target.checked ? { ...f.cells, ...Object.fromEntries(rows.map((c) => { const x = cell(c); return [c.key, { ...x, ship: x.ship || f.ship, more: x.more || f.more, weight: x.weight || f.weight }]; })) } : f.cells })} />Shipping differs by option</label>
        {f.apart && table(["ship", "more", "weight"], null)}
      </>}
    </> },
    !digital && (place || placeOf({ category: f.category, specs: { ...specs, w: 10, h: 10 } })) && { key: "place", label: "See it in place", needs: [], info: "wall", say: !place ? tx("ใส่ขนาดก่อน", "Needs a size") : placeOff ? tx("ปิดอยู่", "Off") : views.length ? `${views.length} ${tx("ภาพ", views.length > 1 ? "pictures" : "picture")}` : tx("ใช้ภาพปก", "Uses the cover"), body: !place ? <p className="th">{tx("ใส่ความกว้างและความสูงในหัวข้อ Details ก่อน ลูกค้าจะได้ลองวางงานในห้องด้วยขนาดจริง", "Add its width and height under Details first. Buyers can then see it in a room at its real size")}</p> : <>
      <label className="check"><input type="checkbox" checked={!placeOff} onChange={(e) => setF({ ...f, placeOff: !e.target.checked })} />Buyers can try it {PLACES[place].button.toLowerCase()}</label>
      {!placeOff && <>
        <PlacePics place={place} l={{ title: f.title, category: f.category, specs, image: f.image }} value={views} onCutting={setCutting} onChange={(change) => setF((x) => ({ ...x, views: change(x.views ?? madeViews ?? []) }))} />
        {f.image && <Btn kind="line" disabled={cutting} onClick={() => setTryIt(true)}><span className="with-icon"><Icon name="room" />Try it</span></Btn>}
        {tryIt && <InPlace l={{ ...l, id: l?.id ?? "new", title: f.title || tx("งานของคุณ", "Your work"), image: f.image, category: f.category, specs } as Row} variants={[]} views={views} onClose={() => setTryIt(false)} />}
      </>}
    </> },
    { key: "finds", label: "Where it fits", needs: [], info: "finds", say: [...colours, ...rooms].join(", "), body: <>
      <span className="lab">Colours</span>
      <p className="th">{f.colours ? tx("เลือกได้ 3 สี", "Up to 3") : tx("อ่านจากรูปให้แล้ว แก้ได้", "Read from your picture. Change them if you like")}</p>
      <div className="paints many" role="group" aria-label="Colours">{COLOURS.map(([name, , hex]) => <button type="button" key={name} aria-label={name} title={name} aria-pressed={colours.includes(name)} disabled={!colours.includes(name) && colours.length >= 3} onClick={() => setF({ ...f, colours: colours.includes(name) ? colours.filter((c) => c !== name) : [...colours, name] })}><i style={{ background: hex }} /></button>)}</div>
      <span className="lab">Rooms</span>
      <div className="chips wrap" role="group" aria-label="Rooms">{ROOMS.map(([name]) => <button type="button" key={name} aria-pressed={rooms.includes(name)} onClick={() => setF({ ...f, rooms: rooms.includes(name) ? rooms.filter((r) => r !== name) : [...rooms, name] })}>{name}</button>)}</div>
    </> },
    !digital && { key: "ask", label: "Text on the work", needs: asks.on ? ["ask"] : [], info: "text", say: asks.on ? asks.ask : tx("ไม่มี", "None"), body: <>
      <label className="check"><input type="checkbox" checked={asks.on} onChange={(e) => setAsks({ on: e.target.checked })} />The buyer writes something on it</label>
      {asks.on ? <>
        <div className="form-2">
          <Field label="What to write *" bad={show.ask}><input value={asks.ask} maxLength={60} onChange={(e) => setAsks({ ask: e.target.value })} placeholder="Name on the cup" /></Field>
          <Field label="Most letters" hint="1 – 200"><input inputMode="numeric" value={asks.max} onChange={(e) => setAsks({ max: e.target.value.replace(/\D/g, "").slice(0, 3) })} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={asks.must} onChange={(e) => setAsks({ must: e.target.checked })} />Needed before buying</label>
      </> : <p className="th">{tx("เช่น ชื่อบนแก้ว ข้อความบนการ์ด", "A name on a cup, words on a card")}</p>}
    </> },
    { key: "ai", label: "AI use", needs: [], info: "ai", say: AI[f.ai], body:
      <div className="roles">{Object.entries(AI).map(([k, v]) => <button type="button" key={k} disabled={fixed} aria-pressed={f.ai === k} onClick={() => setF({ ...f, ai: k })}><b>{v}</b></button>)}</div> },
    !!profile && { key: "post", label: "SAMECOR post", needs: [], info: "post", say: f.post ? f.post.replace(/^samecor\.com\/showcase\//, "…/").slice(0, 14) : tx("ดึงชื่อและรูปจากโพสต์", "Fill in from a post"), body:
      <Field label="Post on SAMECOR" bad={postBad} hint={tx("ชื่อและรูปมาจากโพสต์ให้เลย", "Title and picture come along")}>
        <input value={f.post} onChange={on("post")} onBlur={(e) => void fromPost(e.target.value)} placeholder="samecor.com/showcase/…" autoComplete="off" />
      </Field> },
  ];
  const parts = all.filter(Boolean) as Part[];
  const needed = parts.filter((p) => p.needs.length);
  const ready = (p: Part) => (p.key !== "details" || !!cat) && p.needs.every((k) => !bad[k]);
  const done = needed.filter(ready).length;

  const form = useRef<HTMLDivElement>(null);
  const wide = () => matchMedia("(min-width: 601px)").matches;
  const save = async () => {
    setTried(true);
    const stuck = parts.find((p) => !ready(p));
    if (stuck) {
      if (!wide() && stuck.key !== "basics") setOpen(stuck.key);
      setTimeout(() => {
        const spot = form.current?.querySelector<HTMLElement>(`[data-part="${stuck.key}"] :is(.field.bad, .warn, [aria-invalid="true"])`);
        spot?.scrollIntoView({ block: "center", behavior: "smooth" });
        (spot?.matches("input") ? spot : spot?.querySelector<HTMLElement>("input, select, textarea"))?.focus({ preventScroll: true });
      });
    }
    if (await act(async () => {
      if (stuck) throw new Error("missing_fields");
      if (postBad) throw new Error("post_wrong");
      const facts = clean(cat!, specs);
      const id = await m.call(me, "listing_save", l?.id ?? null, {
        kind: f.kind, title: f.title, story: f.story, medium: fixed ? f.medium : mediumText(cat!, facts), size: fixed ? f.size : digital ? "" : sizeText(facts), category: cat!.key, specs: facts,
        ...(f.photos ? { photos: f.photos } : {}), image: f.image, file_name: digital ? f.link.trim() || f.file || l?.file_name || "" : "", ai_use: f.ai,
        price_satang: has ? null : price, shipping_satang: digital ? 0 : toSatang(f.ship), shipping_extra_satang: digital || !f.more.trim() ? null : toSatang(f.more),
        weight_g: digital || !f.weight.trim() ? null : Math.round(num(f.weight)), parcel: digital ? "" : f.parcel, edition_total: one && print && f.of.trim() ? num(f.of) : null,
        ...(one && print && !locked ? { stock: f.stock.trim() ? num(f.stock) : null } : {}),
        options: has ? heads(f.heads).map((h) => ({ name: h.name, values: h.values.map((v) => v.v) })) : [],
        variants: rows.map((c) => {
          const x = cell(c), own = sized >= 0 ? sheetOf(c.pick[sized]) : null, pic = f.pics[c.key.split("|")[0]];
          return {
            pick: c.pick, price_satang: toSatang(x.price), edition_total: c.was ? c.was.edition_size : x.of.trim() ? num(x.of) : null, stock: x.stock.trim() ? num(x.stock) : null,
            ...(f.apart ? { shipping_satang: toSatang(x.ship), shipping_extra_satang: x.more.trim() ? toSatang(x.more) : null, ...(x.weight.trim() ? { weight_g: Math.round(num(x.weight)) } : {}) } : {}),
            ...(own ? { specs: own, size: sizeText(own) } : {}), ...(pic ? { image: pic } : {}),
          };
        }),
      });
      // Until 019_decide_and_tools.sql is installed there is no place for this; the work is saved all the same.
      await m.call(me, "listing_extra", id, { colours, rooms, ...(f.views ? { views: f.views } : {}), ...(f.placeOff !== null ? { place_off: f.placeOff } : {}), ...(!digital && asks.on ? { ask: asks.ask.trim(), ask_max: num(asks.max), ask_must: asks.must } : {}) }).catch((e: Error) => { if (e.message !== "not_yet") throw e; });
      if (f.cats) await m.call(me, "shop_cats_of", id, f.cats).catch((e: Error) => { if (e.message !== "not_yet") throw e; });
      if (postId(f.post) !== (l?.post ?? "")) await m.call(me, "listing_post", id, postId(f.post));
      if (!l && !post) dropDraft(me);
    }, tx("บันทึกแล้ว", "Saved"))) onClose();
  };
  const draft = () => act(async () => {
    const put = (v: object) => localStorage.setItem(draftKey(me), JSON.stringify(v));
    // A browser keeps about 5 MB: with many pictures, the words go without them.
    try { put(f); } catch { try { put({ ...f, image: "", photos: null, pics: {}, views: null }); } catch { throw new Error("draft_full"); } }
  }, tx("เก็บร่างไว้ในเครื่องนี้แล้ว", "Draft kept on this device")).then((ok) => { if (ok) onClose(); });
  const jump = (key: string) => form.current?.querySelector(`[data-part="${key}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });

  return (
    <Sheet title={l ? "Edit work" : "Add a work"} look="page" onDraft={l ? undefined : draft} onBack={open ? () => setOpen("") : undefined} dirty={JSON.stringify(f) !== JSON.stringify(first)} onClose={onClose}
      sub={fixed ? held ? tx("มีคนกำลังจ่าย ข้อมูลงานจึงล็อกไว้สักครู่", "Someone is paying for it, so its details are locked for a moment") : tx("ขายไปแล้ว ชื่อ รูป ขนาด และเทคนิคจึงล็อกไว้", "A copy is sold, so title, picture, size and medium are fixed") : undefined}>
      <div className="listing" ref={form}>
        <nav aria-label="Sections">
          <p className="ready"><span className="lab">Ready to sell</span><small>{done} / {needed.length}</small></p>
          <div className="meter" role="progressbar" aria-label="Sections ready" aria-valuenow={done} aria-valuemin={0} aria-valuemax={needed.length}><i style={{ width: `${(done / needed.length) * 100}%` }} /></div>
          <ul>{parts.map((p) => <li key={p.key}><button type="button" className={!p.needs.length ? "" : ready(p) ? "ok" : tried ? "bad" : "todo"} onClick={() => jump(p.key)}><i aria-hidden="true">{p.needs.length > 0 && ready(p) && <Icon name="check" />}</i>{p.label}</button></li>)}</ul>
        </nav>
        <div className="parts">
          {parts.map((p) => {
            const mine = open === p.key, late = tried && !ready(p);
            return (
              <section key={p.key} data-part={p.key} className={`part-of${mine ? " open" : ""}${p.key === "basics" ? " inline" : ""}`} {...(open && !mine ? { inert: "" } : {})}>
                {p.key !== "basics" && <button type="button" className="part-row" aria-expanded={mine} onClick={() => setOpen(p.key)}><b>{p.label}{p.needs.length > 0 && " *"}</b><span className={late ? "warn" : undefined}>{late ? tx("ยังไม่ครบ", "Not complete") : p.say || tx("ใส่ข้อมูล", "Add")}</span><Icon name="down" /></button>}
                <header><button type="button" className="round" aria-label="Back to the work" onClick={() => setOpen("")}><Icon name="back" /></button><h3>{p.label}{p.info && <Info about={p.info} />}</h3></header>
                <div className="part-body">{p.body}</div>
                <div className="part-done"><Btn onClick={() => setOpen("")}>Done</Btn></div>
              </section>
            );
          })}
          {tried && done < needed.length && <p className="warn" role="alert">{tx("ยังขาด", "Still needed")}: {(Object.keys(bad) as Need[]).filter((k) => bad[k]).flatMap((k) => (k === "specs" ? which : [NEEDS[k]])).join(", ")}</p>}
        </div>
      </div>
      <div className="acts end hold" {...(open ? { inert: "" } : {})}>{l ? <BackBtn /> : <Btn kind="line" disabled={cutting} onClick={draft}>Save draft</Btn>}<Btn disabled={cutting} onClick={save}>{cutting ? "Cutting it out" : "Save"}</Btn></div>
    </Sheet>
  );
}

const SIDES: Record<Place, [string, string][]> = {
  wall: [["Straight on", "ถ่ายตรง ๆ"]], thing: [["Sticker 1", "ลายที่ 1"], ["Sticker 2", "ลายที่ 2"], ["Sticker 3", "ลายที่ 3"]],
  table: [["Front", "ด้านหน้า"], ["Angle", "เฉียง"], ["Side", "ด้านข้าง"]], floor: [["Front", "ด้านหน้า"], ["Angle", "เฉียง"], ["Side", "ด้านข้าง"]],
  bag: [["Front", "ด้านหน้า"], ["Back", "ด้านหลัง"]], stand: [["Front", "ด้านหน้า"], ["Side", "ด้านข้าง"]], rail: [["Front", "ด้านหน้า"], ["Back", "ด้านหลัง"]],
};
/** As a picture came and as it was cut, until the page is closed. */
const both = new Map<string, string>();
/** The stickers found in a picture of several, to see whether they are right. */
function Found({ src, count, cover }: { src: string; count: number; cover?: boolean }) {
  const [all, setAll] = useState<Piece[] | null>(null);
  useEffect(() => { let live = true; setAll(null); void stickersIn(src, count || undefined).then((p) => live && setAll(p), () => live && setAll([])); return () => void (live = false); }, [src, count]);
  if (!all || (all.length < 2 && !(count > 1))) return null;
  const n = Math.max(1, all.length), short = count > 1 && n !== count;
  return (
    <div className="found" role="status">
      <small className={short ? "warn" : undefined}>{cover ? tx("จากภาพปก ", "From the cover: ") : ""}{short ? tx(`แยกได้ ${n} จาก ${count} ชิ้น ใช้ภาพทั้งแผ่นบนพื้นสีเดียว เว้นช่องระหว่างชิ้น หรือใส่ภาพทีละชิ้น`, `${n} of ${count} found. Use a picture of the whole sheet on one plain colour with room between them, or add them one by one`) : tx(`แยกได้ ${n} ชิ้น`, `${n} found`)}</small>
      {all.length > 1 && <span>{all.map((p, i) => <img key={i} src={p.src} alt="" />)}</span>}
    </div>
  );
}
/** Pictures for "See it in place". The background goes by itself; one tap brings it back. */
function PlacePics({ place, l, value, onChange, onCutting }: { place: Place; l: { title: string; category: string; image: string; specs: Record<string, unknown> }; value: string[]; onChange: (change: (was: string[]) => string[]) => void; onCutting: (on: boolean) => void }) {
  const { act } = useApp();
  const [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const names = SIDES[place], most = PLACES[place].most, shape = Number(l.specs.w) / Number(l.specs.h), count = place === "thing" ? countOf(l) : 0;
  const load = (file?: File) => file && void (async () => {
    setBusy(true); onCutting(true); setNote("");
    await act(async () => {
      const whole = await shrink(file, 1000, 0.85, true), bad = await useless(whole), keep = (src: string, was?: string) => { if (was && was !== src) { both.set(src, was); both.set(was, src); } onChange((v) => [...v, src]); };
      const lost = tx("แยกงานออกจากพื้นหลังไม่ได้ ลองถ่ายใหม่บนพื้นสีเดียว ให้เห็นทั้งชิ้น", "We couldn't tell the work from what is behind it. Try again on one plain colour, with the whole work in the picture");
      const look = tx("พื้นหลังมีหลายสี ดูให้แน่ใจว่าไม่มีส่วนไหนหายไป", "There are many colours behind it: check that no part of it is missing");
      if (bad) return setNote(bad === "small" ? tx("ภาพเล็กเกินไป ใช้ภาพที่กว้างอย่างน้อย 120 พิกเซล", "That picture is too small. Use one at least 120 pixels wide") : tx("ภาพนี้มีแค่สีเดียว ไม่เห็นงาน", "There is nothing to see in that picture"));
      if (place === "wall") {
        const x = await hanging(whole, shape, SHAPED.has(l.category)).catch(() => null);
        if (!x) return setNote(lost);
        if (x.whole && !x.near) setNote(tx("สัดส่วนภาพไม่ตรงกับขนาดที่ลงไว้ ครอปให้เหลือแค่ตัวงาน หรือเช็กขนาดใน Details", "Its shape isn't the size you listed. Crop it to the work alone, or check the size under Details"));
        else if (x.messy) setNote(look);
        return keep(x.src, x.whole || off(await ratioOf(whole), shape) < 0.16 ? whole : undefined);
      }
      // A sheet stays whole, and is taken apart when it is shown.
      if (place === "thing" && (await sheetPieces({ src: whole }, count || undefined)).length > 1) return keep(whole);
      const cut = await cutOut(whole).catch(() => null);
      if (!cut) return setNote(lost);
      if (cut.doubtful) setNote(lost); else if (cut.messy) setNote(look);
      keep(cut.flat && (l.category === "book" || l.category === "card" || place === "thing" || place === "rail") ? cut.flat.src : cut.src, place === "thing" ? whole : undefined);
    });
    setBusy(false); onCutting(false);
  })();
  return (
    <>
      <p className="th">{tx("ใส่ภาพสำหรับส่วนนี้ได้ ไม่ใส่ก็ใช้ภาพปก ถ่ายบนพื้นสีเดียว เห็นทั้งชิ้น เราตัดพื้นหลังให้", "Add pictures just for this, or leave it and we use the cover. Shoot the whole work on one plain colour: we cut the background away")}</p>
      <div className="side-pics">
        {value.map((src, i) => {
          const other = both.get(src), name = i < most ? tx(names[i][1], names[i][0]) : tx("ไม่ได้ใช้กับงานชนิดนี้", "Not used for this kind");
          return (
            <div key={`${i} ${src.length}`} className="side-pic">
              <span className="clear"><img src={src} alt={name} /></span><button type="button" className="off" aria-label={`Remove picture ${i + 1}`} onClick={() => onChange((was) => was.filter((_, j) => j !== i))}><Icon name="close" /></button>
              <small>{name}</small>
              {other && <button type="button" className="link" onClick={() => onChange((was) => was.map((v, j) => (j === i ? other : v)))}>{src.startsWith("data:image/jpeg") ? "Cut out" : "Keep background"}</button>}
              {i > 0 && <button type="button" className="link" onClick={() => onChange((was) => [src, ...was.filter((_, j) => j !== i)])}>Make first</button>}
            </div>
          );
        })}
        {value.length < most && <div className="side-pic"><label className="add">{busy ? <small role="status">{tx("กำลังตัดพื้นหลัง", "Cutting it out")}</small> : <><Icon name="camera" /><small>{tx(names[value.length][1], names[value.length][0])}</small></>}<input type="file" accept="image/*" aria-label={`Picture: ${names[value.length][0]}`} disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; load(file); }} /></label></div>}
      </div>
      {note && <p className="warn" role="alert">{note}</p>}
      {place === "thing" && !busy && (value.length ? value.slice(0, most).map((src, i) => (value.length === 1 || !src.startsWith("data:image/webp")) && <Found key={i} src={src} count={value.length === 1 ? count : 0} />) : l.image && <Found src={l.image} count={count} cover />)}
    </>
  );
}

type Col = "price" | "of" | "stock" | "ship" | "more" | "weight";
const COLS: Record<Col, [label: string, hint: string]> = { price: ["Price", "฿"], of: ["Edition", "∞"], stock: ["Ready now", ""], ship: ["Shipping", "฿"], more: ["Extra piece", "฿"], weight: ["Weight (g)", ""] };

/** One line for every option. The first line fills all of them at once. */
function OptionTable({ rows, cols, cell, errors, tried, onChange, image, children, fixed }: { fixed?: boolean; rows: Combo[]; cols: Col[]; cell: (c: Combo) => Cell; errors: Map<string, Partial<Cell>>; tried: boolean; onChange: (more: Record<string, Cell>) => void; image: (c: Combo) => string; children: ReactNode }) {
  const [all, setAll] = useState<Partial<Cell>>({});
  const typed = cols.filter((k) => all[k]?.trim());
  const stays = (c: Combo, k: Col) => (k === "of" || k === "stock") && !!c.was || (k === "price" && (fixed || !!c.gone));
  return (
    <div className="opt-table">
      {children}
      {fixed && cols.includes("price") && <p className="box">{tx("กำลังลดราคาอยู่ แก้ราคาได้หลังจบดีล", "On a deal. Change the prices after it ends")}</p>}
      {rows.length > 1 && (
        <div className="opt-row all"><b>Set all</b>
          {cols.map((k) => <label key={k}><span>{COLS[k][0]}</span><input inputMode="decimal" aria-label={`${COLS[k][0]}, all`} value={all[k] ?? ""} placeholder={COLS[k][1]} onChange={(e) => setAll({ ...all, [k]: e.target.value })} /></label>)}
          <Btn kind="line" disabled={!typed.length} onClick={() => { onChange(Object.fromEntries(rows.map((c) => [c.key, { ...cell(c), ...Object.fromEntries(typed.filter((k) => !stays(c, k)).map((k) => [k, all[k]])) }]))); setAll({}); }}>Apply</Btn>
        </div>
      )}
      <div className="opt-row cols" aria-hidden="true"><span>Option</span>{cols.map((k) => <span key={k}>{COLS[k][0]}</span>)}</div>
      {rows.map((c) => {
        const x = cell(c), e = errors.get(c.key) ?? {}, name = c.pick.join(", ");
        // What is typed and wrong is said at once; what is still empty only after Save.
        const seen = cols.filter((k) => e[k] && (tried || x[k].trim()));
        return (
          <div className="opt-row" key={c.key}>
            <b><img src={image(c)} alt="" /><span>{c.pick.join(" · ")}{c.sold > 0 && <small>{c.sold} {tx("ขายแล้ว", "sold")}</small>}</span></b>
            {cols.map((k) => <label key={k}><span>{COLS[k][0]}</span><input inputMode="decimal" aria-label={`${COLS[k][0]}, ${name}`} aria-invalid={seen.includes(k)} disabled={stays(c, k)} value={k === "stock" && c.was ? count(c.left) : x[k]} placeholder={k === "stock" ? x.of || "∞" : COLS[k][1]} onChange={(ev) => onChange({ [c.key]: { ...x, [k]: ev.target.value } })} /></label>)}
            {seen.length > 0 && <small role="alert">{COLS[seen[0]][0]}: {e[seen[0]]}</small>}
          </div>
        );
      })}
    </div>
  );
}

const NAMES: [string, string][] = [["Size", "ขนาด"], ["Paper", "กระดาษ"], ["Colour", "สี"], ["Frame", "กรอบ"]];

/** Up to two headings, each with its choices. A choice of the first may have its own picture. */
function OptionHeads({ list, onChange, bad, locked, sold, pics, onPics, cm }: { list: Head[]; onChange: (h: Head[]) => void; bad: (string | false)[]; locked: boolean; sold: Combo[]; pics: Record<string, string>; onPics: (p: Record<string, string>) => void; cm: number }) {
  const { act } = useApp();
  const set = (i: number, h: Partial<Head>) => onChange(list.map((x, j) => (j === i ? { ...x, ...h } : x)));
  const taken = new Set(sold.flatMap((c) => c.key.split("|")));
  return (
    <div className="opt-heads">
      {list.map((h, i) => {
        const isSize = /size|ขนาด/i.test(h.name), used = new Set(h.values.map((v) => v.v.trim().toLowerCase()));
        const other = list[1 - i]?.name.trim().toLowerCase();
        return (
          <fieldset key={h.id} className="opt-head">
            <legend>Option {i + 1}</legend>
            {!locked && list.length > 1 && <button type="button" className="link" aria-label={`Remove option ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>Remove</button>}
            <Field label="Name" bad={bad[i]} hint={isSize && cm < 0 ? tx("เขียนแบบ A4 หรือ 30 × 40 แล้วเราใส่เซนติเมตรให้", "Write A4 or 30 × 40 and we add the centimetres") : undefined}><input aria-label={`Name of option ${i + 1}`} value={h.name} maxLength={30} disabled={locked} placeholder={tx("เช่น ขนาด", "For example Size")} onChange={(e) => set(i, { name: e.target.value })} /></Field>
            {!h.name.trim() && <div className="chips small">{NAMES.filter(([en]) => en.toLowerCase() !== other).map(([en, th]) => <button type="button" key={en} onClick={() => set(i, { name: en })}>{tx(`${en} · ${th}`, en)}</button>)}</div>}
            <span className="lab">Choices</span>
            <ul>{h.values.map((v, n) => {
              const last = n === h.values.length - 1 && !v.v;
              return (
                <li key={v.id}>
                  {i === 0 && <label className={pics[v.id] ? "add has" : "add"} title={tx("รูปของแบบนี้", "A picture of this one")}>{pics[v.id] ? <img src={pics[v.id]} alt="" /> : <Icon name="camera" />}<input type="file" accept="image/*" disabled={last || taken.has(v.id)} aria-label={`Picture of ${v.v || "a new choice"}`} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void act(async () => onPics({ [v.id]: await shrink(file) })); }} /></label>}
                  <input aria-label={`Option ${i + 1}, choice ${n + 1}`} value={v.v} maxLength={30} disabled={taken.has(v.id)} placeholder={last ? tx("+ เพิ่มตัวเลือก", "+ Add a choice") : ""} onChange={(e) => set(i, { values: withBlank(h.values.map((x) => (x.id === v.id ? { ...x, v: e.target.value } : x))) })} />
                  {!last && <button type="button" className="round" aria-label={`Remove ${v.v || "choice"}`} onClick={() => set(i, { values: withBlank(h.values.filter((x) => x.id !== v.id)) })}><Icon name="close" /></button>}
                </li>
              );
            })}</ul>
            {isSize && <div className="chips small">{SHEETS.filter(([s]) => !used.has(s.toLowerCase())).slice(0, 6).map(([s]) => <button type="button" key={s} onClick={() => set(i, { values: withBlank([...h.values.filter((x) => x.v), { id: crypto.randomUUID(), v: s }]) })}>+ {s}</button>)}</div>}
          </fieldset>
        );
      })}
      {!locked && list.length < 2 && <Btn kind="line" onClick={() => onChange([...list, NO_HEAD()])}>+ Add option</Btn>}
    </div>
  );
}
