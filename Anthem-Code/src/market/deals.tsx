import { useMemo, useState, type ReactNode } from "react";
import type { Row } from "./market";
import { feeOn, useFee } from "./fee";
import { Ask, BackBtn, Btn, Card, Field, here, Icon, Sheet, errorText, useApp, useRows } from "./ui";
import { baht, day, num, toSatang, tx } from "./words";
import { MARKET_LINKS } from "./flag";
import { PickWorks } from "./storefront";

/** Works at a lower price until a date, by work. null = not known yet. */
export function useDeals(): Map<string, Row> | null {
  const rows = useRows("deals");
  return useMemo(() => rows && new Map(rows.map((d) => [d.id, d])), [rows]);
}
export const wasPrice = (d: Row, l: Row): number => d.was[l.id] ?? l.price_satang;
export const percentOff = (d: Row) => `−${d.pct}%`;

/** What a code makes of a price: cut_price() in the database counts the same. */
export const cutPrice = (satang: number, pct: number, least = 1000) => Math.min(satang, Math.max(Math.round((satang * (100 - pct)) / 10000) * 100, least));
const DEAL_LEAST = 2000;

/** A shop's coupon: a percentage, an amount, or the shipping (`off_satang` empty = all of it). Before 020_coupons.sql every one is a percentage. */
const kindOf = (c: Row): "pct" | "amount" | "ship" => c.kind ?? "pct";
export const couponName = (c: Row) => (kindOf(c) === "pct" ? `${c.pct}% off` : kindOf(c) === "amount" ? `${baht(c.off_satang)} off` : c.off_satang ? `${baht(c.off_satang)} off shipping` : "Free shipping");
const rules = (c: Row) => [
  c.min_satang > 0 ? tx(`ซื้อครบ ${baht(c.min_satang)}`, `From ${baht(c.min_satang)}`) : tx("ไม่มีขั้นต่ำ", "Any total"),
  c.max_satang && tx(`ลดสูงสุด ${baht(c.max_satang)}`, `Up to ${baht(c.max_satang)}`), c.title,
].filter(Boolean).join(" · ");

const Stub = ({ c }: { c: Row }) => (
  <span className="stub" aria-hidden="true">{kindOf(c) === "ship" ? <><Icon name="truck" /><small>{c.off_satang ? `−${baht(c.off_satang)}` : "Free"}</small></> : <><b>{kindOf(c) === "pct" ? `${c.pct}%` : baht(c.off_satang)}</b><small>off</small></>}</span>
);
/** One coupon as a ticket. `more` = a line of its own under the rules; children = what can be done with it. */
export function Ticket({ c, more, tag, off, code, children }: { code?: boolean; c: Row; more?: ReactNode; tag?: string; off?: boolean; children?: ReactNode }) {
  return (
    <li className="ticket" data-kind={kindOf(c)} data-off={off ? "" : undefined}>
      <Stub c={c} />
      <div><b>{couponName(c)}</b><small>{rules(c)}</small>{more && <small className="more">{more}{tag && <span className="tag">{tag}</span>}</small>}
        {c.ends_at && <small>{code ? `${c.code} · ` : ""}{tx("ถึง", "Until")} {day(c.ends_at)}</small>}</div>
      {children}
    </li>
  );
}

