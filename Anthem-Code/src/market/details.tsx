import { useState } from "react";
import { Card, KV, useApp } from "./ui";
import { asked, categoryOf, filled, plain, SHEETS, told, wrong, type Category, type Spec, type Specs } from "./specs";
import { tx } from "./words";
import type { Row } from "./market";

const OTHER = "\u0000other";

/** The questions of one category. `kept` = facts somebody already bought: they stay as they are. */
export function SpecForm({ c, value, onChange, tried, kept = {}, sized }: { c: Category; value: Specs; onChange: (s: Specs) => void; tried: boolean; kept?: Specs; /** The size comes from the options. */ sized?: boolean }) {
  const list = asked(c, value);
  const done = list.filter((x) => filled(x, value) && !wrong(x, value, c.deep)).length;
  const set = (more: Specs) => onChange({ ...value, ...more });
  return (
    <div className="specs">
      <div className="spec-head"><span className="lab">Details</span><small>{done} / {list.length}</small></div>
      <div className="meter" role="progressbar" aria-label="Details filled in" aria-valuenow={done} aria-valuemin={0} aria-valuemax={list.length}><i style={{ width: `${(done / list.length) * 100}%` }} /></div>
      <p className="th">{done === list.length ? tx("กรอกครบทุกช่องแล้ว", "Every field is filled in") : tx("ยิ่งครบ ลูกค้ายิ่งกล้าซื้อ มี * ต้องกรอก", "The more you fill in, the surer buyers are. * is needed")}</p>
      <div className="two-up">{list.map((x) => sized && x.type === "size" ? <p className="box wide" key={x.key}>{tx("ขนาดมาจากตัวเลือก แต่ละแบบมีเซนติเมตรของตัวเอง", "The size comes from your options, each with its own centimetres")}</p> : <One key={x.key} x={x} c={c} value={value} set={set} bad={(tried || (x.type !== "size" && filled(x, value))) && wrong(x, value, c.deep)} locked={x.type === "size" ? "w" in kept : x.key in kept} />)}</div>
    </div>
  );
}

