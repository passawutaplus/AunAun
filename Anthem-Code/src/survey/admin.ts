/**
 * /survey/results (owner 2027-01-01): the owner's own results page, one link, always up to date, no need
 * to answer again. Signed-in admins only; public.survey_admin_results refuses everyone else. Shows the
 * thank-you page's charts with every count, answers per day and per source, and the words people typed.
 * It reads the main site's sign-in on this browser (same site, same storage key) and never signs anyone in.
 */
import { createClient } from "@supabase/supabase-js";
import { DASH_KEYS, dashboard, type Stats } from "./dash";
import { SECTIONS } from "./questions";
import { L, T } from "./i18n";
import "./survey.css";

const SB_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const IS_TEST = !/^(www\.)?samecor\.com$/.test(location.hostname);
const app = document.getElementById("app") as HTMLElement;

type Admin = { total: number; last_at: string | null; by_day: { d: string; n: number }[]; by_source: { s: string; n: number }[]; texts: { k: string; t: string; at: string }[] };

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** The main site keeps its sign-in in localStorage, or in sessionStorage when "remember me" is off. */
const safe = <T,>(f: () => T, d: T): T => {
  try {
    return f();
  } catch {
    return d;
  }
};
const stores = () => [safe(() => window.localStorage, null), safe(() => window.sessionStorage, null)].filter(Boolean) as Storage[];
const storage = {
  getItem: (k: string) => stores().map((s) => safe(() => s.getItem(k), null)).find((v) => v != null) ?? null,
  setItem: (k: string, v: string) => {
    const s = stores().find((x) => safe(() => x.getItem(k), null) != null) ?? stores()[0];
    safe(() => s?.setItem(k, v), undefined);
  },
  removeItem: (k: string) => stores().forEach((s) => safe(() => s.removeItem(k), undefined)),
};