/** The shop's own coupons: one quiet line, the tickets behind it. `work` = on the page of a work, whose price is `price`. */
export function Codes({ shop, work, price, side }: { shop: string; work?: string; price?: number; side?: boolean }) {
  const { m, me, act, login } = useApp();
  const rows = useRows("codesFor", [shop, work ?? null]);
  const [open, setOpen] = useState(false);
  if (!rows?.length) return null;
  const keep = (c: Row) => (me ? act(() => m.call(me, c.kind ? "shop_code_keep" : "shop_code_use", c.code), tx("เก็บแล้ว ใช้ให้ในตะกร้า", "Collected. It works in your cart")) : login(here(), (who) => m.call(who, c.kind ? "shop_code_keep" : "shop_code_use", c.code)));
  return (
    <>
      <button type="button" className="codes" onClick={() => setOpen(true)}>
        <span className="lab">Coupons</span><span className="minis">{rows.slice(0, 2).map((c) => <span key={c.code}>{couponName(c)}</span>)}</span>{rows.length > 2 && <small>+{rows.length - 2}</small>}<Icon name="right" />
      </button>
      {side && (
        <section className="codes-side" aria-label="Coupons">
          <span className="lab">Coupons</span>
          {rows.slice(0, 3).map((c) => <div key={c.code}><span><b>{couponName(c)}</b><small>{[c.min_satang > 0 && tx(`ครบ ${baht(c.min_satang)}`, `From ${baht(c.min_satang)}`), c.ends_at && `${tx("ถึง", "Until")} ${day(c.ends_at)}`].filter(Boolean).join(" · ") || tx("ไม่มีขั้นต่ำ", "Any total")}</small></span>{c.used ? <span className="got"><Icon name="check" />Collected</span> : <button type="button" aria-label={`Collect ${c.code}`} onClick={() => keep(c)}>Collect</button>}</div>)}
          {rows.length > 3 && <button type="button" className="link" onClick={() => setOpen(true)}>All {rows.length} coupons</button>}
        </section>
      )}
      {open && (
        <Sheet title="Coupons" info="coupons" onClose={() => setOpen(false)}>
          <ul className="tickets">{rows.map((c) => (
            <Ticket key={c.code} c={c} more={c.likers ? tx("ส่งให้คุณ เพราะคุณถูกใจงานนี้", "For you, because you like this work") : kindOf(c) === "pct" && price && price >= c.min_satang ? tx(`งานนี้เหลือ ${baht(Math.max(cutPrice(price, c.pct), price - (c.max_satang ?? price)))}`, `This work: ${baht(Math.max(cutPrice(price, c.pct), price - (c.max_satang ?? price)))}`) : undefined}>
              {c.used ? <span className="got"><Icon name="check" />Collected</span> : <Btn onClick={() => keep(c)} label={`Collect ${c.code}`}>Collect</Btn>}
            </Ticket>
          ))}</ul>
        </Sheet>
      )}
    </>
  );
}

/** In the cart and at the checkout: what the shop's coupons take off, and the others to choose from. */
export function ShopCoupons({ shop, used, offers }: { shop: string; used: Row[]; offers: Row[] }) {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  if (!offers.length) return <>{used.map((c) => <p key={c.code} className={c.wrong ? "code-on off" : "code-on"}><span><Icon name="tag" /><span>{c.code}{c.wrong ? <small>{short(c)}</small> : ` · −${baht(c.off)}`}</span></span><button type="button" className="link" aria-label={`Remove ${c.code}`} onClick={() => act(() => m.call(me, "shop_code_drop", shop))}>Remove</button></p>)}</>;
  const on = used.filter((c) => !c.wrong && c.off > 0), near = offers.filter((c) => c.wrong === "code_minimum").sort((a, b) => a.min_satang - b.min_satang)[0];
  return (
    <>
      <button type="button" className={on.length ? "code-on" : "code-on off"} onClick={() => setOpen(true)}>
        <span><Icon name="tag" /><span>{on.length ? on.map((c) => `${c.code} −${baht(c.off)}`).join(" · ") : "Shop coupons"}{!!near && <small>{tx(`เพิ่มอีก ${baht(near.min_satang - near.goods)} ได้ ${couponName(near)}`, `Add ${baht(near.min_satang - near.goods)} more: ${couponName(near)}`)}</small>}</span></span><Icon name="right" />
      </button>
      {open && (
        <Sheet title="Shop coupons" sub={tx("ใช้ได้พร้อมกัน: งาน 1 ใบ + ค่าส่ง 1 ใบ", "One for the works and one for the shipping, together")} info="coupons" onClose={() => setOpen(false)}>
          {([["works", "Works"], ["ship", "Shipping"]] as const).map(([slot, name]) => {
            const mine = offers.filter((c) => (kindOf(c) === "ship") === (slot === "ship"));
            const best = Math.max(...mine.map((c) => c.off));
            return !!mine.length && <section key={slot}><span className="lab">{name}</span><ul className="tickets">{mine.map((c) => (
              <Ticket key={c.code} c={c} off={!!c.wrong} tag={mine.length > 1 && best > 0 && c.off === best ? "Best" : undefined} more={c.wrong ? short(c) : tx(`ลด ${baht(c.off)}`, `−${baht(c.off)}`)}>
                {c.used ? <Btn kind="line" label={`Remove ${c.code}`} onClick={() => act(() => m.call(me, "shop_code_drop", shop, slot))}>Remove</Btn> : <Btn disabled={!!c.wrong} label={`Use ${c.code}`} onClick={() => act(() => m.call(me, "shop_code_use", c.code))}>Use</Btn>}
              </Ticket>
            ))}</ul></section>;
          })}
        </Sheet>
      )}
    </>
  );
}
/** Why it takes nothing off yet. */
const short = (c: Row) => (c.wrong === "code_minimum" ? tx(`เพิ่มอีก ${baht((c.need ?? c.min_satang) - c.goods)}`, `Add ${baht((c.need ?? c.min_satang) - c.goods)} more`) : errorText(new Error(c.wrong)));

