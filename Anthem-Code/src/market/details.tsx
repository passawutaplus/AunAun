import { useState, type ReactNode } from "react";
import type { Topic } from "./guide";
import { Card, Icon, KV, useApp } from "./ui";
import { asked, categoryOf, filled, plain, SHEETS, told, wrong, type Category, type Spec, type Specs } from "./specs";
import { tx } from "./words";
import type { Row } from "./market";

const OTHER = "\u0000other";

/** The questions of one category. `kept` = facts somebody already bought: they stay as they are. */
export function SpecForm({ c, value, onChange, tried, kept = {}, sized }: { c: Category; value: Specs; onChange: (s: Specs) => void; tried: boolean; kept?: Specs; /** The size comes from the options. */ sized?: boolean }) {
  const list = asked(c, value);
  // What a buyer must know first; the rest is folded.
  const first = list.filter((x) => x.need), rest = list.filter((x) => !x.need);
  const done = rest.filter((x) => filled(x, value)).length;
  const wrongNow = (x: Spec) => (tried || (x.type !== "size" && filled(x, value))) && wrong(x, value, c.deep);
  const set = (more: Specs) => onChange({ ...value, ...more });
  const one = (x: Spec) => sized && x.type === "size" ? <p className="box wide" key={x.key}>{tx("ขนาดมาจากตัวเลือก แต่ละแบบมีเซนติเมตรของตัวเอง", "The size comes from your options, each with its own centimetres")}</p>
    : <One key={x.key} x={x} c={c} value={value} set={set} bad={wrongNow(x)} locked={x.type === "size" ? "w" in kept : x.key in kept} />;
  return (
    <div className="specs">
      <div className="two-up">{first.map(one)}</div>
      {!!rest.length && <details open={!first.length || rest.some(wrongNow) || undefined}><summary><b>More details</b><small>{done} / {rest.length} · {tx("ไม่บังคับ แต่ลูกค้าถามบ่อย", "Optional, but buyers often ask")}</small><Icon name="down" /></summary><div className="two-up">{rest.map(one)}</div></details>}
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

/** One row that opens. The line beside its name says what is inside. */
const Fold = ({ title, say, open, children }: { title: string; say?: ReactNode; open?: boolean; children: ReactNode }) => (
  <details className="fold" open={open}><summary><b>{title}</b><small>{say}</small><Icon name="down" /></summary><div>{children}</div></details>
);

/** What the artist said about the work, on its page. What they left out can be asked in one tap. */
export function Facts({ l, onAsk, type, more, buying, artist, foot }: { l: Row; onAsk?: (what: string) => void; type: string; more: [string, ReactNode, Topic?][]; buying: [string, ReactNode, Topic?][]; artist?: ReactNode; foot?: ReactNode }) {
  const { me } = useApp();
  // There is room for the details on a wide screen; a phone starts with them folded.
  const [wide] = useState(() => matchMedia("(min-width: 701px)").matches);
  const c = categoryOf(l.category);
  const s = (l.specs ?? {}) as Specs;
  const have = !c ? [] : asked(c, s).filter((x) => filled(x, s));
  const gaps = !c ? [] : asked(c, s).filter((x) => !filled(x, s) && !["subject", "care", "made_in", "printer", "isbn", "condition"].includes(x.key));
  const chart = typeof s.size_chart === "string" ? sizeRows(s.size_chart) : [];
  return (
    <div className="folds">
      <Fold title="Details" say={type} open={wide}>
        <KV rows={[["Type", type], ...have.filter((x) => x.key !== "size_chart" || !chart.length).map((x) => [x.label, told(x, s)] as [string, string]), ...more]} />
        {chart.length > 0 && <><span className="lab">Size guide</span>
          <table className="months chart"><thead><tr><th>Size</th><th>{tx("กว้าง", "Width")}</th><th>{tx("ยาว", "Length")}</th></tr></thead><tbody>{chart.map(([n, w, h]) => <tr key={n}><td>{n}</td><td>{w} cm</td><td>{h} cm</td></tr>)}</tbody></table></>}
        {onAsk && l.shop_id !== me && gaps.length > 0 && <div className="gaps"><small>{tx("อยากรู้เพิ่ม กดถามศิลปินได้", "Want to know more? Tap to ask the artist")}</small><div className="chips small">{gaps.slice(0, 4).map((x) => <button type="button" key={x.key} onClick={() => onAsk(tx(x.th, x.label))}>{tx(x.th, x.label)}</button>)}</div></div>}
      </Fold>
      <Fold title="Delivery & payment" say={buying.map(([k, v]) => (k === "Payment" ? v : null)).find(Boolean)}><KV rows={buying} /></Fold>
      {(artist || foot) && <Fold title="Artist" say={l.shop}>{artist}{foot}</Fold>}
    </div>
  );
}

/** "S 48×66, M 51×69" as rows. Anything written another way stays as it was typed. */
export const sizeRows = (t: string): [string, string, string][] => {
  const rows = t.split(/[,\n;]+/).filter((x) => x.trim()).map((x) => x.trim().match(/^(.+?)\s*:?\s+(\d+(?:\.\d+)?)\s*[×x*]\s*(\d+(?:\.\d+)?)$/i));
  return rows.every(Boolean) ? rows.map((m) => [m![1], m![2], m![3]]) : [];
};