const sb = SB_URL && SB_KEY ? createClient(SB_URL, SB_KEY, { auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" } }) : null;

/** What each typed-text key was, by the question it came from. */
const QS = SECTIONS.flatMap((s) => s.qs);
const labelOf = (k: string) => {
  const q = QS.find((x) => x.id === k.replace(/_other$/, ""));
  return q ? T(q.q) + (k.endsWith("_other") ? ` · ${L("อื่นๆ", "Other")}` : "") : k;
};
const when = (iso: string) =>
  new Date(iso).toLocaleString(L("th-TH", "en-GB"), { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = (d: string) => new Date(`${d}T00:00:00+07:00`).toLocaleDateString(L("th-TH", "en-GB"), { timeZone: "Asia/Bangkok", day: "numeric", month: "short" });

function card(title: string, body: string) {
  app.innerHTML = `<div class="card head thanks"><img class="logo" src="/brand/logo-horizontal-black.svg" alt="SAMECOR" width="150" height="30"><h1>${title}</h1>${body}</div>`;
}

function page(a: Admin, stats: Stats) {
  const maxDay = Math.max(1, ...a.by_day.map((x) => x.n));
  const days = a.by_day.slice(-14);
  const groups = new Map<string, { t: string; at: string }[]>();
  for (const x of a.texts) groups.set(x.k, [...(groups.get(x.k) ?? []), x]);
  const texts = [...groups.entries()]
    .map(([k, xs]) => `<div class="ad-q"><p class="qt">${esc(labelOf(k))} <span class="hint">${xs.length}</span></p><ul class="ad-t">${xs.map((x) => `<li><p>${esc(x.t)}</p><span>${esc(when(x.at))}</span></li>`).join("")}</ul></div>`)
    .join("");
  app.innerHTML =
    `<div class="card ad-head"><div class="ad-top"><div><p class="tag">${L("ดูได้เฉพาะแอดมิน", "Admins only")}${IS_TEST ? ` · ${L("เว็บทดลอง คำตอบทดสอบ", "Test site, test answers")}` : ""}</p><h1>${L("ผลแบบสอบถาม SAMECOR", "SAMECOR survey results")}</h1></div><button type="button" class="btn" id="ad-refresh">${L("อัปเดต", "Refresh")}</button></div>` +
    `<div class="ad-nums"><div><b>${a.total}</b><span>${L("คนตอบแล้ว", "answers")}</span></div><div><b>${a.last_at ? esc(when(a.last_at)) : "–"}</b><span>${L("ตอบล่าสุด", "latest")}</span></div></div>` +
    (days.length ? `<p class="qt">${L("คนตอบต่อวัน", "Answers per day")}</p><div class="ad-days">${days.map((x) => `<div><span class="ad-n">${x.n}</span><i style="height:${Math.max(6, Math.round((x.n / maxDay) * 80))}px"></i><span>${esc(day(x.d))}</span></div>`).join("")}</div>` : "") +
    (a.by_source.length ? `<p class="qt">${L("มาจากลิงก์ไหน", "Where they came from")}</p><p class="hint">${a.by_source.map((x) => `${esc(x.s || L("เปิดลิงก์ตรง", "direct"))} ${x.n}`).join(" · ")}</p>` : "") +
    `<p class="hint small">${L("อัปเดตเองทุก 1 นาที", "Updates itself every minute")}</p></div>` +
    `<div id="dash">${dashboard({ stats, mine: {}, exact: true, counts: true }, IS_TEST)}</div>` +
    `<section class="card dsec"><div class="dh"><div><h2>${L("ข้อความที่คนพิมพ์", "What people typed")}</h2><p class="hint">${L("ช่องอื่นๆ และข้อเสนอแนะ ใหม่สุดอยู่บน", "Other boxes and feedback, newest first")}</p></div></div>${texts || `<p class="hint">${L("ยังไม่มีคนพิมพ์ข้อความ", "Nobody has typed anything yet")}</p>`}</section>`;
}

async function load() {
  if (!sb) return card(L("ตอนนี้เปิดผลไม่ได้", "Can't open the results right now"), "");
  const { data } = await sb.auth.getSession();
  if (!data.session)
    return card(
      L("ล็อกอินก่อนนะ", "Please log in first"),
      `<p class="lead">${L("หน้านี้ดูได้เฉพาะแอดมิน ล็อกอิน SAMECOR ด้วยบัญชีแอดมินแล้วกลับมาที่ลิงก์นี้", "Admins only. Log in to SAMECOR with an admin account, then come back to this link.")}</p><a class="btn main" href="/auth?redirect=%2Fsurvey%2Fresults">${L("ล็อกอิน", "Log in")}</a>`,
    );
  const [adm, ...parts] = await Promise.all([
    sb.rpc("survey_admin_results", { _test: IS_TEST }),
    ...DASH_KEYS.map((keys) => sb.rpc("survey_stats", { _keys: keys, _test: IS_TEST, _min: 1 })),
  ]);
  if (adm.error) {
    if (adm.error.code === "42501") return card(L("บัญชีนี้ไม่มีสิทธิ์ดูหน้านี้", "This account can't see this page"), `<p class="lead">${L("หน้านี้ดูได้เฉพาะแอดมิน SAMECOR", "Only SAMECOR admins can see it.")}</p>`);
    return card(L("ยังโหลดผลไม่ได้", "Couldn't load the results"), `<p class="lead">${L("ลองกดอัปเดตหรือเปิดหน้านี้ใหม่อีกครั้ง", "Try opening this page again.")}</p>`);
  }
  const ok = parts.every((p) => !p.error);
  const s = parts.map((p) => p.data as Stats);
  const stats: Stats = ok ? { total: s[0].total, questions: Object.assign({}, ...s.map((x) => x.questions)) } : { total: 0, questions: {} };
  const y = window.scrollY;
  // Keep the lists that were open across an update.
  const open = [...app.querySelectorAll<HTMLButtonElement>(".f-tg")].map((b) => b.getAttribute("aria-expanded") === "true");
  page(adm.data as Admin, stats);
  app.querySelectorAll<HTMLButtonElement>(".f-tg").forEach((b, i) => {
    if (open[i]) b.click();
  });
  window.scrollTo(0, y);
}

app.addEventListener("click", (e) => {
  const el = e.target as HTMLElement;
  if (el.closest("#ad-refresh")) return void load();
  const tg = el.closest<HTMLButtonElement>(".f-tg");
  if (!tg) return;
  const rows = tg.previousElementSibling as HTMLElement | null;
  const openNow = tg.getAttribute("aria-expanded") !== "true";
  if (rows) rows.hidden = !openNow;
  tg.setAttribute("aria-expanded", String(openNow));
  tg.textContent = (openNow ? tg.dataset.less : tg.dataset.more) ?? "";
});

card(L("กำลังโหลดผล…", "Loading results…"), "");
void load();
setInterval(() => {
  if (document.visibilityState === "visible") void load();
}, 60_000);