/** My Shopping: the coupons I collected and have not used. */
export function MyCoupons() {
  const { me, go } = useApp();
  const rows = useRows(me ? "myCodes" : null);
  if (!rows?.length) return null;
  return <Card title="My coupons" info="coupons"><ul className="tickets cols">{rows.map((c) => <Ticket key={c.code} c={c} more={c.shop}><Btn kind="line" label={`Shop ${c.code}`} onClick={() => go(`${MARKET_LINKS.shop}/shop/${c.shop_id}`)}>Shop</Btn></Ticket>)}</ul></Card>;
}

/** My Store › Discounts. */
export function Discounts() {
  const { m, me } = useApp();
  const rows = useRows("shopCodes", [me]);
  const works = useRows("myWorks", [me]);
  const [edit, setEdit] = useState<Row | null>(null);
  const [send, setSend] = useState<Row | null>(null);
  if (!rows || !works) return null;
  const on = (c: Row) => c.active && !c.ended && !(c.uses && c.used >= c.uses);
  const liked = works.filter((l) => l.likes > 0 && l.status === "active").sort((a, b) => b.likes - a.likes);
  return (
    <div className="stack">
      <Deals works={works} />
      <Card title="Coupons" info="discounts" side={<Btn onClick={() => setEdit({})}>New coupon</Btn>}>
        {rows.map((c) => (
          <div className="line code-row" key={c.code} data-off={on(c) ? undefined : ""}>
            <Stub c={c} />
            <div><b>{couponName(c)}</b><small className="num">{c.code}</small><small>{[c.likers ? tx("คนที่ถูกใจงานนี้", "People who liked it") : c.shown ? tx("แสดงหน้าร้าน", "On your shop's page") : tx("เฉพาะคนที่คุณบอก", "Only who you tell"), c.title ?? tx("ทุกงาน", "Every work"), c.min_satang > 0 && tx(`ครบ ${baht(c.min_satang)}`, `from ${baht(c.min_satang)}`), c.max_satang && tx(`ลดสูงสุด ${baht(c.max_satang)}`, `up to ${baht(c.max_satang)}`)].filter(Boolean).join(" · ")}</small></div>
            <small>{tx("ใช้แล้ว", "Used")} {c.used}{c.uses ? ` / ${c.uses}` : ""}{c.given > 0 && <><br />{tx("ลดไป", "Given")} {baht(c.given)}</>}</small>
            <small>{on(c) ? `${tx("ถึง", "Until")} ${day(c.ends_at)}` : !c.active ? "Stopped" : c.ended ? "Ended" : "Used up"}</small>
            <span className="qty">{!c.likers && <button type="button" className="link" onClick={() => setEdit(c)}>{on(c) ? "Edit" : "Use again"}</button>}{on(c) && <Ask link label="Stop" title={`Stop ${c.code}?`} sub={tx("ใครใช้ไปแล้วไม่เปลี่ยน", "Orders already paid stay as they are")} ok="Stop it" run={() => m.call(me, "shop_code_stop", c.code)} done={tx("หยุดแล้ว", "Stopped")} />}</span>
          </div>
        ))}
        {!rows.length && <p className="th">{tx("ยังไม่มีคูปอง ลูกค้าจ่ายราคาเต็ม", "No coupons. Everyone pays the full price")}</p>}
      </Card>
      <Card title="Send to people who liked a work" info="discounts">
        {liked.map((l) => {
          const last = rows.find((c) => c.likers && c.listing_id === l.id);
          return <div className="line thin" key={l.id}><img src={l.image} alt="" /><div><b>{l.title}</b><small className="likes"><Icon name="heart" />{l.likes} {tx("คนถูกใจ", l.likes > 1 ? "people" : "person")}{last && ` · ${tx("ส่งล่าสุด", "sent")} ${day(last.created_at)}`}</small></div><Btn kind="line" onClick={() => setSend(l)}>Send</Btn></div>;
        })}
        {!liked.length && <p className="th">{tx("เมื่อมีคนถูกใจงาน คุณส่งส่วนลดให้เขาได้ที่นี่", "Once somebody likes a work, you can send them a discount here")}</p>}
      </Card>
      {edit && <CodeForm c={edit} works={works} onClose={() => setEdit(null)} />}
      {send && <SendForm l={send} onClose={() => setSend(null)} />}
    </div>
  );
}

