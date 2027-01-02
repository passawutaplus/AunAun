import { ART } from "./art";
import { GIFT_ICON } from "./demo";
import { TYPES, type Persona } from "./persona";
import { L, LANG, T } from "./i18n";
import { FAN_YES, FEE_MAX_LINE, GIFT_YES, GOAL, INTEREST, NO_ART, OPEN_YES, OWN_NUMBER, SECTIONS, type Question } from "./questions";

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
  ["jb_in", "jb_type", "jb_need", "jb_pay"],
];

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const list = (v: Value | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : []);
const pct = (c: number, n: number) => (n ? Math.round((c / n) * 100) : 0);
const QS = SECTIONS.flatMap((s) => s.qs);
const qOf = (id: string): Question | undefined => QS.find((q) => q.id === id);
/** Every choice question the thank-you page leaves out. The admin page shows these too, so it has every question
 *  (owner 2027-01-02: "สรุปของแอดมินเราต้องมีทุกข้อนะ"). survey_stats takes at most 10 keys a call. */
const CHOICE_IDS = QS.filter((q) => q.t === "one" || q.t === "many").map((q) => q.id);
const SHOWN = new Set(DASH_KEYS.flat());
const EXTRA = CHOICE_IDS.filter((id) => !SHOWN.has(id));
export const ADMIN_KEYS: string[][] = Array.from({ length: Math.ceil(EXTRA.length / 10) }, (_, i) => EXTRA.slice(i * 10, i * 10 + 10));
const ME_ = () => `<em class="me-tag">${L("คุณ", "You")}</em>`;

/** counts: the number of people next to every % (admin results page only, owner 2027-01-01). */
type Ctx = { stats: Stats; mine: Record<string, Value>; persona?: Persona; exact?: boolean; counts?: boolean; all?: boolean };

/** The questions one render has drawn, so the admin page can add any it would otherwise miss. */
let DRAWN = new Set<string>();

/** Set by dashboard() for one render: whether each % also shows how many people picked it. */
let SHOW_N = false;
const people = (k: number) => L(`${k.toLocaleString("th-TH")} คน`, `${k.toLocaleString("en-US")} ${k === 1 ? "person" : "people"}`);
/** " · 3 คน" after a %, on the admin page only. */
const cnt = (k: number) => (SHOW_N ? `<small class="cnt"> · ${people(k)}</small>` : "");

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
  return `<div class="wait">${mine.length ? `<p>${L("คำตอบของคุณ", "Your answer")}: <b>${mine.map((m) => esc(T(m))).join(", ")}</b></p>` : ""}<p class="hint small">${L("ผลจะขึ้นเมื่อมีคนเลือกคำตอบเดียวกันครบ 3 คน", "Results show once 3 people pick the same answer")}${n ? ` · ${L(`ตอนนี้ตอบข้อนี้แล้ว ${n} คน`, `${n} answered so far`)}` : ""}</p></div>`;
}

/** The big line when nobody has picked anything yet. */
const empty = () => `<p class="take">${L("ยังไม่มีคนเลือก", "No picks yet")}</p>`;

function chart(title: string, sub: string, body: string): string {
  return `<div class="ch-block"><p class="qt">${esc(title)}</p>${sub ? (sub.startsWith("<p") ? sub : `<p class="hint">${sub}</p>`) : ""}${body}</div>`;
}

/** The most picked choice, as one plain line. */
function lead(r: { l: string; c: number }[], n: number, say = L("ส่วนใหญ่เลือก", "Most picked")): string {
  const top = [...r].sort((a, b) => b.c - a.c)[0];
  return top && top.c ? `${say} <b>${esc(T(top.l))}</b> ${pct(top.c, n)}%` : "";
}

/** The one line to read first: the top answer in big type (dashboard v2, owner 2026-12-31: "บางข้อดูยาก"). */
const take = (big: string, rest: string) => `<p class="take"><b>${big}</b> ${rest}</p>`;

/** How many bars a list shows before "see all" (owner 2027-01-01: folded by default, top 3 showing). */
const FOLD = 3;

