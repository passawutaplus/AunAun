import { useState } from "react";
import { find, ALL } from "./find";
import type { Row } from "./market";
import { Ask, BackBtn, Btn, Card, Field, Sheet, useApp, useRows } from "./ui";
import { tx } from "./words";

const MOST = 12;

/** Back office › Slides: works our team puts together. Buyers find them in the filters, and a slide can lead to one. */
export function SetsAdmin() {
  const { m, me, act, go } = useApp();
  const rows = useRows("sets"), works = useRows("shopWindow");
  const [edit, setEdit] = useState<Row | null>(null);
  if (!rows || !works) return null;
  return (
    <Card title="Sets" side={<Btn disabled={rows.length >= MOST} onClick={() => setEdit({})}>Add a set</Btn>}>
      <p className="th">{tx("งานที่ทีมเราเลือกรวมกัน อยู่ในตัวกรอง และให้สไลด์พาไปได้", "Works our team picks. They are in the filters, and a slide can lead to one")}</p>
      {rows.map((s) => {
        const own = works.filter((l) => s.works.includes(l.id));
        return (
          <div className="slide-own set-own" key={s.id} data-off={s.shown ? undefined : ""}>
            <span className="set-pics">{own.slice(0, 4).map((l) => <img key={l.id} src={l.image} alt="" />)}</span>
            <div><b>{s.title}</b><small>{s.line}</small><small>{own.length} works{own.length < s.works.length && ` · ${s.works.length - own.length} ${tx("ไม่ได้ขายแล้ว", "no longer on sale")}`}</small></div>
            <div className="acts">
              <Btn kind="line" onClick={() => go(`/market?set=${s.id}`)}>View</Btn>
              <Btn kind="line" onClick={() => act(() => m.call(me, "set_show", s.id, !s.shown))}>{s.shown ? "Hide" : "Show"}</Btn>
              <Btn kind="line" onClick={() => setEdit(s)}>Edit</Btn>
              <Ask label="Delete" title={`Delete ${s.title}?`} run={() => m.call(me, "set_remove", s.id)} done={tx("ลบแล้ว", "Deleted")} />
            </div>
          </div>
        );
      })}
      {!rows.length && <p className="th">{tx("ยังไม่มีชุด", "No sets yet")}</p>}
      {edit && <Editor s={edit} works={works} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function Editor({ s, works, onClose }: { s: Row; works: Row[]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [title, setTitle] = useState<string>(s.title ?? "");
  const [line, setLine] = useState<string>(s.line ?? "");
  const [on, setOn] = useState<string[]>(() => (s.works ?? []).filter((id: string) => works.some((l) => l.id === id)));
  const [words, setWords] = useState("");
  const shown = find(works, { ...ALL, words }).shown;
  const dirty = title !== (s.title ?? "") || line !== (s.line ?? "") || on.join() !== (s.works ?? []).join();
  return (
    <Sheet title={s.id ? "Edit set" : "New set"} look="wide" onClose={onClose} dirty={dirty}>
      <div className="form-2"><Field label="Title"><input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} /></Field><Field label="Small line"><input value={line} maxLength={80} onChange={(e) => setLine(e.target.value)} /></Field></div>
      <input type="search" className="set-find" aria-label="Search works" placeholder="Search works or artists" value={words} onChange={(e) => setWords(e.target.value)} />
      <div className="set-pick" role="group" aria-label="Works">{shown.map((l) => <button type="button" key={l.id} aria-pressed={on.includes(l.id)} onClick={() => setOn(on.includes(l.id) ? on.filter((x) => x !== l.id) : [...on, l.id])}><img src={l.image} alt="" loading="lazy" /><small>{l.title}</small></button>)}</div>
      <div className="acts end"><BackBtn /><Btn disabled={!title.trim() || !on.length || on.length > 60} onClick={async () => { if (await act(() => m.call(me, "set_save", s.id ?? null, title, line, on), tx("บันทึกแล้ว", "Saved"))) onClose(); }}>Save · {on.length} works</Btn></div>
    </Sheet>
  );
}
