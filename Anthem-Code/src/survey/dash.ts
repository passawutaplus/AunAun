import { ART } from "./art";
import { GIFT_ICON } from "./demo";
import { TYPES, type Persona } from "./persona";
import { FAN_YES, FEE_MAX_LINE, GIFT_YES, GOAL, NO_ART, OPEN_YES, OWN_NUMBER, SECTIONS, type Question } from "./questions";

/**
 * The results on the thank-you page, in sections with a chart that fits each question (owner 2026-12-31:
 * "แยกเป็นเซคชัน ... กราฟแท่ง กราฟวงกลม เส้น หลอด% ... ให้เหมือนเค้ามีส่วนร่วม"). Every chart marks the
 * person's own answer. public.survey_stats only returns choices picked by 3 people or more, so until then a
 * chart shows the person's own answer and how many more answers it needs.
 */

export type Stats = { total: number; questions: Record<string, { n: number; choices: Record<string, number> }> };
type Value = string | string[];

/** Every answer the results read. survey_stats takes at most 10 keys a call, so these go in two calls. */
export const DASH_KEYS = [
  ["type", "mk_fee_ok", "mk_fee_max", "mk_sell", "mk_need", "mk_budget", "mk_buy_need", "fan_like", "fan_open", "gift_like"],
  ["gift_open", "gift_amt", "fan_price", "ev_kind", "ev_news"],
];

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const list = (v: Value | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : []);
const pct = (c: number, n: number) => (n ? Math.round((c / n) * 100) : 0);
const QS = SECTIONS.flatMap((s) => s.qs);
const qOf = (id: string): Question | undefined => QS.find((q) => q.id === id);
const ME = '<em class="me-tag">คุณ</em>';

type Ctx = { stats: Stats; mine: Record<string, Value>; persona?: Persona };

function rows(c: Ctx, id: string, labels?: string[]): { l: string; c: number }[] {
  const q = qOf(id);
  const data = c.stats.questions[id];
  const all = labels ?? [...(q?.o ?? []), ...(q?.num ? [OWN_NUMBER] : [])];
  return all.map((l) => ({ l, c: data?.choices[l] ?? 0 }));
}
const nOf = (c: Ctx, id: string) => c.stats.questions[id]?.n ?? 0;

/** Shown until a question has a choice picked by 3 people: the person's own answer and what is missing. */
function waiting(c: Ctx, id: string): string {
  const mine = list(c.mine[id]);
  const n = nOf(c, id);
  return `<div class="wait">${mine.length ? `<p>คำตอบของคุณ: <b>${mine.map(esc).join(", ")}</b></p>` : ""}<p class="hint small">ผลจะขึ้นเมื่อมีคนเลือกคำตอบเดียวกันครบ 3 คน${n ? ` · ตอนนี้ตอบข้อนี้แล้ว ${n} คน` : ""}</p></div>`;
}

function chart(title: string, sub: string, body: string): string {
  return `<div class="ch-block"><p class="qt">${esc(title)}</p>${sub ? `<p class="hint">${sub}</p>` : ""}${body}</div>`;
}

/** The most picked choice, as one plain line. */
function lead(r: { l: string; c: number }[], n: number, say = "ส่วนใหญ่เลือก"): string {
  const top = [...r].sort((a, b) => b.c - a.c)[0];
  return top && top.c ? `${say} <b>${esc(top.l)}</b> ${pct(top.c, n)}%` : "";
}

/** Horizontal bars, most picked first (many-choice questions). */
function bars(c: Ctx, id: string, title: string, max = 5, kind: "bar" | "lolli" = "bar"): string {
  const n = nOf(c, id);
  const r = rows(c, id).filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, max);
  if (!r.length) return chart(title, "", waiting(c, id));
  const top = r[0].c;
  const mine = list(c.mine[id]);
  return chart(
    title,
    `จาก ${n} คน · เลือกได้หลายข้อ`,
    `<div class="hb ${kind}">${r
      .map((x) => {
        const me = mine.includes(x.l);
        return `<div class="hr${me ? " me" : ""}"><div class="lab"><span>${esc(x.l)}${me ? ME : ""}</span><b>${pct(x.c, n)}%</b></div><div class="rb"><i style="width:${Math.max(4, Math.round((x.c / top) * 100))}%"></i></div></div>`;
      })
      .join("")}</div>`,
  );
}

const STACK = ["#fbd3cc", "#f6a090", "#ee3d29", "#c62f1d", "#8a1f12", "#5b150c"];

