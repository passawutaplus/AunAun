import { useEffect, useState } from "react";
import { percentOff, Ticket, useDeals, wasPrice } from "./deals";
import { ALL, find } from "./find";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { shrink } from "./photos";
import { PickWorks } from "./storefront";
import { Ask, Btn, errorText, Icon, Sheet, useApp, useRows, Wait } from "./ui";
import { baht, tx } from "./words";

type Tab = "works" | "codes" | "replies" | "photo" | "offer";
const TABS: [Tab, string, string][] = [["works", "Works", "image"], ["codes", "Coupons", "tag"], ["replies", "Replies", "chat"], ["photo", "Photo", "camera"], ["offer", "Offer", "card"]];
const MOST = 6;

/** Behind the one + of a conversation: everything that can be sent besides words. A buyer sends works and photos. */
export function SendSheet({ buyer, shop, side, onText, onPhoto, onOffer, onClose }: { buyer: string; shop: string; side: "buyer" | "shop"; onText: (t: string) => void; onPhoto: (src: string) => void; onOffer: () => void; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [tab, setTab] = useState<Tab>("works");
  const tabs = TABS.filter(([k]) => side === "shop" || k === "works" || k === "photo");
  const send = async (card: Row) => { if (await act(() => m.call(me, "card_send", buyer, shop, card))) onClose(); };
  return (
    <Sheet title="Send" look="wide" onClose={onClose}>
      <div className="send-tabs" data-n={tabs.length} role="tablist" aria-label="What to send" onKeyDown={(e) => { const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (by) ((by > 0 ? document.activeElement?.nextElementSibling : document.activeElement?.previousElementSibling) as HTMLElement | null)?.focus(); }}>{tabs.map(([k, name, icon]) => k === "photo" ? <label key={k}><i><Icon name={icon} /></i>{name}<input type="file" accept="image/*" aria-label="Add a photo" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void act(async () => onPhoto(await shrink(file))); }} /></label> : <button type="button" role="tab" key={k} aria-selected={tab === k} onClick={() => (k === "offer" ? onOffer() : setTab(k))}><i><Icon name={icon} /></i>{name}</button>)}</div>
      <div className="send-body" role="tabpanel" aria-label={tabs.find((t) => t[0] === tab)?.[1]}>
        {tab === "works" ? <Works shop={shop} onSend={(works) => send({ kind: "works", works })} onPost={side === "shop" ? (id) => send({ kind: "post", id }) : undefined} />
          : tab === "codes" ? <Coupons onSend={(code) => send({ kind: "code", code })} />
          : <Replies onPick={onText} />}
      </div>
    </Sheet>
  );
}

/** `onPost` = the shop may also send a post from its profile: one more filter here. */
function Works({ shop, onSend, onPost }: { shop: string; onSend: (ids: string[]) => Promise<void>; onPost?: (id: string) => Promise<void> }) {
  const works = useRows("worksOfShop", [shop]), cats = useRows("shopCats", [shop]) ?? [], deals = useDeals();
  const [on, setOn] = useState<string[]>([]), [words, setWords] = useState(""), [cat, setCat] = useState("");
  if (!works) return <Wait />;
  if (!works.length && !onPost) return <p className="th">{tx("ยังไม่มีงานขาย", "Nothing on sale yet")}</p>;
  const some = works.some((l) => deals?.has(l.id)), within = cat === "deals" ? works.filter((l) => deals?.has(l.id)) : cat ? works.filter((l) => cats.find((c) => c.id === cat)?.works.includes(l.id)) : works;
  const chips: [string, string][] = [["", "All"], ...(onPost ? [["posts", "Posts"] as [string, string]] : []), ...(some ? [["deals", "Hot deals"] as [string, string]] : []), ...cats.filter((c) => c.works.length).map((c) => [c.id, c.title] as [string, string])];
  const row = chips.length > 1 && <div className="chips slide">{chips.map(([k, name]) => <button type="button" key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>{name}</button>)}</div>;
  if (cat === "posts" && onPost) return <>{row}<Posts onSend={onPost} /></>;
  if (!works.length) return <>{row}<p className="th">{tx("ยังไม่มีงานขาย", "Nothing on sale yet")}</p></>;
  return (
    <>
      {row}
      {works.length > 8 && <input type="search" className="set-find" aria-label="Search works" placeholder="Search" value={words} onChange={(e) => setWords(e.target.value)} />}
      <PickWorks works={find(within, { ...ALL, words, sold: true }).shown} on={on} onChange={setOn} most={MOST} />
      <div className="acts end"><Btn disabled={!on.length} onClick={() => onSend(on)}>{on.length ? `Send ${on.length} ${on.length > 1 ? "works" : "work"}` : tx("เลือกงาน", "Choose works")}</Btn></div>
    </>
  );
}