/** A lower price until a date. The old one comes back by itself. */
function Deals({ works }: { works: Row[] }) {
  const { m, me } = useApp();
  const deals = useDeals();
  const [edit, setEdit] = useState<Row | null>(null);
  if (!deals) return null;
  const on = works.filter((l) => deals.has(l.id));
  return (
    <Card title="Hot deals" info="deals" side={<Btn onClick={() => setEdit({})}>New deal</Btn>}>
      {on.map((l) => { const d = deals.get(l.id)!; return (
        <div className="line thin deal-row" key={l.id}><img src={l.image} alt="" /><div><b>{l.title}{l.status === "hidden" && <span className="tag">Hidden</span>}</b><small><s>{baht(wasPrice(d, l))}</s> {baht(l.price_satang)}</small><small>{percentOff(d)} · {tx("ถึง", "Until")} {day(d.ends_at)}</small></div>
          <span className="qty"><button type="button" className="link" onClick={() => setEdit(l)}>Edit</button><Ask link label="End" title={`End the deal on ${l.title}?`} sub={tx(`ราคากลับเป็น ${baht(wasPrice(d, l))} ทันที`, `The price goes back to ${baht(wasPrice(d, l))} at once`)} ok="End it" run={() => m.call(me, "deal_end", l.id)} done={tx("จบดีลแล้ว", "Ended")} /></span></div>
      ); })}
      {!on.length && <p className="th">{tx("ยังไม่มีงานลดราคา", "Nothing on a deal")}</p>}
      {edit && <DealForm l={edit} works={works} deals={deals} onClose={() => setEdit(null)} />}
    </Card>
  );
}
function DealForm({ l, works, deals, onClose }: { l: Row; works: Row[]; deals: Map<string, Row>; onClose: () => void }) {
  const { m, me, act, toast } = useApp();
  const was = l.id ? deals.get(l.id) : undefined;
  const [on, setOn] = useState<string[]>(l.id ? [l.id] : []), [pct, setPct] = useState(String(was?.pct ?? 20)), [days, setDays] = useState(was ? "0" : "7");
  const free = works.filter((w) => w.status === "active" && !deals.has(w.id) && !(w.edition_total != null && w.sold >= w.edition_total));
  const first = works.find((w) => w.id === on[0]);
  const save = async () => {
    // One by one: a work that can't have a deal doesn't stop the others.
    const wrong: string[] = []; let why: unknown;
    await act(async () => { for (const id of on) await m.call(me, "deal_set", id, num(pct), num(days)).catch((e) => { wrong.push(id); why ??= e; if (on.length === 1) throw e; }); });
    if (!wrong.length) { toast(tx("เริ่มลดราคาแล้ว", "The deal is on")); return onClose(); }
    if (on.length > 1) { toast(`${tx(`${wrong.length} งานลดไม่ได้`, `${wrong.length} can't have one`)}: ${errorText(why)}`); setOn(wrong); }
  };
  return (
    <Sheet title={was ? "Edit deal" : "New deal"} sub={was ? l.title : undefined} info="deals" look={was ? undefined : "wide"} onClose={onClose}>
      {!was && (free.length ? <PickWorks works={free} on={on} onChange={setOn} /> : <p className="th">{tx("ไม่มีงานที่ลดราคาได้ตอนนี้", "No work can have a deal now")}</p>)}
      {(was || free.length > 0) && <><Pct value={pct} onChange={setPct} />
      <Field label={was ? "Until" : "For"}><select value={days} onChange={(e) => setDays(e.target.value)}>{was && <option value="0">Keep {day(was.ends_at)}</option>}{["1", "3", "7", "14", "30"].map((d) => <option key={d} value={d}>{d} {d === "1" ? "day" : "days"}{was ? " from today" : ""}</option>)}</select></Field></>}
      {first && <Sum name={on.length > 1 ? first.title : undefined} least={DEAL_LEAST} price={was ? wasPrice(was, first) : first.price_satang} pct={pct} />}
      <div className="acts end"><BackBtn /><Btn disabled={!on.length || !okPct(pct)} onClick={save}>{was ? "Save" : on.length > 1 ? `Start ${on.length} deals` : "Start deal"}</Btn></div>
    </Sheet>
  );
}

const PCTS = [5, 10, 15, 20, 30, 50];
const Pct = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <div><span className="lab">Discount</span><div className="chips wrap">{PCTS.map((n) => <button type="button" key={n} aria-pressed={value === String(n)} onClick={() => onChange(String(n))}>{n}%</button>)}
    <label className="pct-own"><input inputMode="numeric" aria-label="Another percentage" placeholder="5–70" value={PCTS.includes(Number(value)) ? "" : value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))} />%</label></div></div>
);
const okPct = (v: string) => num(v) >= 5 && num(v) <= 70;
/** Who pays for it, in baht. */
const Sum = ({ price, pct, max, least, name }: { least?: number; name?: string; price: number; pct: string; max?: number | null }) => {
  const fee = useFee();
  if (!okPct(pct)) return <p className="box">{tx("ลดได้ 5 ถึง 70%", "From 5 to 70%")}</p>;
  if (least && cutPrice(price, num(pct), 0) < least) return <p className="box">{name && `${name}: `}{tx(`ลดแล้วต้องเหลืออย่างน้อย ${baht(least)}`, `It must still cost at least ${baht(least)}`)}</p>;
  const now = Math.max(cutPrice(price, num(pct)), price - (max ?? price));
  return <p className="box">{name && `${name}: `}{tx(`งาน ${baht(price)} ลูกค้าจ่าย ${baht(now)} คุณได้ ${baht(now - feeOn(now, fee))}`, `A work of ${baht(price)}: the buyer pays ${baht(now)}, you get ${baht(now - feeOn(now, fee))}`)}</p>;
};