/** Plain horizontal bars. The most picked bar is dark, the person's own is marked. Past FOLD bars the rest fold away. */
function barList(r: { l: string; c: number }[], n: number, mine: string[], label = (l: string) => esc(T(l))): string {
  const best = Math.max(...r.map((x) => x.c));
  const row = (x: { l: string; c: number }) => {
    const me = mine.includes(x.l);
    return `<div class="hr${best > 0 && x.c === best ? " top" : ""}${me ? " me" : ""}"><div class="lab"><span>${label(x.l)}${me ? ME_() : ""}</span><b>${pct(x.c, n)}%${cnt(x.c)}</b></div><div class="rb"><i style="width:${Math.max(3, pct(x.c, n))}%"></i></div></div>`;
  };
  const head = r.slice(0, FOLD).map(row).join("");
  const rest = r.slice(FOLD);
  if (!rest.length) return `<div class="hb">${head}</div>`;
  // The button sits under the rows, so once open "ย่อ" is at the bottom of the question (owner 2027-01-01).
  return `<div class="hb">${head}<div class="fold"><div class="f-rows" hidden>${rest.map(row).join("")}</div><button type="button" class="f-tg" aria-expanded="false" data-more="${esc(L(`ดูทั้งหมด ${r.length} ตัวเลือก`, `See all ${r.length}`))}" data-less="${esc(L("ย่อ", "Show less"))}">${L(`ดูทั้งหมด ${r.length} ตัวเลือก`, `See all ${r.length}`)}</button></div></div>`;
}

/** Many-choice questions, most picked first. With every count (exact), every choice shows, 0 included. */
function bars(c: Ctx, id: string, title: string, max = 5): string {
  DRAWN.add(id);
  const n = nOf(c, id);
  const r = c.exact ? rows(c, id).sort((a, b) => b.c - a.c) : rows(c, id).filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, max);
  if (!r.length) return chart(title, "", waiting(c, id));
  if (!r[0].c) return chart(title, empty(), barList(r, n, list(c.mine[id])));
  return chart(
    title,
    take(`${pct(r[0].c, n)}%`, L(`เลือก ${esc(T(r[0].l))} · เลือกได้หลายข้อ`, `picked ${esc(T(r[0].l))} · pick any`)),
    barList(r, n, list(c.mine[id])),
  );
}

/** One-choice questions with an order (a fee): bars in the choices' own order. */
function ordered(c: Ctx, id: string, title: string): string {
  DRAWN.add(id);
  const n = nOf(c, id);
  const r = c.exact ? rows(c, id).filter((x) => x.l !== OWN_NUMBER || x.c > 0).sort((a, b) => b.c - a.c) : rows(c, id).filter((x) => x.c > 0 && x.l !== OWN_NUMBER);
  if (!r.length) return chart(title, "", waiting(c, id));
  if (!r[0].c) return chart(title, empty(), barList(r, n, list(c.mine[id])));
  const top = r.filter((x) => x.l !== "ไม่แน่ใจ").sort((a, b) => b.c - a.c)[0] ?? r[0];
  return chart(
    title,
    take(esc(T(top.l)), L(`คนเลือกมากที่สุด ${pct(top.c, n)}%`, `is the top answer, ${pct(top.c, n)}%`)),
    barList(r, n, list(c.mine[id])),
  );
}

/** Vertical columns in the choices' own order (a budget or a price), with a picture on top where there is one. */
function cols(c: Ctx, id: string, title: string, short?: (l: string) => string): string {
  DRAWN.add(id);
  const q = qOf(id);
  const n = nOf(c, id);
  const r = rows(c, id).filter((x) => x.l !== OWN_NUMBER);
  if (!c.exact && !r.some((x) => x.c > 0)) return chart(title, "", waiting(c, id));
  const top = Math.max(...r.map((x) => x.c));
  if (!top)
    return chart(title, empty(), `<div class="cols">${r.map((x) => `<div class="col${list(c.mine[id]).includes(x.l) ? " me" : ""}"><b>0%</b>${SHOW_N ? `<small class="cnt c">${people(0)}</small>` : ""}<div class="cb"><i style="height:0%"></i></div><span>${esc(short ? short(x.l) : T(x.l))}</span>${list(c.mine[id]).includes(x.l) ? ME_() : ""}</div>`).join("")}</div>`);
  const best = r.find((x) => x.c === top) as { l: string; c: number };
  const mine = list(c.mine[id]);
  return chart(
    title,
    take(esc(short ? short(best.l) : T(best.l)), L(`คนเลือกมากที่สุด ${pct(best.c, n)}%`, `is the top answer, ${pct(best.c, n)}%`)),
    `<div class="cols">${r
      .map((x) => {
        const me = mine.includes(x.l);
        const pic = q?.pics?.[x.l];
        return `<div class="col${x.c === top ? " top" : ""}${me ? " me" : ""}"><b>${x.c ? `${pct(x.c, n)}%` : "0%"}</b>${SHOW_N ? `<small class="cnt c">${people(x.c)}</small>` : ""}<div class="cb">${pic ? `<svg class="cpic" viewBox="-14 -14 28 28" aria-hidden="true">${GIFT_ICON[pic]}</svg>` : ""}<i style="height:${x.c ? Math.max(6, Math.round((x.c / top) * 100)) : 0}%"></i></div><span>${esc(short ? short(x.l) : T(x.l))}</span>${me ? ME_() : ""}</div>`;
      })
      .join("")}</div>`,
  );
}