function Posts({ onSend }: { onSend: (id: string) => Promise<void> }) {
  const { m, me, go } = useApp();
  const [rows, setRows] = useState<Row[] | null>(null), [wrong, setWrong] = useState<unknown>(null), [on, setOn] = useState("");
  useEffect(() => { let live = true; m.posts(me).then((r) => live && setRows(r), (e) => live && setWrong(e)); return () => void (live = false); }, [m, me]);
  if (wrong) return <div className="send-none"><p>{wrong instanceof Error && wrong.message === "profile_first" ? tx("ผูกโปรไฟล์ SAMECOR ก่อน แล้วเลือกส่งผลงานได้", "Connect your SAMECOR profile, then your posts are here") : errorText(wrong)}</p>{wrong instanceof Error && wrong.message === "profile_first" && <Btn onClick={() => go(`${MARKET_LINKS.studio}/settings/profile`)}>Connect</Btn>}</div>;
  if (!rows) return <Wait />;
  if (!rows.length) return <p className="th">{tx("ยังไม่มีผลงานในโปรไฟล์", "No posts on your profile yet")}</p>;
  return (
    <>
      <div className="set-pick" role="group" aria-label="Posts">{rows.map((p) => <button type="button" key={p.id} aria-pressed={on === p.id} onClick={() => setOn(on === p.id ? "" : p.id)}><span>{p.image ? <img src={p.image} alt="" loading="lazy" /> : <b className="no-pic"><Icon name="image" /></b>}{on === p.id && <i><Icon name="check" /></i>}</span><small>{p.title || "Untitled"}</small></button>)}</div>
      <div className="acts end"><Btn disabled={!on} onClick={() => onSend(on)}>Send post</Btn></div>
    </>
  );
}

function Coupons({ onSend }: { onSend: (code: string) => Promise<void> }) {
  const { me, go } = useApp();
  const rows = useRows("shopCodes", [me])?.filter((c) => c.active && !c.ended && !c.likers && !(c.uses && c.used >= c.uses));
  if (!rows) return <Wait />;
  return (
    <>
      <ul className="tickets cols">{rows.map((c) => <Ticket key={c.code} c={c} code more={c.shown ? undefined : tx("เฉพาะคนที่คุณส่งให้", "Only for who you send it to")}><Btn label={`Send ${c.code}`} onClick={() => onSend(c.code)}>Send</Btn></Ticket>)}</ul>
      {!rows.length && <p className="th">{tx("ยังไม่มีคูปองที่ใช้ได้", "No coupon to send")}</p>}
      <div className="acts"><Btn kind="line" onClick={() => go(`${MARKET_LINKS.studio}/discounts`)}>New coupon</Btn></div>
    </>
  );
}