function One({ x, c, value, set, bad, locked }: { x: Spec; c: Category; value: Specs; set: (s: Specs) => void; bad: string | false; locked: boolean }) {
  const v = value[x.key];
  const known = x.options?.some(([o]) => o === v);
  const [typing, setTyping] = useState(false);
  const other = x.type === "pick" && !x.only && (typing || (!!v && !known));
  const name = <span className="lab">{x.label}{x.need && " *"}{tx(x.th, "") && x.th !== x.label && <em>{x.th}</em>}</span>;
  const hint = bad ? <small role="alert">{bad}</small> : x.hint && <small>{tx(x.hint[0], x.hint[1])}</small>;
  const say = ([en, th]: [string, string]) => (th ? tx(`${en} · ${th}`, en) : en);
  const wide = x.type === "size" || x.type === "many" || x.type === "text";
  const box = `field${bad ? " bad" : ""}${wide ? " wide" : ""}`;
  if (x.type === "size") return (
    <div className={box} role="group" aria-label={x.label}>
      {name}
      <div className="sizes">{(c.deep ? ["w", "h", "d"] : ["w", "h"]).map((k, i) => (
        <label key={k}><small>{[tx("กว้าง", "Width"), tx("สูง", "Height"), tx("ลึก", "Depth")][i]}</small><input inputMode="decimal" aria-label={["Width", "Height", "Depth"][i]} disabled={locked} value={String(value[k] ?? "")} onChange={(e) => set({ [k]: e.target.value })} onBlur={(e) => set({ [k]: plain(e.target.value) })} /></label>
      ))}<b>cm</b></div>
      {!locked && !c.deep && <div className="chips small">{SHEETS.map(([n, w, h]) => <button type="button" key={n} aria-pressed={Number(value.w) === w && Number(value.h) === h} onClick={() => set({ w, h })}>{n}</button>)}{!!value.w && !!value.h && value.w !== value.h && <button type="button" onClick={() => set({ w: value.h, h: value.w })}>{tx("สลับแนว", "Turn")}</button>}</div>}
      {hint}
    </div>
  );
  if (x.type === "many") {
    const picked = (v as string[] | undefined) ?? [];
    return <div className={box} role="group" aria-label={x.label}>{name}<div className="chips small">{x.options!.map((o) => <button type="button" key={o[0]} disabled={locked} aria-pressed={picked.includes(o[0])} onClick={() => set({ [x.key]: picked.includes(o[0]) ? picked.filter((p) => p !== o[0]) : [...picked, o[0]] })}>{say(o)}</button>)}</div>{hint}</div>;
  }
  return (
    <div className={box}>
      <label>{name}
        {x.type === "pick" ? <select aria-label={x.label} disabled={locked} value={other ? OTHER : String(v ?? "")} onChange={(e) => { setTyping(e.target.value === OTHER); set({ [x.key]: e.target.value === OTHER ? "" : e.target.value }); }}>
          <option value="">{tx("เลือก", "Choose")}</option>{x.options!.map((o) => <option key={o[0]} value={o[0]}>{say(o)}</option>)}{!x.only && <option value={OTHER}>{tx("อื่น ๆ พิมพ์เอง", "Other, type it")}</option>}
        </select>
          : x.type === "yes" ? <select aria-label={x.label} disabled={locked} value={v === undefined || v === "" ? "" : v ? "y" : "n"} onChange={(e) => set({ [x.key]: e.target.value ? e.target.value === "y" : "" })}><option value="">{tx("เลือก", "Choose")}</option><option value="y">{tx("ใช่", "Yes")}</option><option value="n">{tx("ไม่", "No")}</option></select>
          : x.type === "num" ? <span className="unit"><input inputMode="decimal" aria-label={x.label} disabled={locked} value={String(v ?? "")} onChange={(e) => set({ [x.key]: e.target.value })} onBlur={(e) => set({ [x.key]: plain(e.target.value, x) })} />{x.unit && <b>{x.unit}</b>}</span>
          : <input aria-label={x.label} maxLength={200} disabled={locked} value={String(v ?? "")} placeholder={x.example} onChange={(e) => set({ [x.key]: e.target.value })} />}
      </label>
      {other && <input className="more" aria-label={`${x.label}, other`} maxLength={80} disabled={locked} value={String(v ?? "")} onChange={(e) => set({ [x.key]: e.target.value })} autoFocus={typing} placeholder={tx("พิมพ์ที่นี่", "Type it here")} />}
      {hint}
    </div>
  );
}

/** What the artist said about the work, on its page. What they left out can be asked in one tap. */
export function Facts({ l, onAsk }: { l: Row; onAsk?: (what: string) => void }) {
  const { me } = useApp();
  const [all, setAll] = useState(false);
  const c = categoryOf(l.category);
  if (!c) return null;
  const s = (l.specs ?? {}) as Specs;
  const have = asked(c, s).filter((x) => filled(x, s));
  const gaps = asked(c, s).filter((x) => !filled(x, s) && !["subject", "care", "made_in", "printer", "isbn", "condition"].includes(x.key));
  const shown = all ? have : have.slice(0, 8);
  return (
    <Card title="About this work" sub={tx(c.th, c.label)}>
      <KV rows={shown.map((x) => [x.label, told(x, s)] as [string, string])} />
      {have.length > 8 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${have.length}`}</button>}
      {onAsk && l.shop_id !== me && gaps.length > 0 && <div className="gaps"><small>{tx("ศิลปินยังไม่ได้บอก กดเพื่อถาม", "Not said yet. Tap to ask")}</small><div className="chips small">{gaps.slice(0, 4).map((x) => <button type="button" key={x.key} onClick={() => onAsk(tx(x.th, x.label))}>{tx(x.th, x.label)}</button>)}</div></div>}
    </Card>
  );
}