/** "If SAMECOR took X%, how many artists would keep selling": one bar per fee, from where each says they would stop. */
function stay(c: Ctx): string {
  DRAWN.add("mk_fee_max");
  const title = L("ถ้า SAMECOR หักเท่านี้ ศิลปินยังขายต่อกี่ %", "If SAMECOR took this much, how many artists would keep selling");
  const counts = c.stats.questions.mk_fee_max?.choices ?? {};
  const any = counts["กี่ % ก็ขาย ถ้าขายได้จริง"] ?? 0;
  const lines = Object.entries(FEE_MAX_LINE).map(([l, v]) => ({ v, c: counts[l] ?? 0 }));
  const sure = any + lines.reduce((t, x) => t + x.c, 0);
  if (sure < (c.exact ? 1 : 3)) {
    if (!c.exact) return chart(title, "", waiting(c, "mk_fee_max"));
    return chart(title, empty(), `<div class="hb">${[10, 15, 20, 30].map((x) => `<div class="hr low"><div class="lab"><span>${L(`หัก ${x}%`, `${x}% fee`)}</span><b>${SHOW_N ? L("0 คนยังขาย", "0 stay") : L("ยังขาย 0%", "0% stay")}</b></div><div class="rb"><i style="width:3%"></i></div></div>`).join("")}</div>`);
  }
  const at = [10, 15, 20, 30];
  const pts = at.map((x) => {
    const k = any + lines.filter((l) => l.v >= x).reduce((t, l) => t + l.c, 0);
    return { x, k, p: pct(k, sure) };
  });
  const mineLine = FEE_MAX_LINE[String(list(c.mine.mk_fee_max)[0] ?? "")];
  const at15 = pts.find((p) => p.x === 15)?.p ?? 0;
  return chart(
    title,
    SHOW_N
      ? take(L(`${pts.find((p) => p.x === 15)?.k ?? 0} จาก ${sure} คน`, `${pts.find((p) => p.x === 15)?.k ?? 0} of ${sure}`), L("ยังขายต่อ ถ้าหัก 15%", "would keep selling at 15%"))
      : take(`${at15}%`, L(`ของศิลปินยังขายต่อ ถ้าหัก 15%`, `of artists would keep selling at 15%`)),
    `<div class="hb">${pts
      .map((p) => {
        const me = mineLine === p.x;
        return `<div class="hr${p.p >= 50 ? " top" : " low"}${me ? " me" : ""}"><div class="lab"><span>${L(`หัก ${p.x}%`, `${p.x}% fee`)}${me ? ME_() : ""}</span><b>${SHOW_N ? L(`${p.k} จาก ${sure} คนยังขาย`, `${p.k} of ${sure} stay`) : L(`ยังขาย ${p.p}%`, `${p.p}% stay`)}</b></div><div class="rb"><i style="width:${Math.max(3, p.p)}%"></i></div></div>`;
      })
      .join("")}</div>${SHOW_N ? `<p class="hint small">${L(`นับจากศิลปิน ${sure} คนที่ตอบข้อ "ถ้าหักเกินกี่ % จะไม่ขาย"`, `Out of the ${sure} artists who said when they'd stop selling`)}</p>` : ""}${mineLine ? `<p class="hint small">${L(`คุณบอกว่าจะเลิกขายเมื่อหักเกิน ${mineLine}%`, `You said you'd stop above ${mineLine}%`)}</p>` : ""}`,
  );
}