/** What a shop starts with, until it writes its own. */
const FIRST: [string, string][] = [["ขอบคุณที่ทักมานะ มีอะไรให้ช่วยบอกได้เลย", "Thanks for writing. How can I help?"], ["มีของพร้อมส่ง ส่งภายใน 3 วันทำการ", "In stock. It ships within 3 business days"], ["แพ็กกันกระแทกทุกชิ้น มีเลขพัสดุให้", "Every piece is packed safely and has a tracking number"], ["ส่งพัสดุแล้วนะ ได้ของแล้วบอกกันด้วย", "Your parcel is on its way. Tell me when it's there"]];
function Replies({ onPick }: { onPick: (t: string) => void }) {
  const { m, me, act } = useApp();
  const rows = useRows("replies");
  const [text, setText] = useState(""), [edit, setEdit] = useState(false), [at, setAt] = useState(-1), [hi, setHi] = useState<string | null>(null);
  if (!rows) return <Wait />;
  const list: string[] = rows[0]?.replies?.length ? rows[0].replies : FIRST.map(([th, en]) => tx(th, en)), hello: string = rows[0]?.hello ?? "";
  const save = (next: string[]) => act(() => m.call(me, "replies_save", next));
  return (
    <>
      <ul className="replies">{list.map((r, i) => <li key={`${i}${r}`}><button type="button" aria-pressed={edit ? at === i : undefined} onClick={() => { if (!edit) return onPick(r); setAt(i); setText(r); }}>{r}</button>{edit && <Ask link label="Delete" title={tx("ลบข้อความนี้", "Delete this reply?")} sub={r} ok="Delete" run={async () => { await m.call(me, "replies_save", list.filter((_, j) => j !== i)); setAt(-1); setText(""); }} />}</li>)}</ul>
      {edit && <form className="reply-new" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await save(at < 0 ? [...list, text.trim()] : list.map((r, i) => (i === at ? text.trim() : r))))) { setText(""); setAt(-1); } }}><input aria-label={at < 0 ? "New reply" : "Change reply"} maxLength={300} value={text} placeholder={tx("ข้อความใหม่", "A new reply")} onChange={(e) => setText(e.target.value)} /><Btn type="submit" disabled={!text.trim() || (at < 0 && list.length >= 12)}>{at < 0 ? "Add" : "Save"}</Btn></form>}
      {edit && <form className="reply-first" onSubmit={async (e) => { e.preventDefault(); if (await act(() => m.call(me, "hello_save", hi ?? hello), tx("บันทึกแล้ว", "Saved"))) setHi(null); }}><label><span className="lab">First answer</span><small>{tx("ส่งเองเมื่อลูกค้าทักมาวันแรก ว่าง = ไม่ส่ง", "Sent by itself when a buyer writes. Empty = off")}</small><input maxLength={300} value={hi ?? hello} placeholder={tx("เช่น ขอบคุณที่ทักมา เดี๋ยวตอบกลับนะ", "Thanks for writing. I answer soon")} onChange={(e) => setHi(e.target.value)} /></label><Btn type="submit" kind="line" disabled={hi == null || hi === hello}>Save</Btn></form>}
      <div className="acts"><Btn kind="line" onClick={() => { setEdit(!edit); setAt(-1); setText(""); }}>{edit ? "Done" : "Edit replies"}</Btn></div>
    </>
  );
}

/** A card in the conversation. `works` = the shop's works on sale now, `codes` = its coupons as they are today. */
export function ChatCard({ r, side, works, codes }: { r: Row; side: "buyer" | "shop"; works: Row[] | null; codes: Row[] | null }) {
  const { m, me, act, go } = useApp();
  const deals = useDeals();
  const c = r.card as Row;
  if (c.kind === "works") {
    const all = c.works as { id: string; title: string }[];
    return (
      <div className={all.length > 1 ? "mch-works" : "mch-works one"}>{all.map((x) => {
        const l = works?.find((w) => w.id === x.id), d = l && deals?.get(l.id);
        return (
          <button type="button" key={x.id} disabled={!l} onClick={() => go(`${MARKET_LINKS.shop}/work/${x.id}`)}>
            {l ? <img src={l.image} alt="" /> : <span className="no-pic" />}<span><b>{x.title}</b><small>{l ? <>{d && <><s>{baht(wasPrice(d, l))}</s> </>}{baht(l.price_satang)}{d && <em>{percentOff(d)}</em>}</> : works ? tx("ไม่ได้ขายแล้ว", "No longer on sale") : ""}</small></span>
          </button>
        );
      })}</div>
    );
  }
  if (c.kind === "code") {
    const k = codes?.find((x) => x.code === c.code);
    return (
      <ul className="tickets mch-code">{k ? <Ticket c={k} code off={!k.open}>{side === "shop" ? undefined : k.open && k.used ? <span className="got"><Icon name="check" />Collected</span> : k.open ? <Btn label={`Collect ${k.code}`} onClick={() => act(() => m.call(me, "shop_code_keep", k.code), tx("เก็บแล้ว ใช้ให้ในตะกร้า", "Collected. It works in your cart"))}>Collect</Btn> : <span className="tag">Ended</span>}</Ticket>
        : <li className="ticket blank"><span className="stub" aria-hidden="true"><Icon name="tag" /></span><div><b>{c.code}</b></div></li>}</ul>
    );
  }
  return <button type="button" className="mch-work" onClick={() => go(`/showcase/${c.id}`)}>{c.image ? <img src={c.image} alt="" /> : null}<small>Post</small><b>{c.title}</b></button>;
}