/** One bar split by share, in the order of the choices (one-choice questions with an order, like a fee). */
function stack(c: Ctx, id: string, title: string, grey: string[] = ["ไม่แน่ใจ"]): string {
  const n = nOf(c, id);
  const r = rows(c, id).filter((x) => x.c > 0);
  if (!r.length) return chart(title, "", waiting(c, id));
  const mine = list(c.mine[id]);
  let k = 0;
  const colour = (l: string) => (grey.includes(l) ? "#d6d6d1" : STACK[Math.min(STACK.length - 1, k++)]);
  const seg = r.map((x) => ({ ...x, col: colour(x.l) }));
  const rest = n - r.reduce((t, x) => t + x.c, 0);
  return chart(
    title,
    `จาก ${n} คน · ${lead(r.filter((x) => !grey.includes(x.l)), n)}`,
    `<div class="stack" role="img" aria-label="${esc(seg.map((x) => `${x.l} ${pct(x.c, n)}%`).join(", "))}">${seg
      .map((x) => `<i style="flex:${x.c};background:${x.col}"${mine.includes(x.l) ? ' class="me"' : ""}></i>`)
      .join("")}${rest > 0 ? `<i style="flex:${rest};background:#ecebe7"></i>` : ""}</div><ul class="legend">${seg
      .map((x) => `<li${mine.includes(x.l) ? ' class="me"' : ""}><span class="dot" style="background:${x.col}"></span>${esc(x.l)}${mine.includes(x.l) ? ME : ""}<b>${pct(x.c, n)}%</b></li>`)
      .join("")}</ul>`,
  );
}

/** Vertical columns in the choices' own order (a budget or a price), with a picture on top where there is one. */
function cols(c: Ctx, id: string, title: string, short?: (l: string) => string): string {
  const q = qOf(id);
  const n = nOf(c, id);
  const r = rows(c, id).filter((x) => x.l !== OWN_NUMBER);
  if (!r.some((x) => x.c > 0)) return chart(title, "", waiting(c, id));
  const top = Math.max(...r.map((x) => x.c));
  const mine = list(c.mine[id]);
  return chart(
    title,
    `จาก ${n} คน · ${lead(r, n)}`,
    `<div class="cols">${r
      .map((x) => {
        const me = mine.includes(x.l);
        const pic = q?.pics?.[x.l];
        return `<div class="col${me ? " me" : ""}"><b>${x.c ? `${pct(x.c, n)}%` : ""}</b><div class="cb">${pic ? `<svg class="cpic" viewBox="-14 -14 28 28" aria-hidden="true">${GIFT_ICON[pic]}</svg>` : ""}<i style="height:${x.c ? Math.max(6, Math.round((x.c / top) * 100)) : 0}%"></i></div><span>${esc(short ? short(x.l) : x.l)}</span>${me ? ME : ""}</div>`;
      })
      .join("")}</div>`,
  );
}

/** "If SAMECOR took X%, how many sellers would stay": a line, from where each seller says they would stop. */
function stayLine(c: Ctx): string {
  const title = "ถ้า SAMECOR หัก X% ศิลปินกี่ % ยังขายต่อ";
  const data = c.stats.questions.mk_fee_max;
  const counts = data?.choices ?? {};
  const any = counts["กี่ % ก็ขาย ถ้าขายได้จริง"] ?? 0;
  const lines = Object.entries(FEE_MAX_LINE).map(([l, v]) => ({ v, c: counts[l] ?? 0 }));
  const sure = any + lines.reduce((t, x) => t + x.c, 0);
  if (sure < 3) return chart(title, "", waiting(c, "mk_fee_max"));
  const at = [5, 10, 15, 20, 30, 40];
  const pts = at.map((x) => ({ x, p: pct(any + lines.filter((l) => l.v >= x).reduce((t, l) => t + l.c, 0), sure) }));
  const W = 300;
  const H = 150;
  const px = (i: number) => 28 + (i * (W - 44)) / (at.length - 1);
  const py = (p: number) => 14 + ((100 - p) * (H - 40)) / 100;
  const mineLine = FEE_MAX_LINE[String(list(c.mine.mk_fee_max)[0] ?? "")];
  return chart(
    title,
    `จากศิลปิน ${sure} คนที่ตอบเป็นตัวเลข`,
    `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(pts.map((p) => `หัก ${p.x}% ยังขาย ${p.p}%`).join(", "))}"><g class="grid">${[0, 50, 100]
      .map((g) => `<line x1="24" x2="${W - 12}" y1="${py(g)}" y2="${py(g)}"/><text x="2" y="${py(g) + 4}">${g}%</text>`)
      .join("")}</g><path class="area" d="M${px(0)} ${py(0)} ${pts.map((p, i) => `L${px(i)} ${py(p.p)}`).join(" ")} L${px(at.length - 1)} ${py(0)} Z"/><polyline points="${pts
      .map((p, i) => `${px(i)},${py(p.p)}`)
      .join(" ")}"/>${pts
      .map(
        (p, i) =>
          `<circle cx="${px(i)}" cy="${py(p.p)}" r="${mineLine === p.x ? 6 : 4}"${mineLine === p.x ? ' class="me"' : ""}/><text class="v" x="${px(i)}" y="${py(p.p) - 10}">${p.p}%</text><text class="x" x="${px(i)}" y="${H - 6}">${p.x}%</text>`,
      )
      .join("")}</svg>${mineLine ? `<p class="hint small">จุดใหญ่คือที่คุณบอกว่าจะเลิกขายเมื่อหักเกิน ${mineLine}%</p>` : ""}`,
  );
}