/** What the artist picks first. The two for shipping are one kind in the database. */
const KINDS = [["pct", "% off", "ลดเป็น %", "A percentage"], ["amount", "฿ off", "ซื้อครบ ลดเป็นบาท", "An amount, from a total"], ["free", "Free shipping", "คุณออกค่าส่งให้", "You pay the shipping"], ["ship", "Shipping discount", "ช่วยออกค่าส่งบางส่วน", "You pay a part of it"]] as const;
type Kind = (typeof KINDS)[number][0];

function CodeForm({ c, works, onClose }: { c: Row; works: Row[]; onClose: () => void }) {
  const fee = useFee();
  const { m, me, act } = useApp();
  const money = (n?: number) => (n ? String(n / 100) : "");
  const start = { kind: (c.code && kindOf(c) === "ship" && !c.off_satang ? "free" : c.code ? kindOf(c) : "pct") as Kind, code: c.code ?? "", pct: String(c.pct ?? 10), off: money(c.off_satang), max: money(c.max_satang), min: money(c.min_satang), work: c.listing_id ?? "", shown: c.shown ?? true, uses: c.uses ? String(c.uses) : "", days: "30" };
  const [f, setF] = useState(start);
  const [tried, setTried] = useState(false);
  const on = (k: "code" | "off" | "max" | "min" | "work" | "uses" | "days") => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const ship = f.kind === "free" || f.kind === "ship";
  const sum = (v: string) => (v.trim() ? toSatang(v) : 0);
  const off = sum(f.off), min = sum(f.min), least = Math.ceil(off / 700) * 1000;
  // A name to start with: the shop's, then what it does.
  const shop = String(useRows("shop", [me])?.[0]?.name ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  const idea = `${shop || "SHOP"}${f.kind === "pct" ? f.pct : f.kind === "free" ? "FREE" : f.kind === "ship" ? `SHIP${Math.round(off / 100) || ""}` : `OFF${Math.round(off / 100) || ""}`}`;
  const code = f.code.replace(/\s/g, "").toUpperCase() || idea;
  const price = works.find((l) => l.id === f.work)?.price_satang ?? 100000;
  const row = { kind: ship ? "ship" : f.kind, pct: num(f.pct), off_satang: f.kind === "amount" || f.kind === "ship" ? off : null, max_satang: f.kind === "pct" && sum(f.max) ? sum(f.max) : null, min_satang: min, title: ship ? undefined : works.find((l) => l.id === f.work)?.title, code, ends_at: new Date(Date.now() + num(f.days) * 864e5).toISOString() } as unknown as Row;
  const bad = { code: !/^[A-Z0-9]{3,20}$/.test(code), pct: f.kind === "pct" && !okPct(f.pct), off: (f.kind === "amount" || f.kind === "ship") && !(off > 0), min: f.kind === "amount" && off > 0 && min < least };
  return (
    <Sheet title={c.code ? `Edit ${c.code}` : "New coupon"} info="discounts" dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={onClose}>
      {!c.code && <div className="roles two-up kinds" role="group" aria-label="Kind">{KINDS.map(([k, name, th, en]) => <button type="button" key={k} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}><b>{name}</b><small>{tx(th, en)}</small></button>)}</div>}
      <ul className="tickets">{bad.pct || bad.off ? <li className="ticket blank"><span className="stub" aria-hidden="true"><Icon name="tag" /></span><div><small>{tx("ใส่ส่วนลด แล้วดูตัวอย่างตรงนี้", "Say how much, and it shows here")}</small></div></li> : <Ticket c={row} code />}</ul>
      {f.kind === "pct" && <Pct value={f.pct} onChange={(pct) => setF({ ...f, pct })} />}
      {(f.kind === "amount" || f.kind === "ship") && <Field label={f.kind === "ship" ? "Off the shipping (THB)" : "Discount (THB)"} bad={tried && bad.off && tx("ใส่จำนวนเงิน", "Add an amount")}><input inputMode="numeric" value={f.off} placeholder={f.kind === "ship" ? "40" : "100"} onChange={on("off")} /></Field>}
      <div className="form-2">
        <Field label="From (THB)" hint={f.kind === "amount" ? (off > 0 ? tx(`อย่างน้อย ${baht(least)}`, `At least ${baht(least)}`) : undefined) : tx("ว่าง = ไม่มีขั้นต่ำ", "Empty = any total")} bad={(tried || !!f.min) && bad.min && tx(`อย่างน้อย ${baht(least)} คุณจะได้ไม่ขาดทุน`, `At least ${baht(least)}, so you don't lose`)}><input inputMode="decimal" value={f.min} onChange={on("min")} /></Field>
        {f.kind === "pct" && <Field label="At most (THB)" hint={tx("ว่าง = ไม่จำกัด", "Empty = no limit")}><input inputMode="numeric" value={f.max} onChange={on("max")} /></Field>}
        <Field label="How many people" hint={tx("ว่าง = ไม่จำกัด คนละครั้ง", "Empty = no limit. Once each")}><input inputMode="numeric" value={f.uses} onChange={on("uses")} /></Field>
        <Field label="Ends in"><select value={f.days} onChange={on("days")}>{[["3", "3 days"], ["7", "7 days"], ["14", "14 days"], ["30", "30 days"], ["90", "90 days"], ["365", "1 year"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      </div>
      {!ship && <Field label="For"><select value={f.work} onChange={on("work")}><option value="">Every work</option>{works.filter((l) => l.status !== "removed").map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></Field>}
      {!c.code && <Field label="Code" hint={tx("ว่าง = ใช้ชื่อที่เราตั้งให้", "Empty = our suggestion")} bad={!!f.code && bad.code && tx("อังกฤษหรือตัวเลข 3–20 ตัว", "3 to 20 letters or numbers")}><input value={f.code} maxLength={20} onChange={on("code")} placeholder={idea} autoComplete="off" autoCapitalize="characters" /></Field>}
      <label className="check"><input type="checkbox" checked={f.shown} onChange={(e) => setF({ ...f, shown: e.target.checked })} />Show it on my shop and works</label>
      {f.kind === "pct" ? <Sum price={price} pct={f.pct} max={row.max_satang} /> : <p className="box">{f.kind === "free" ? tx("ค่าส่งของออเดอร์นี้คุณเป็นคนออก เช่น ค่าส่ง ฿80 ลูกค้าจ่าย ฿0", "You pay the shipping: ฿80 of shipping costs the buyer ฿0")
        : f.kind === "ship" ? tx("คุณออกส่วนที่ลด ที่เหลือลูกค้าจ่าย", "You pay what comes off, the buyer pays the rest")
        : !bad.off && !bad.min ? tx(`ซื้อ ${baht(min)} ลูกค้าจ่าย ${baht(min - off)} คุณได้ ${baht(min - off - feeOn(min - off, fee))}`, `An order of ${baht(min)}: the buyer pays ${baht(min - off)}, you get ${baht(min - off - feeOn(min - off, fee))}`) : tx("คุณเป็นคนออกส่วนลด", "The discount is yours to pay")}</p>}
      <div className="acts"><BackBtn /><Btn onClick={async () => {
        setTried(true);
        if (Object.values(bad).some(Boolean)) return act(async () => { throw new Error(bad.pct ? "code_pct" : bad.min ? "code_low_minimum" : "missing_fields"); });
        if (await act(() => m.call(me, "shop_code_save", { code, kind: row.kind, pct: row.kind === "pct" ? row.pct : null, off_satang: row.off_satang, max_satang: row.max_satang, min_satang: min, listing_id: ship ? null : f.work || null, shown: f.shown, uses: f.uses.trim() ? num(f.uses) : null, days: num(f.days) }, !!c.code), tx("บันทึกแล้ว", "Saved"))) onClose();
      }}>Save</Btn></div>
    </Sheet>
  );
}

function SendForm({ l, onClose }: { l: Row; onClose: () => void }) {
  const { m, me, act, toast } = useApp();
  const [pct, setPct] = useState("10");
  const [days, setDays] = useState("7");
  return (
    <Sheet title={`Send to ${l.likes} ${l.likes > 1 ? "people" : "person"}`} sub={l.title} info="discounts" onClose={onClose}>
      <Pct value={pct} onChange={setPct} />
      <Sum price={l.price_satang} pct={pct} />
      <Field label="Good for"><select value={days} onChange={(e) => setDays(e.target.value)}>{["3", "7", "14", "30"].map((d) => <option key={d} value={d}>{d} days</option>)}</select></Field>
      <p className="th">{tx("ส่งแล้วแก้ไม่ได้ ส่งได้สัปดาห์ละครั้งต่องาน คุณเห็นแค่จำนวนคน", "It can't be taken back. Once a week for each work. You see how many, never who")}</p>
      <div className="acts"><BackBtn /><Btn disabled={!okPct(pct)} onClick={async () => { let n = 0; if (await act(async () => { n = await m.call(me, "shop_code_send", l.id, num(pct), num(days)); })) { toast(tx(`ส่งให้ ${n} คนแล้ว`, `Sent to ${n}`)); onClose(); } }}>Send</Btn></div>
    </Sheet>
  );
}
