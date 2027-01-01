import { useState } from "react";
import type { Row } from "./market";
import { PhotoInput } from "./photos";
import { CATEGORIES } from "./specs";
import { Ask, Btn, Card, Field, Sheet, useApp, useRows } from "./ui";
import { tx } from "./words";

const MOST = 8;

/** Back office › Slides: what the top of the shop shows. */
export function SlidesAdmin() {
  const { m, me, act } = useApp();
  const rows = useRows("slides");
  const works = useRows("shopWindow"), sets = useRows("sets");
  const [edit, setEdit] = useState<Row | null>(null);
  if (!rows || !works || !sets) return null;
  const leads = (link: string) => (link ? targets(works, sets).find(([k]) => k === link)?.[1] ?? tx("ไม่มีแล้ว เลือกใหม่", "Gone. Pick another") : tx("ไม่ไปไหน", "Nowhere"));
  return (
    <Card title="Slides" side={<Btn disabled={rows.length >= MOST} onClick={() => setEdit({})}>Add a slide</Btn>}>
      <p className="th">{tx(`แสดงบนสุดของหน้า Marketplace เรียงตามนี้ ได้ถึง ${MOST} ภาพ`, `At the top of the Marketplace, in this order. ${MOST} at most`)}</p>
      {rows.map((s, i) => (
        <div className="slide-own" key={s.id} data-off={s.shown ? undefined : ""}>
          <img src={s.image} alt="" />
          <div><b>{s.title}</b><small>{s.line}</small><small>{leads(s.link)}</small></div>
          <div className="acts">
            {i > 0 && <Btn kind="line" onClick={() => act(() => m.call(me, "slide_up", s.id))}>Move up</Btn>}
            <Btn kind="line" onClick={() => act(() => m.call(me, "slide_show", s.id, !s.shown))}>{s.shown ? "Hide" : "Show"}</Btn>
            <Btn kind="line" onClick={() => setEdit(s)}>Edit</Btn>
            <Ask label="Delete" title={`Delete ${s.title}?`} run={() => m.call(me, "slide_remove", s.id)} done={tx("ลบแล้ว", "Deleted")} />
          </div>
        </div>
      ))}
      {!rows.length && <p className="th">{tx("ยังไม่มีสไลด์ หน้าร้านจะเริ่มที่รายการสินค้า", "No slides. The shop starts with the works")}</p>}
      {edit && <Editor s={edit} leads={targets(works, sets)} onClose={() => setEdit(null)} />}
    </Card>
  );
}

const targets = (works: Row[], sets: Row[]): [string, string][] => [
  ...sets.map((s) => [`/market?set=${s.id}`, `Set · ${s.title}`] as [string, string]),
  ...CATEGORIES.filter((c) => works.some((l) => l.category === c.key)).map((c) => [`/market?cat=${c.key}`, `Category · ${c.label}`] as [string, string]),
  ...[...new Map(works.map((l) => [l.shop_id, l.shop])).entries()].map(([id, name]) => [`/market/shop/${id}`, `Shop · ${name}`] as [string, string]),
  ...works.map((l) => [`/market/work/${l.id}`, `Work · ${l.title}`] as [string, string]),
];

function Editor({ s, leads, onClose }: { s: Row; leads: [string, string][]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [title, setTitle] = useState<string>(s.title ?? "");
  const [line, setLine] = useState<string>(s.line ?? "");
  const [pic, setPic] = useState<string[]>(s.image ? [s.image] : []);
  const [link, setLink] = useState<string>(s.link ?? "");
  const dirty = title !== (s.title ?? "") || line !== (s.line ?? "") || link !== (s.link ?? "") || pic[0] !== s.image;
  return (
    <Sheet title={s.id ? "Edit slide" : "New slide"} onClose={onClose} dirty={dirty}>
      {pic[0] && <div className="slide-look"><img src={pic[0]} alt="" /><span><b>{title || "Title"}</b>{line && <small>{line}</small>}</span></div>}
      <PhotoInput label="Picture" max={1} value={pic} onChange={setPic} />
      <p className="th">{tx("ภาพแนวนอน 16:9 กว้าง 1,200 px ขึ้นไป วางจุดเด่นไว้กลางภาพ", "Wide, 16:9, 1,200 px or more. Keep what matters in the middle")}</p>
      <Field label="Title"><input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Small line"><input value={line} maxLength={80} onChange={(e) => setLine(e.target.value)} /></Field>
      <Field label="Leads to"><select value={link} onChange={(e) => setLink(e.target.value)}>
        <option value="">Nowhere</option>{link && !leads.some(([k]) => k === link) && <option value={link}>Gone. Pick another</option>}
        {leads.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select></Field>
      <div className="acts"><Btn disabled={!title.trim() || !pic[0]} onClick={async () => { if (await act(() => m.call(me, "slide_save", s.id ?? null, title, line, pic[0], link), tx("บันทึกแล้ว", "Saved"))) onClose(); }}>Save</Btn></div>
    </Sheet>
  );
}
