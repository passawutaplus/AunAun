import { useState } from "react";
import { Btn, Card, Empty, Icon, useApp, useRows } from "./ui";
import { tx } from "./words";

/** My Store › Numbers: how each work does. How many, never who. */
export function Numbers() {
  const { go } = useApp();
  const [days, setDays] = useState(30);
  const rows = useRows("numbers", [days]);
  if (!rows) return null;
  if (!rows.length) return <Empty text={tx("ลงงานชิ้นแรก แล้วตัวเลขจะเริ่มนับ", "Add your first work and the counting starts")} action={<Btn onClick={() => go("works?new")}>Add a work</Btn>} />;
  const sum = (k: string) => rows.reduce((n, r) => n + r[k], 0);
  const was = sum("viewed_before"), seen = sum("viewed");
  const change = was >= 10 ? Math.round(((seen - was) / was) * 100) : null;
  const tiles: [string, number, string?][] = [["Views", seen, change === null ? undefined : `${change > 0 ? "+" : ""}${change}%`], ["Likes", sum("liked")], ["In carts now", sum("carts")], ["Sold", sum("bought")], ["Waiting", sum("waiting")]];
  return (
    <div className="stack">
      <section className="card tiles five">{tiles.map(([l, n, more]) => <div key={l} className={n ? "" : "none"}><b>{n.toLocaleString("en")}</b><small>{l}{more && <em>{more}</em>}</small></div>)}</section>
      <Card title="By work" info="numbers" side={<div className="chips" role="group" aria-label="How long">{[7, 30, 90].map((d) => <button type="button" key={d} aria-pressed={d === days} onClick={() => setDays(d)}>{d} days</button>)}</div>}>
        <table className="numbers">
          <thead><tr><th scope="col">Work</th><th scope="col">Views</th><th scope="col">Likes</th><th scope="col">In carts</th><th scope="col">Sold</th><th scope="col">Waiting</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <th scope="row"><button type="button" onClick={() => go(`/market/work/${r.id}`)}><img src={r.image} alt="" /><span>{r.title}{r.status === "hidden" && <small>Hidden</small>}</span></button></th>
              {[["Views", r.viewed], ["Likes", r.liked], ["In carts", r.carts], ["Sold", r.bought], ["Waiting", r.waiting]].map(([l, n]) => <td key={l} data-label={l} className={n ? undefined : "none"}>{n}</td>)}
            </tr>
          ))}</tbody>
        </table>
        {sum("waiting") > 0 && <p className="note-i"><Icon name="bell" />{tx("เติมของเมื่อไร คนที่รออยู่ได้รับแจ้งทันที", "Add stock and everyone who waits is told at once")}</p>}
      </Card>
    </div>
  );
}