const LEVELS = ["อยากแน่นอน", "น่าจะ", "ยังไม่แน่ใจ", "คงไม่"];

/** Supporters on the left, artists on the right, level by level (fan club, gifts). */
function butterfly(c: Ctx, left: string, right: string, leftLabels: string[], title: string): string {
  const ln = nOf(c, left);
  const rr = rows(c, right, OPEN_YES.filter((l) => l !== NO_ART));
  const rn = Math.max(0, nOf(c, right) - (c.stats.questions[right]?.choices[NO_ART] ?? 0));
  const lr = rows(c, left, leftLabels);
  if (!lr.some((x) => x.c > 0) && !rr.some((x) => x.c > 0)) return chart(title, "", waiting(c, left));
  const mineL = list(c.mine[left]);
  const mineR = list(c.mine[right]);
  const yes = (r: { c: number }[], n: number) => pct(r[0].c + r[1].c, n);
  return chart(
    title,
    `คนสนับสนุนอยากใช้ ${yes(lr, ln)}% · ศิลปินอยากเปิดรับ ${yes(rr, rn)}%`,
    `<div class="fly"><div class="fly-h"><span>คนสนับสนุน ${ln} คน</span><span></span><span>ศิลปิน ${rn} คน</span></div>${LEVELS.map((lv, i) => {
      const a = lr[i];
      const b = rr[i];
      const ma = mineL.includes(a.l);
      const mb = mineR.includes(b.l);
      return `<div class="fly-r"><div class="side l${ma ? " me" : ""}"><b>${pct(a.c, ln)}%</b><i style="width:${pct(a.c, ln)}%"></i></div><span class="mid">${lv}${ma || mb ? ME : ""}</span><div class="side r${mb ? " me" : ""}"><i style="width:${pct(b.c, rn)}%"></i><b>${pct(b.c, rn)}%</b></div></div>`;
    }).join("")}</div>`,
  );
}

function section(icon: string, title: string, sub: string, body: string): string {
  return `<section class="card dsec"><div class="dh"><span class="dico" aria-hidden="true">${icon}</span><div><h2>${esc(title)}</h2><p class="hint">${sub}</p></div></div>${body}</section>`;
}

const I = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  all: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/>'),
  shop: I('<path d="M3.5 9.5L5 4.5h14l1.5 5"/><path d="M3.5 9.5a2.1 2.1 0 004.2 0 2.1 2.1 0 004.3 0 2.1 2.1 0 004.3 0 2.1 2.1 0 004.2 0"/><path d="M5 11.8v7.7h14v-7.7"/>'),
  bag: I('<path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 10V7a3 3 0 016 0v3"/>'),
  heart: I('<path d="M12 18s-7-4.3-7-9.2A3.8 3.8 0 0112 6.5a3.8 3.8 0 017 2.3c0 4.9-7 9.2-7 9.2z"/>'),
  ticket: I('<path d="M3.5 8.5A1.5 1.5 0 015 7h14a1.5 1.5 0 011.5 1.5v2a2 2 0 000 4v2A1.5 1.5 0 0119 18H5a1.5 1.5 0 01-1.5-1.5v-2a2 2 0 000-4z"/>'),
};