/** Supporters and artists side by side: two big numbers, who would use it and who would offer it. */
function versus(c: Ctx, left: string, right: string, leftYes: string[], title: string): string {
  DRAWN.add(left).add(right);
  const ln = nOf(c, left);
  const lc = c.stats.questions[left]?.choices ?? {};
  const rc = c.stats.questions[right]?.choices ?? {};
  const rn = Math.max(0, nOf(c, right) - (rc[NO_ART] ?? 0));
  // Interested counts 1, "see first" half, not interested 0 (owner 2027-01-01).
  const lYes = (lc[leftYes[0]] ?? 0) + (lc[leftYes[1]] ?? 0) / 2;
  const rYes = (rc[OPEN_YES[0]] ?? 0) + (rc[OPEN_YES[1]] ?? 0) / 2;
  if (!c.exact && !lYes && !rYes) return chart(title, "", waiting(c, left));
  const mine = [...list(c.mine[left]), ...list(c.mine[right])].filter((x) => x !== NO_ART);
  // Admin page: each tile also says how many picked each answer, out of how many.
  const split = (ch: Record<string, number>, n: number) =>
    SHOW_N ? `<small class="cnt vs-c">${INTEREST.map((y) => `${esc(T(y))} ${ch[y] ?? 0}`).join(" · ")} · ${L(`จาก ${n} คน`, `of ${n}`)}</small>` : "";
  const tile = (who: string, verb: string, p: number, n: number, art: boolean, extra = "") =>
    `<div class="vs-t${art ? " art" : ""}"><span class="vs-who">${who}</span><b class="vs-n">${p}%</b><span class="vs-v">${verb}</span><div class="rb"><i style="width:${Math.max(3, p)}%"></i></div>${extra}</div>`;
  return chart(
    title,
    "",
    `<div class="vs">${tile(L("คนสนับสนุน", "Supporters"), L("อยากใช้", "would use it"), pct(lYes, ln), ln, false, split(lc, ln))}${tile(L("ศิลปิน", "Artists"), L("อยากเปิดรับ", "would offer it"), pct(rYes, rn), rn, true, split(rc, rn))}</div><p class="hint small">${L("สนใจ นับเต็ม · ขอดูก่อน นับครึ่ง", "Interested counts in full, Wait and see counts half")}${mine.length ? ` · ${L("คุณตอบ", "You said")} <b>${mine.map((m) => esc(T(m))).join(", ")}</b>` : ""}</p>`,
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
  job: I('<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 011.5-1.5h3A1.5 1.5 0 0115 6v1.5M3.5 12.5h17"/>'),
  me: I('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0114 0"/>'),
  pic: I('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>'),
  brush: I('<path d="M14.5 4.5l5 5-8 8-5-5z"/><path d="M6.5 12.5c-2 0-3 1.5-3 4v3h3c2.5 0 4-1 4-3"/>'),
  chat: I('<path d="M4.5 5.5h15v10h-9l-4 3.5v-3.5h-2z"/>'),
  more: I('<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>'),
  ticket: I('<path d="M3.5 8.5A1.5 1.5 0 015 7h14a1.5 1.5 0 011.5 1.5v2a2 2 0 000 4v2A1.5 1.5 0 0119 18H5a1.5 1.5 0 01-1.5-1.5v-2a2 2 0 000-4z"/>'),
};

/** Progress to the goal, and how the six types split, with the person's own type marked. */
function overview(c: Ctx): string {
  const total = c.stats.total;
  const p = Math.min(100, (total / GOAL) * 100);
  const R = 46;
  const CIRC = 2 * Math.PI * R;
  const types = c.stats.questions.type;
  const tn = types?.n ?? 0;
  const mineType = c.persona?.key;
  const same = mineType && types ? types.choices[mineType] ?? 0 : 0;
  return section(
    IC.all,
    "Overview",
    L("ทุกคำตอบช่วยกันออกแบบ SAMECOR", "Every answer helps design SAMECOR"),
    `<div class="ov"><svg class="ring" viewBox="0 0 120 120" role="img" aria-label="${L(`ตอบแล้ว ${total} จากเป้าหมาย ${GOAL} คน`, `${total} of ${GOAL} answers so far`)}"><circle cx="60" cy="60" r="${R}" class="bg"/><circle cx="60" cy="60" r="${R}" class="fg" stroke-dasharray="${(CIRC * p) / 100} ${CIRC}" transform="rotate(-90 60 60)"/><text x="60" y="58" class="big">${total.toLocaleString(LANG === "en" ? "en-US" : "th-TH")}</text><text x="60" y="76" class="sm">${L(`จาก ${GOAL} คน`, `of ${GOAL}`)}</text></svg><div class="ov-t"><p class="qt">${L("คำตอบของคุณนับรวมแล้ว", "Your answer is counted")}</p><p class="hint">${L(`อีก ${Math.max(0, GOAL - total).toLocaleString("th-TH")} คนจะถึงเป้า ชวนเพื่อนมาช่วยกันได้`, `${Math.max(0, GOAL - total).toLocaleString("en-US")} more to reach the goal. Invite your friends!`)}</p>${
      mineType && same >= (c.exact ? 2 : 3) ? `<p class="hint">${L(`คุณเป็น${esc(c.persona?.name)} เหมือนอีก <b>${pct(same, tn)}%</b> ของคนตอบ`, `You're ${esc(T(c.persona?.name ?? ""))}, like <b>${pct(same, tn)}%</b> of people`)}</p>` : ""
    }</div></div><p class="qt">${L("คนตอบเป็นสายไหนบ้าง", "Which types answered")}</p><div class="types">${TYPES.map((t) => {
      const k = types?.choices[t.key] ?? 0;
      const me = t.key === mineType;
      return `<div class="ty${me ? " me" : ""}"><span class="tart">${ART[t.key]}</span><span class="tn">${esc(T(t.name))}</span><b>${k || c.exact ? `${pct(k, tn)}%` : "–"}</b>${SHOW_N ? `<small class="cnt c">${people(k)}</small>` : ""}${me ? ME_() : ""}</div>`;
    }).join("")}</div>${!c.exact && tn && !Object.keys(types?.choices ?? {}).length ? `<p class="hint small">${L("% ของแต่ละสายจะขึ้นเมื่อมีสายนั้นครบ 3 คน", "Each type’s % shows once it has 3 people")}</p>` : ""}`,
  );
}

export function dashboard(c: Ctx, test: boolean): string {
  const SHORT: Record<string, string> = { "ต่ำกว่า ฿500": "<฿500", "฿500–1,999": "฿500–2k", "฿2,000–9,999": "฿2k–10k", "฿10,000 ขึ้นไป": "฿10k+" };
  const priceShort = (l: string) => SHORT[l] ?? (l === "ยังไม่คิดจะซื้อ" ? L("ยังไม่ซื้อ", "Not yet") : T(l));
  SHOW_N = !!c.counts;
  DRAWN = new Set(["type"]);
  // Admin page only: the wording of the question itself is the chart's title.
  const ask = (id: string) => T(qOf(id)?.q ?? id);
  const xb = (id: string) => (c.all ? bars(c, id, ask(id), 99) : "");
  const xc = (id: string) => (c.all ? cols(c, id, ask(id), (l) => T(l)) : "");
  const xo = (id: string) => (c.all ? ordered(c, id, ask(id)) : "");
  const out = [
    overview(c),
    c.all ? section(IC.me, "About You", L("คนตอบเป็นใคร", "Who answered"), xo("role") + xb("field") + xc("use")) : "",
    section(
      IC.shop,
      L("Marketplace ฝั่งศิลปิน", "Marketplace for artists"),
      L("ค่าธรรมเนียมที่รับได้ และสิ่งที่ร้านต้องการ", "Fees artists accept, and what shops need"),
      ordered(c, "mk_fee_ok", L("ค่าธรรมเนียมที่ศิลปินสบายใจ", "Fees artists are comfortable with")) + stay(c) + bars(c, "mk_sell", L("งานที่อยากลงขาย", "What artists want to sell")) + bars(c, "mk_need", L("สิ่งที่สำคัญที่สุดกับร้าน", "What matters most for a shop")) + xc("mk_in") + xb("mk_price") + xb("mk_now") + xo("mk_now_fee"),
    ),
    section(IC.bag, L("Marketplace ฝั่งคนซื้อ", "Marketplace for buyers"), L("งบต่อชิ้น และสิ่งที่คนซื้อมองหา", "Budget per piece, and what buyers look for"), cols(c, "mk_budget", L("งบซื้องานศิลปะต่อชิ้น", "Budget for one piece of art"), priceShort) + bars(c, "mk_buy_need", L("ตอนซื้อ อะไรสำคัญ", "What matters when buying")) + xb("mk_buy")),
    c.all ? section(IC.pic, "Showcase", L("สิ่งที่อยากให้ Showcase มี", "What people want in Showcase"), xb("sc_want") + xb("sc_add")) : "",
    c.all ? section(IC.brush, "Creators", L("การหาและจ้างครีเอเตอร์", "Finding and hiring creators"), xb("cr_look") + xb("cr_add")) : "",
    section(
      IC.heart,
      "Future Features",
      L("แฟนคลับและของขวัญ คนสนับสนุนกับศิลปินอยากได้ตรงกันไหม", "Fan club and gifts: do supporters and artists want the same?"),
      versus(c, "fan_like", "fan_open", FAN_YES, L("แฟนคลับรายเดือน", "Monthly fan club")) +
        cols(c, "fan_price", L("แฟนคลับจ่ายได้เดือนละ", "What fans would pay a month"), (l) => l.replace(" ขึ้นไป", "+")) +
        xb("fan_perk") +
        versus(c, "gift_like", "gift_open", GIFT_YES, L("ส่งของขวัญให้ศิลปิน", "Gifts to artists")) +
        cols(c, "gift_amt", L("ส่งของขวัญครั้งละ", "Amount per gift"), (l) => l.replace("ของขวัญชิ้นใหญ่ ", "").replace(" ขึ้นไป", "+").split(" ").pop() ?? l),
    ),
    section(
      IC.job,
      L("บอร์ดหางาน", "Job board"),
      // Added on 2 Jan 2027: each question counts only the people who were asked it (survey_stats n).
      L("เพิ่มวันที่ 2 ม.ค. 2027 นับเฉพาะคนที่ได้ตอบข้อนี้", "Added on 2 Jan 2027, counts only people who were asked"),
      cols(c, "jb_in", L("สนใจบอร์ดหางานไหม", "Would people use a job board"), (l) => T(l)) +
        bars(c, "jb_type", L("งานแบบไหนที่สนใจ", "Kinds of work people want")) +
        bars(c, "jb_need", L("สิ่งที่คนหางานอยากเห็นในประกาศ", "What job seekers want in a post")) +
        cols(c, "jb_pay", L("คนจ้างจะจ่ายเพิ่มให้ประกาศเห็นมากขึ้นไหม", "Would hirers pay to reach more people"), (l) => T(l)),
    ),
    c.all ? section(IC.chat, "Community", L("แชตใน SAMECOR", "Chat on SAMECOR"), xb("ch_use") + xb("ch_add")) : "",
    section(IC.ticket, "Events", L("อีเวนต์ที่อยากเห็น และช่องทางที่อยากรู้ข่าว", "Events people want, and how they want to hear"), bars(c, "ev_kind", L("อีเวนต์ที่อยากเห็น", "Events people want to see")) + bars(c, "ev_news", L("อยากรู้ข่าวทางไหน", "How to hear about events"), 6)),
  ];
  // Any choice question not drawn above (a question added later) still shows on the admin page.
  const left = c.all ? CHOICE_IDS.filter((id) => !DRAWN.has(id)) : [];
  return [
    ...out,
    left.length ? section(IC.more, L("ข้ออื่นๆ", "Other questions"), L("ข้อที่ยังไม่มีหมวดของตัวเอง", "Questions without a section of their own"), left.map((id) => (qOf(id)?.t === "one" ? ordered(c, id, ask(id)) : bars(c, id, ask(id), 99))).join("")) : "",
    `<p class="hint small center">${c.exact ? "" : `${L("แสดงเฉพาะคำตอบที่มีคนเลือกตั้งแต่ 3 คนขึ้นไป", "Only answers picked by 3 or more people are shown")} · `}${L(`คำว่า ${ME_()} คือคำตอบของคุณ`, `${ME_()} marks your answer`)}${test ? L(" · เว็บทดลอง นับเฉพาะคำตอบทดสอบ", " · Test site, test answers only") : ""}</p>`,
  ].join("");
}