/** Progress to the goal, and how the six types split, with the person's own type marked. */
function overview(c: Ctx): string {
  const total = c.stats.total;
  const p = Math.min(100, (total / GOAL) * 100);
  const R = 46;
  const L = 2 * Math.PI * R;
  const types = c.stats.questions.type;
  const tn = types?.n ?? 0;
  const mineType = c.persona?.key;
  const same = mineType && types ? types.choices[mineType] ?? 0 : 0;
  return section(
    IC.all,
    "ภาพรวม",
    "ทุกคำตอบช่วยกันออกแบบ SAMECOR",
    `<div class="ov"><svg class="ring" viewBox="0 0 120 120" role="img" aria-label="ตอบแล้ว ${total} จากเป้าหมาย ${GOAL} คน"><circle cx="60" cy="60" r="${R}" class="bg"/><circle cx="60" cy="60" r="${R}" class="fg" stroke-dasharray="${(L * p) / 100} ${L}" transform="rotate(-90 60 60)"/><text x="60" y="58" class="big">${total.toLocaleString("th-TH")}</text><text x="60" y="76" class="sm">จาก ${GOAL} คน</text></svg><div class="ov-t"><p class="qt">คำตอบของคุณนับรวมแล้ว</p><p class="hint">อีก ${Math.max(0, GOAL - total).toLocaleString("th-TH")} คนจะถึงเป้า ชวนเพื่อนมาช่วยกันได้</p>${
      mineType && same >= 3 ? `<p class="hint">คุณเป็น${esc(c.persona?.name)} เหมือนอีก <b>${pct(same, tn)}%</b> ของคนตอบ</p>` : ""
    }</div></div><p class="qt">คนตอบเป็นสายไหนบ้าง</p><div class="types">${TYPES.map((t) => {
      const k = types?.choices[t.key] ?? 0;
      const me = t.key === mineType;
      return `<div class="ty${me ? " me" : ""}"><span class="tart">${ART[t.key]}</span><span class="tn">${esc(t.name)}</span><b>${k ? `${pct(k, tn)}%` : "–"}</b>${me ? ME : ""}</div>`;
    }).join("")}</div>${tn && !Object.keys(types?.choices ?? {}).length ? '<p class="hint small">% ของแต่ละสายจะขึ้นเมื่อมีสายนั้นครบ 3 คน</p>' : ""}`,
  );
}

export function dashboard(c: Ctx, test: boolean): string {
  const priceShort = (l: string) => l.replace("ต่ำกว่า ", "<").replace(" ขึ้นไป", "+").replace("ยังไม่คิดจะซื้อ", "ยังไม่ซื้อ");
  return [
    overview(c),
    section(
      IC.shop,
      "ร้านค้า ฝั่งศิลปิน",
      "ค่าธรรมเนียมที่รับได้ และสิ่งที่ร้านต้องการ",
      stack(c, "mk_fee_ok", "ค่าธรรมเนียมที่ศิลปินสบายใจ") + stayLine(c) + bars(c, "mk_sell", "งานที่อยากลงขาย") + bars(c, "mk_need", "สิ่งที่สำคัญที่สุดกับร้าน", 5, "lolli"),
    ),
    section(IC.bag, "ฝั่งคนซื้อ", "งบต่อชิ้น และสิ่งที่คนซื้อมองหา", cols(c, "mk_budget", "งบซื้องานศิลปะต่อชิ้น", priceShort) + bars(c, "mk_buy_need", "ตอนซื้อ อะไรสำคัญ")),
    section(
      IC.heart,
      "แฟนคลับและของขวัญ",
      "คนสนับสนุนกับศิลปิน อยากได้ตรงกันไหม",
      butterfly(c, "fan_like", "fan_open", FAN_YES, "แฟนคลับรายเดือน") +
        cols(c, "fan_price", "แฟนคลับจ่ายได้เดือนละ") +
        butterfly(c, "gift_like", "gift_open", GIFT_YES, "ส่งของขวัญให้ศิลปิน") +
        cols(c, "gift_amt", "ส่งของขวัญครั้งละ", (l) => l.replace("ของขวัญชิ้นใหญ่ ", "").replace(" ขึ้นไป", "+").split(" ").pop() ?? l),
    ),
    section(IC.ticket, "อีเวนต์", "อีเวนต์ที่อยากเห็น และช่องทางที่อยากรู้ข่าว", bars(c, "ev_kind", "อีเวนต์ที่อยากเห็น") + bars(c, "ev_news", "อยากรู้ข่าวทางไหน", 6)),
    `<p class="hint small center">แสดงเฉพาะคำตอบที่มีคนเลือกตั้งแต่ 3 คนขึ้นไป · คำว่า <em class="me-tag">คุณ</em> คือคำตอบของคุณ${test ? " · เว็บทดลอง นับเฉพาะคำตอบทดสอบ" : ""}</p>`,
  ].join("");
}
