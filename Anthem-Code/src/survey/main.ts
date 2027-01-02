import { BUYER, FEE_MAX_LINE, FEE_OK_TOP, MINUTES, NOT_SELLING, OWN_NUMBER, SECTIONS, type IconName, type Question, type Section } from "./questions";
import { DASH_KEYS, dashboard, type Stats } from "./dash";
import { resultImage } from "./resultimage";
import { ART } from "./art";
import { FAN_DEMO, GIFT_DEMO, GIFT_ICON, JOBS_DEMO } from "./demo";
import { personaByKey, personaOf, type Persona } from "./persona";
import { SHARE_ICON, closeShare, openShare, shareOpen } from "./share";
import { L, LANG, T, setLang } from "./i18n";
import "./survey.css";

/**
 * /survey — the community survey (owner 2026-12-31). A small page of its own, like /go: no account needed,
 * one answer per device (a random id kept in localStorage; only its hash reaches the database). Answers go
 * through public.survey_submit, pictures to the private bucket survey-uploads, results come from
 * public.survey_stats. Anything sent from a host other than samecor.com is marked as a test.
 */

const APP_STORE = "https://apps.apple.com/th/app/samecor/id6836398087";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.samecor.app";
const SB_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const IS_TEST = !/^(www\.)?samecor\.com$/.test(location.hostname);
const SOURCE = (new URLSearchParams(location.search).get("src") ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40) || null;

const DEVICE_KEY = "sc-survey-device";
const DONE_KEY = "sc-survey-done";
const DRAFT_KEY = "sc-survey-draft";
const MAX_PICS = 3;

type Value = string | string[];
type State = { step: number; a: Record<string, Value>; err: string; busy: boolean; mine: Record<string, Value>; persona?: Persona };

let st: State = { step: -1, a: {}, err: "", busy: false, mine: {} };
const pics: { file: File; url: string }[] = [];
let stats: Stats | null = null;
let statsFailed = false;
/** True once survey_stats answers with every count (_min 1); the old function only shows counts of 3 or more. */
let exact = false;

const app = document.getElementById("app") as HTMLElement;
const last = SECTIONS.length;

function store(kind: "local" | "session"): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function device(): string {
  const ls = store("local");
  let id = ls?.getItem(DEVICE_KEY) ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    id =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
            (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
          );
    ls?.setItem(DEVICE_KEY, id);
  }
  return id;
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const notSeller = () => st.a.mk_in === NOT_SELLING || st.a.role === BUYER;
const list = (v: Value | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : []);
const answeredWith = (rule: { id: string; values: string[] } | undefined) => !!rule && list(st.a[rule.id]).some((v) => rule.values.includes(v));
const shown = (q: Question) => !(q.seller && notSeller()) && !answeredWith(q.hideIf);
const required = (q: Question) => !!q.req && !answeredWith(q.optionalIf);
const filled = (q: Question) => {
  const v = st.a[q.id];
  const other = String(st.a[`${q.id}_other`] ?? "").trim();
  return (Array.isArray(v) ? v.length > 0 : !!v) || (!!q.other && !!other);
};

/** Kept on the device (not just the tab), so closing an in-app browser half way loses nothing. */
function saveDraft() {
  if (st.step < 0 || st.step >= last) return;
  store("local")?.setItem(DRAFT_KEY, JSON.stringify({ step: st.step, a: st.a, at: Date.now() }));
}

/* ── Icons: flat, one per section ─────────────────────────────────────────── */

/** Flat line icons, one per section, drawn on a 24px grid with no background. */
const ICONS: Record<IconName, string> = {
  // About you: a name badge
  you: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10.8" r="2"/><path d="M5.8 16.2c.6-1.5 1.8-2.3 3.2-2.3s2.6.8 3.2 2.3M14.5 10h3.5M14.5 13.5h3.5"/>',
  // Showcase: a framed picture hung on a wall
  showcase: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><rect x="7" y="8" width="10" height="8" rx=".5"/><path d="M7 15l3-3 2.5 2.5L14 13l3 3"/>',
  // Creators: a paintbrush
  creators: '<path d="M18.4 3.6a2 2 0 012.8 2.8l-8.3 8.3-2.8-2.8z"/><path d="M10 12c-2.3 0-4 1.7-4 4 0 1.2-.8 2.3-2.2 2.8 4.8 1.5 9-.6 9-4z"/>',
  // Events: a ticket
  events: '<path d="M3.5 8.5A1.5 1.5 0 015 7h14a1.5 1.5 0 011.5 1.5v2a2 2 0 000 4v2A1.5 1.5 0 0119 18H5a1.5 1.5 0 01-1.5-1.5v-2a2 2 0 000-4z"/><path d="M15 7v1.6M15 11.7v1.6M15 16.4V18"/>',
  // Marketplace: a shop front with an awning
  market: '<path d="M3.5 9.5L5 4.5h14l1.5 5"/><path d="M3.5 9.5a2.1 2.1 0 004.2 0 2.1 2.1 0 004.3 0 2.1 2.1 0 004.3 0 2.1 2.1 0 004.2 0"/><path d="M5 11.8v7.7h14v-7.7M10 19.5V15h4v4.5"/>',
  // Community: two speech bubbles
  chat: '<g transform="translate(1.2 1.2) scale(.9)"><path d="M4 5.5h11a2 2 0 012 2v5a2 2 0 01-2 2H9l-3.5 3v-3H4a2 2 0 01-2-2v-5a2 2 0 012-2z"/><path d="M19 9.5h1a2 2 0 012 2v4.5a2 2 0 01-2 2h-1v2.5L16 18"/></g>',
  // Future features (fan club, gifts): a heart with a spark
  future: '<path d="M12 18s-7-4.3-7-9.2A3.8 3.8 0 0112 6.5a3.8 3.8 0 017 2.3c0 4.9-7 9.2-7 9.2z"/><path d="M19.5 1.5v4.5M17.25 3.75h4.5"/>',
  // Suggestions: a light bulb
  idea: '<path d="M9 19h6M10 21.5h4"/><path d="M12 2.5a6.5 6.5 0 00-3.9 11.7c.7.5 1.1 1.3 1.2 2.3h5.4c.1-1 .5-1.8 1.2-2.3A6.5 6.5 0 0012 2.5z"/>',
};
const icon = (name: IconName) =>
  `<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg></span>`;

/* ── Pieces ───────────────────────────────────────────────────────────────── */

function devices(s: Section): string {
  if (!s.shot) return "";
  const { pc, phones, note } = s.shot;
  const phone = (f: string) =>
    `<button type="button" class="phone" data-zoom="${f}" aria-label="${L(`ดูภาพหน้า ${esc(s.name)} บนมือถือให้ใหญ่ขึ้น`, `Enlarge the ${esc(s.name)} phone picture`)}"><img src="/survey-shots/${f}.jpg" alt="" width="360" height="${pc ? 740 : 572}" loading="lazy"></button>`;
  return `<figure class="devices${pc ? "" : " row"}">${
    pc
      ? `<div class="laptop"><button type="button" class="scr" data-zoom="${pc}" aria-label="${L(`ดูภาพหน้า ${esc(s.name)} บนคอมพิวเตอร์ให้ใหญ่ขึ้น`, `Enlarge the ${esc(s.name)} computer picture`)}"><img src="/survey-shots/${pc}.jpg" alt="" width="880" height="550"></button><div class="base"></div></div>`
      : ""
  }<div class="phones">${phones.map(phone).join("")}</div></figure><p class="hint center">${note ? `${esc(T(note))} · ` : ""}${HOVER ? L("คลิกภาพเพื่อดูใหญ่", "Click a picture to enlarge") : L("แตะภาพเพื่อดูใหญ่", "Tap a picture to enlarge")}</p>`;
}

function progress(): string {
  const pct = Math.round(((st.step + 1) / last) * 100);
  const nextName = SECTIONS[st.step + 1]?.name;
  return `<div class="prog"><span>${L(`หมวด ${st.step + 1} จาก ${last}`, `Part ${st.step + 1} of ${last}`)}</span><span>${nextName ? `${L("ต่อไป", "Next")}: ${esc(T(nextName))}` : L("หมวดสุดท้าย", "Last part")}</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${L("ความคืบหน้า", "Progress")}"><i style="width:${pct}%"></i></div>`;
}

function question(q: Question): string {
  if (q.t === "info")
    return `<div class="card info${paused ? " paused" : ""}"><p class="tag">${L("ไอเดียฟีเจอร์", "Feature idea")}</p><h3>${esc(T(q.q))}</h3>${q.slogan ? `<p class="slogan">${esc(T(q.slogan))}</p>` : ""}<p>${esc(T(q.hint ?? ""))}</p>${
      q.demo === "jobs"
        ? JOBS_DEMO()
        : q.demo
          ? `${q.demo === "fan" ? FAN_DEMO() : GIFT_DEMO()}<button type="button" class="pause" data-pause aria-pressed="${paused}">${paused ? L("เล่นภาพต่อ", "Play") : L("หยุดภาพ", "Pause")}</button>`
          : ""
    }${q.note2 ? `<p class="hint small">${esc(T(q.note2))}</p>` : ""}</div>`;
  const v = st.a[q.id];
  let body = "";
  if (q.t === "one" || q.t === "many") {
    const picked = list(v);
    const full = !!q.max && q.t === "many" && picked.length >= q.max;
    const opts = [...(q.o ?? []), ...(q.num ? [OWN_NUMBER] : [])];
    body = `<div class="opts" role="${q.t === "one" ? "radiogroup" : "group"}" aria-labelledby="l-${q.id}"${q.hint ? ` aria-describedby="h-${q.id}"` : ""}${required(q) ? ' aria-required="true"' : ""}>${opts
      .map((o, i) => {
        const on = picked.includes(o);
        const off = full && !on;
        return `<label class="opt${on ? " on" : ""}${off ? " off" : ""}"><input${i === 0 && required(q) ? ' aria-required="true"' : ""} type="${q.t === "one" ? "radio" : "checkbox"}" name="${q.id}" id="${q.id}-${i}" data-q="${q.id}" value="${esc(o)}"${on ? " checked" : ""}${off ? " disabled" : ""}>${q.pics?.[o] ? `<svg class="gi" viewBox="-14 -14 28 28" aria-hidden="true">${GIFT_ICON[q.pics[o]]}</svg>` : ""}<span>${esc(T(o))}</span></label>`;
      })
      .join("")}</div>`;
    if (q.num)
      body += `<div class="num${v === OWN_NUMBER ? " show" : ""}"><input type="number" inputmode="decimal" min="0" max="${q.num.unit === "%" ? 100 : 100000}" step="any" id="${q.id}-n" data-n="${q.id}" placeholder="${esc(T(q.num.placeholder))}" value="${esc(st.a[`${q.id}_n`] ?? "")}" aria-label="${L("ตัวเลขที่ใส่เอง", "Your own number")} (${esc(T(q.num.unit))})"><span>${esc(T(q.num.unit))}</span></div>`;
    if (q.other)
      body += `<input type="text" class="line" id="${q.id}-other" data-other="${q.id}" maxlength="120" placeholder="${L("อื่นๆ พิมพ์ได้เลย", "Other, type here")}" value="${esc(st.a[`${q.id}_other`] ?? "")}" aria-label="${esc(T(q.q))} ${L("อื่นๆ", "other")}">`;
  } else if (q.t === "text") {
    body = `<textarea id="${q.id}" data-t="${q.id}" aria-labelledby="l-${q.id}" rows="3" maxlength="2000" placeholder="${L("คำตอบของคุณ", "Your answer")}">${esc(v ?? "")}</textarea>${q.note ? `<p class="hint small priv"><span class="req" aria-hidden="true">*</span> ${esc(T(q.note))}</p>` : ""}`;
  } else if (q.t === "email") {
    body = `<input type="email" class="line" id="${q.id}" data-t="${q.id}" aria-labelledby="l-${q.id}" maxlength="254" autocomplete="email" placeholder="you@email.com" value="${esc(v ?? "")}">`;
  } else if (q.t === "img") {
    body = `<div class="pics">${pics
      .map((p, k) => `<div class="pic"><img src="${p.url}" alt="${L("รูปที่", "Picture")} ${k + 1}"><button type="button" class="x" data-x="${k}" aria-label="${L(`เอารูปที่ ${k + 1} ออก`, `Remove picture ${k + 1}`)}">×</button></div>`)
      .join("")}${
      pics.length < MAX_PICS
        ? `<label class="add"><input type="file" accept="image/*" multiple id="pics-in"><span>${L("+ เพิ่มรูป", "+ Add")}</span></label>`
        : ""
    }</div>`;
  }
  const count = q.max && q.t === "many" ? ` · ${L("เลือกแล้ว", "picked")} ${list(v).length}/${q.max}` : "";
  return `<div class="card q" id="c-${q.id}">${q.side ? `<p class="side${q.side === "ฝั่งศิลปิน" || q.side === "ฝั่งคนขาย" ? " art" : ""}">${esc(T(q.side))}</p>` : ""}<p class="qt" id="l-${q.id}">${esc(T(q.q))}${required(q) ? ` <span class="req" aria-hidden="true">*</span><span class="sr">(${L("ต้องตอบ", "required")})</span>` : ""}</p>${q.hint ? `<p class="hint" id="h-${q.id}">${esc(T(q.hint))}<span class="cnt">${count}</span></p>` : ""}${body}</div>`;
}

const DASH_TITLE = () => L("คนในคอมมูนิตี้คิดยังไง", "What the community thinks");

function results(): string {
  if (statsFailed) return `<div class="card dash"><h2>${DASH_TITLE()}</h2><p class="hint">${L("ยังโหลดผลไม่ได้ ลองเปิดหน้านี้ใหม่อีกครั้ง", "Couldn't load the results. Try opening this page again.")}</p></div>`;
  if (!stats) return `<div class="card dash"><h2>${DASH_TITLE()}</h2><p class="hint">${L("กำลังโหลดผล…", "Loading results…")}</p></div>`;
  return `<h2 class="dtitle">${DASH_TITLE()}</h2>${dashboard({ stats, mine: st.mine, persona: st.persona, exact }, IS_TEST)}`;
}

/* ── Pages ────────────────────────────────────────────────────────────────── */

// Large Android tablets send a desktop user agent ("Linux", no "Android"), so touch tells them apart.
const ANDROID = /android/i.test(navigator.userAgent) || (/Linux/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const HOVER = matchMedia("(hover: hover) and (pointer: fine)").matches;
const smooth = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
let zoomFrom: HTMLElement | null = null;
let paused = false;

/** A picture of the site, full screen; a tap anywhere or Esc closes it. */
function openZoom(name: string, from: HTMLElement | null, push = true) {
  if (!/^[a-z0-9-]+$/.test(name)) return;
  zoomFrom = from;
  if (push) history.pushState({ step: st.step, zoom: name }, "");
  const box = document.createElement("div");
  box.className = "zoom";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", L("ภาพหน้าเว็บ", "Website picture"));
  box.innerHTML = `<img src="/survey-shots/${name}.jpg" alt="${L("ภาพตัวอย่างหน้าเว็บ SAMECOR", "A SAMECOR page")}"><button type="button" id="zoom-close" aria-label="${L("ปิด", "Close")}">×</button>`;
  box.addEventListener("click", () => closeZoom());
  document.body.appendChild(box);
  document.body.style.overflow = "hidden";
  app.inert = true;
  (box.querySelector("#zoom-close") as HTMLButtonElement | null)?.focus();
}
function closeZoom(fromHistory = false) {
  const box = document.querySelector(".zoom");
  if (!box) return;
  box.remove();
  document.body.style.overflow = "";
  app.inert = false;
  zoomFrom?.focus({ preventScroll: true });
  zoomFrom = null;
  if (!fromHistory && (history.state as { zoom?: string } | null)?.zoom) history.back();
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (shareOpen()) closeShare();
  else closeZoom();
});

// The phone's back button steps back through the survey (and closes a picture) instead of leaving the page.
window.addEventListener("popstate", (e) => {
  const s = (e.state as { step?: number } | null)?.step;
  if (shareOpen()) {
    closeShare(true);
    return;
  }
  if (document.querySelector(".zoom")) {
    closeZoom(true);
    return;
  }
  if (typeof s === "number" && s !== st.step && st.step < last) go(s, false);
});

// The stores' own badges (the same files as /go), so the logos are exactly Apple's and Google's.
const APPLE_BTN = () => `<a class="badge" href="${APP_STORE}" target="_blank" rel="noopener"><img src="/go/badges/app-store.png" alt="${L("ดาวน์โหลดบน App Store", "Download on the App Store")}" width="317" height="108"></a>`;
const PLAY_BTN = () => `<a class="badge" href="${PLAY_STORE}" target="_blank" rel="noopener"><img src="/go/badges/google-play.png" alt="${L("ดาวน์โหลดบน Google Play", "Get it on Google Play")}" width="416" height="144"></a>`;
const IN_APP = navigator.userAgent.includes("SamecorApp");
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const DESKTOP = HOVER && !ANDROID && !IOS;

/** Both store badges on every device (owner 2026-12-31: "ขึ้นปุ่มแอปให้ครบเลยไม่ว่าใช้อะไร"); a desktop also gets the QR. */
function getApp(): string {
  if (IN_APP) return "";
  if (DESKTOP)
    return `<div class="qr"><img src="/survey-shots/app-qr.svg" alt="${L("QR โหลดแอป SAMECOR", "QR code for the SAMECOR app")}" width="112" height="112"><div><p class="qt">${L("โหลดแอปลงมือถือ", "Get the app on your phone")}</p><p class="hint">${L("สแกน QR ด้วยกล้องมือถือ หรือกดป้ายด้านล่าง", "Scan the QR code with your phone camera, or use a badge below")}</p><div class="stores">${APPLE_BTN()}${PLAY_BTN()}</div></div></div>`;
  return `<div class="stores">${APPLE_BTN()}${PLAY_BTN()}</div>`;
}

/** The web button and share, at the top of the thank-you page and again at its end (owner 2027-01-01: no scrolling back up). */
function goRow(id: string): string {
  return `<div class="go-row"><a class="btn main" href="/">${IN_APP ? L("กลับไปหน้าแรก SAMECOR", "Back to SAMECOR home") : L("ไปที่เว็บ SAMECOR", "Go to SAMECOR")}</a><button type="button" class="btn icon" id="${id}" aria-label="${L("แชร์ชวนเพื่อนมาร่วมสร้าง", "Share with friends")}" title="${L("แชร์", "Share")}">${SHARE_ICON}</button></div>`;
}

/** "คุณเป็นสายไหน": shown above the results once the answers are in. */
function personaCard(): string {
  const p = st.persona;
  if (!p) return "";
  return `<div class="card persona"><p class="pk">${L("ผลของคุณ", "Your result")}</p><span class="pico">${ART[p.key] ?? ""}</span><p class="pyou">${L("คุณคือ", "You are")}</p><h2>${esc(T(p.name))}</h2>${LANG === "en" ? "" : `<p class="pen" lang="en">${esc(p.en)}</p>`}<p class="pline">${esc(T(p.line))}</p><p class="hint small">${L("ดูจากคำตอบของคุณ เพื่อความสนุกเท่านั้น", "Based on your answers, just for fun")}</p><button type="button" class="btn ghost" id="save-img">${SAVE_ICON}${L("บันทึกภาพผลไว้แชร์", "Save my result to share")}</button></div>`;
}

function draw() {
  if (st.step === -1) {
    app.innerHTML = `<button type="button" class="cover" id="go-cover" aria-label="${L("เริ่มตอบแบบสอบถาม", "Start the survey")}"><img src="/survey-shots/${LANG === "en" ? "og-en" : "og"}.jpg?v=3" alt="${L("ช่วยกันออกแบบ SAMECOR ที่คนสายศิลปะอยากได้", "Help us design SAMECOR the way artists want it")}" width="1200" height="630" fetchpriority="high"></button><div class="card head"><p class="tag">${L("สำหรับคนสายศิลปะ ออกแบบ และคนที่รักงานศิลปะ", "For artists, designers and art lovers")}</p><h1>${L("มาร่วมสร้างคอมมูนิตี้ที่เราอยากได้ด้วยกัน", "Let's build the community we want, together")}</h1><p class="lead">${L("SAMECOR คือพื้นที่ของคนทำงานศิลปะและออกแบบไทย ลงผลงาน หาครีเอเตอร์ และดูอีเวนต์ได้ในที่เดียว บอกเราหน่อยว่าคุณอยากเห็นอะไร ทุกคำตอบจะถูกนำไปออกแบบฟีเจอร์จริง ไม่มีถูกหรือผิด", "SAMECOR is a home for Thai artists and designers: post your work, find creators and see events in one place. Tell us what you'd like to see. Every answer goes into designing real features, and there are no right or wrong answers.")}</p><div class="meta"><span>${T(MINUTES)}</span><span>${L("ไม่ถามชื่อ", "No name needed")}</span></div><p class="hint"><span class="req">*</span> ${L("คือข้อที่ต้องตอบ ข้อที่เหลือข้ามได้", "marks a required question. You can skip the rest.")}</p></div>
<div class="nav"><button class="main wide" id="go" type="button">${L("เริ่มตอบแบบสอบถาม", "Start the survey")}<svg class="arrow" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
<p class="foot">${L("คำตอบใช้เพื่อพัฒนา SAMECOR เท่านั้น", "Answers are used only to improve SAMECOR")}<br>${L("ติดต่อ", "Contact")} info@samecor.com · <a href="/legal/privacy">${L("นโยบายความเป็นส่วนตัว", "Privacy policy")}</a></p>`;
    return;
  }
  if (st.step >= last) {
    app.innerHTML = `<div class="card head thanks"><img class="logo" src="/brand/logo-horizontal-black.svg" alt="SAMECOR" width="150" height="30"><div class="ok" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h1>${L("ขอบคุณที่มาร่วมสร้าง SAMECOR ด้วยกัน", "Thank you for helping build SAMECOR")}</h1><p class="lead">${L("ดูด้านล่างว่าคนอื่นคิดเหมือนคุณไหม แล้วมาเจอกันใน SAMECOR", "See below whether others think like you, then come and join us on SAMECOR")}</p>
${getApp()}
${goRow("share")}<p class="hint" id="note" aria-live="polite"></p></div>${personaCard()}<div id="dash">${results()}</div><div class="card end">${getApp()}${goRow("share-end")}</div>`;
    return;
  }
  const s = SECTIONS[st.step];
  app.innerHTML = `${progress()}<div class="card sec"><div class="sh">${icon(s.icon)}<div><h2 tabindex="-1" id="sec-title">${esc(T(s.name))}</h2><p class="lead">${esc(T(s.desc))}</p></div></div>${devices(s)}</div>${s.qs
    .filter(shown)
    .map(question)
    .join("")}${st.err ? `<p class="err" role="alert">${esc(st.err)}</p>` : ""}<div class="nav"><button type="button" id="back" aria-label="${L("ย้อนกลับ", "Back")}">←</button><button type="button" class="main wide" id="next"${st.busy ? " disabled" : ""}>${st.busy ? L("กำลังส่ง…", "Sending…") : st.step === last - 1 ? L("ส่งคำตอบ", "Submit") : L("ถัดไป", "Next")}</button></div>`;
}

function go(step: number, push = true) {
  st.step = step;
  st.err = "";
  draw();
  window.scrollTo(0, 0);
  if (push && step >= 0 && step < last) history.pushState({ step }, "");
  if (step >= last) history.replaceState({ step }, "");
  document.getElementById("sec-title")?.focus({ preventScroll: true });
  saveDraft();
  if (step >= last) loadStats();
}

/* ── Server ───────────────────────────────────────────────────────────────── */

async function rpc<T>(fn: string, body: unknown): Promise<T> {
  if (!SB_URL || !SB_KEY) throw new Error(L("ตอนนี้ส่งคำตอบไม่ได้ ลองใหม่อีกครั้ง", "Can't send right now. Please try again."));
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const msg = String((data as { message?: string } | null)?.message ?? "");
    throw new Error(msg || L("ส่งไม่สำเร็จ ลองใหม่อีกครั้ง", "Couldn't send. Please try again."));
  }
  return data as T;
}

function answers(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of SECTIONS)
    for (const q of s.qs) {
      if (!shown(q) || q.t === "info" || q.t === "img") continue;
      const v = st.a[q.id];
      if (Array.isArray(v) ? v.length : typeof v === "string" && v.trim()) out[q.id] = Array.isArray(v) ? v : v.trim();
      const other = st.a[`${q.id}_other`];
      if (q.other && typeof other === "string" && other.trim()) out[`${q.id}_other`] = other.trim().slice(0, 120);
      const n = st.a[`${q.id}_n`];
      if (q.num && v === OWN_NUMBER && typeof n === "string" && n.trim()) out[`${q.id}_n`] = Number(n);
    }
  if (pics.length) out.pics = pics.length;
  out.type = personaOf(st.a as Record<string, string | string[]>).key;
  if (SOURCE) out.src = SOURCE;
  return out;
}

/** Shrinks a picture to at most 1280 px a side as JPEG, so it fits the bucket's 3 MB limit. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("picture"))), "image/jpeg", 0.8));
}

async function upload(id: string): Promise<number> {
  let failed = 0;
  for (let i = 0; i < pics.length; i++) {
    try {
      const blob = await shrink(pics[i].file);
      note(L(`กำลังส่งรูป ${i + 1}/${pics.length}…`, `Sending picture ${i + 1}/${pics.length}…`));
      const res = await fetch(`${SB_URL}/storage/v1/object/survey-uploads/${id}/${i + 1}.jpg`, {
        signal: AbortSignal.timeout?.(30000),
        method: "POST",
        headers: { apikey: SB_KEY ?? "", Authorization: `Bearer ${SB_KEY}`, "Content-Type": "image/jpeg", "x-upsert": "false" },
        body: blob,
      });
      if (!res.ok) failed++;
    } catch {
      failed++;
    }
  }
  return failed;
}

async function submit() {
  st.busy = true;
  draw();
  try {
    const sent = answers();
    const id = await rpc<string>("survey_submit", { _device: device(), _answers: sent, _source: SOURCE, _test: IS_TEST });
    const failed = pics.length ? await upload(id) : 0;
    st.mine = { ...st.a };
    st.persona = personaOf(st.a as Record<string, string | string[]>);
    store("local")?.setItem(DONE_KEY, JSON.stringify({ at: Date.now(), mine: pick(st.a), persona: st.persona.key }));
    store("local")?.removeItem(DRAFT_KEY);
    st.busy = false;
    go(last);
    if (failed) note(L(`ส่งคำตอบแล้ว แต่ส่งรูปไม่สำเร็จ ${failed} รูป`, `Answers sent, but ${failed} picture(s) didn't upload`));
  } catch (e) {
    st.busy = false;
    const msg = e instanceof Error ? e.message : "";
    if (msg.startsWith("DONE:")) {
      store("local")?.setItem(DONE_KEY, JSON.stringify({ at: Date.now(), mine: {} }));
      go(last);
      note(L("คุณตอบแบบสอบถามนี้ไปแล้ว ขอบคุณมาก", "You've already answered this survey. Thank you!"));
      return;
    }
    st.err = msg.replace(/^(INVALID|RATE_LIMIT):\s*/, "") || L("ส่งไม่สำเร็จ ลองใหม่อีกครั้ง", "Couldn't send. Please try again.");
    draw();
  }
}

/** The answers the results mark as "คุณ". */
function pick(a: Record<string, Value>): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const k of DASH_KEYS.flat()) if (a[k]) out[k] = a[k];
  return out;
}

async function loadStats() {
  try {
    let parts: Stats[];
    try {
      parts = await Promise.all(DASH_KEYS.map((keys) => rpc<Stats>("survey_stats", { _keys: keys, _test: IS_TEST, _min: 1 })));
      exact = true;
    } catch {
      parts = await Promise.all(DASH_KEYS.map((keys) => rpc<Stats>("survey_stats", { _keys: keys, _test: IS_TEST })));
      exact = false;
    }
    stats = { total: parts[0].total, questions: Object.assign({}, ...parts.map((x) => x.questions)) };
    statsFailed = false;
  } catch {
    statsFailed = true;
  }
  const dash = document.getElementById("dash");
  if (st.step >= last && dash) dash.innerHTML = results();
}

function note(text: string) {
  const el = document.getElementById("note");
  if (el) el.textContent = text;
}

/* ── Events ───────────────────────────────────────────────────────────────── */

function next() {
  const s = SECTIONS[st.step];
  const miss = s.qs.filter(shown).find((q) => required(q) && !filled(q));
  const numMiss = s.qs.filter(shown).find((q) => q.num && st.a[q.id] === OWN_NUMBER && !String(st.a[`${q.id}_n`] ?? "").trim());
  const bad = miss ?? numMiss;
  if (bad) {
    st.err = miss ? L("ยังมีข้อที่ต้องตอบ (มีเครื่องหมาย *)", "Some required questions (marked *) still need an answer") : L("ใส่ตัวเลขในช่องอื่นๆ ด้วย", "Please type a number in the Other box");
    draw();
    const missing = s.qs.filter(shown).filter((q) => (required(q) && !filled(q)) || q === numMiss);
    for (const q of missing) {
      const c = document.getElementById(`c-${q.id}`);
      c?.classList.add("bad");
      c?.querySelector(".opts,textarea,input.line")?.setAttribute("aria-invalid", "true");
      c?.insertAdjacentHTML("beforeend", `<p class="cerr">${q === numMiss && !(required(q) && !filled(q)) ? L("ใส่ตัวเลขด้วย", "Type a number") : L("ข้อนี้ต้องตอบ", "This one is required")}</p>`);
    }
    const c = document.getElementById(`c-${bad.id}`);
    c?.scrollIntoView({ block: "center", behavior: smooth() });
    c?.querySelector<HTMLElement>(bad === numMiss ? ".num input" : "input,textarea")?.focus({ preventScroll: true });
    return;
  }
  // The fee where a seller would stop should not be below the fee they said is fine.
  const okTop = FEE_OK_TOP[String(st.a.mk_fee_ok ?? "")];
  const stopAt = FEE_MAX_LINE[String(st.a.mk_fee_max ?? "")];
  if (s.qs.some((q) => q.id === "mk_fee_max") && shown(s.qs.find((q) => q.id === "mk_fee_max") as Question) && okTop && stopAt && stopAt < okTop) {
    st.err = L("สองข้อเรื่องค่าธรรมเนียมยังไม่ตรงกัน ลองเช็กอีกครั้ง", "Your two fee answers don't match. Please check them again.");
    draw();
    const c = document.getElementById("c-mk_fee_max");
    c?.classList.add("bad");
    c?.insertAdjacentHTML("beforeend", `<p class="cerr">${L(`คุณบอกว่าโอเคถึง ${okTop}% แต่จะเลิกขายเมื่อเกิน ${stopAt}% เลือกใหม่ได้`, `You said up to ${okTop}% is fine, but you'd stop above ${stopAt}%. You can pick again.`)}</p>`);
    c?.scrollIntoView({ block: "center", behavior: smooth() });
    return;
  }
  const mail = String(st.a.mail ?? "").trim();
  if (s.qs.some((q) => q.id === "mail") && mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
    st.err = L("อีเมลดูไม่ถูกต้อง แก้หรือเว้นว่างไว้ก็ได้", "That email doesn't look right. Fix it or leave it blank.");
    draw();
    return;
  }
  if (st.step === last - 1) void submit();
  else go(st.step + 1);
}

app.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "pics-in") {
    let skipped = 0;
    for (const f of Array.from(t.files ?? []).slice(0, MAX_PICS - pics.length)) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 20 * 1024 * 1024) {
        skipped++;
        continue;
      }
      pics.push({ file: f, url: URL.createObjectURL(f) });
    }
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
    if (skipped) {
      st.err = L(`ใช้รูปนี้ไม่ได้ ${skipped} รูป ลองเลือกรูป JPG หรือ PNG ที่ไม่เกิน 20 MB`, `${skipped} picture(s) can't be used. Try a JPG or PNG under 20 MB.`);
      document.getElementById("c-pics")?.insertAdjacentHTML("beforeend", `<p class="cerr">${esc(st.err)}</p>`);
      st.err = "";
    }
    return;
  }
  const id = t.dataset.q;
  if (!id) return;
  const q = SECTIONS.flatMap((s) => s.qs).find((x) => x.id === id);
  if (!q) return;
  const before = SECTIONS[st.step]?.qs.filter(shown).map((x) => `${x.id}${required(x) ? "*" : ""}`).join() ?? "";
  if (q.t === "one") st.a[id] = t.value;
  else {
    let set = new Set(list(st.a[id]));
    if (t.checked) {
      // A choice that stands alone ("ยังไม่เคยขาย") clears the others, and the others clear it.
      if (q.only?.includes(t.value)) set = new Set();
      else for (const o of q.only ?? []) set.delete(o);
      set.add(t.value);
    } else set.delete(t.value);
    st.a[id] = [...set];
  }
  st.err = "";
  const after = SECTIONS[st.step]?.qs.filter(shown).map((x) => `${x.id}${required(x) ? "*" : ""}`).join() ?? "";
  const focusId = t.id;
  if (before === after) {
    // Only this question changed: redraw its card alone, so the page does not jump and focus stays put.
    const card = document.getElementById(`c-${id}`);
    if (card) card.outerHTML = question(q);
    app.querySelector(".err")?.remove();
  } else {
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
  }
  if (q.num && st.a[id] === OWN_NUMBER) document.getElementById(`${id}-n`)?.focus();
  else document.getElementById(focusId)?.focus({ preventScroll: true });
  saveDraft();
});

app.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.n) {
    st.a[`${t.dataset.n}_n`] = t.value;
    if (t.value && st.a[t.dataset.n] !== OWN_NUMBER) {
      st.a[t.dataset.n] = OWN_NUMBER;
      app.querySelectorAll<HTMLInputElement>(`input[name="${t.dataset.n}"]`).forEach((r) => {
        r.checked = r.value === OWN_NUMBER;
        r.closest(".opt")?.classList.toggle("on", r.checked);
      });
    }
  } else if (t.dataset.other) st.a[`${t.dataset.other}_other`] = t.value;
  else if (t.dataset.t) st.a[t.dataset.t] = t.value;
  saveDraft();
});

app.addEventListener("click", (e) => {
  const el = e.target as HTMLElement;
  const tg = el.closest<HTMLButtonElement>(".f-tg");
  if (tg) {
    const rows = tg.previousElementSibling as HTMLElement | null;
    const open = tg.getAttribute("aria-expanded") !== "true";
    if (rows) rows.hidden = !open;
    tg.setAttribute("aria-expanded", String(open));
    tg.textContent = (open ? tg.dataset.less : tg.dataset.more) ?? "";
    // Closing from the bottom: keep the button where the eye is.
    if (!open && tg.getBoundingClientRect().top < 0) tg.scrollIntoView({ block: "center" });
    return;
  }
  const x = el.closest<HTMLElement>("[data-x]");
  if (x) {
    const [gone] = pics.splice(Number(x.dataset.x), 1);
    if (gone) URL.revokeObjectURL(gone.url);
    draw();
    return;
  }
  const z = el.closest<HTMLElement>("[data-zoom]");
  if (z) {
    openZoom(z.dataset.zoom ?? "", z);
    return;
  }
  if (el.closest("[data-pause]")) {
    paused = !paused;
    app.querySelectorAll(".card.info").forEach((c) => c.classList.toggle("paused", paused));
    app.querySelectorAll<HTMLButtonElement>("[data-pause]").forEach((b) => {
      b.textContent = paused ? L("เล่นภาพต่อ", "Play") : L("หยุดภาพ", "Pause");
      b.setAttribute("aria-pressed", String(paused));
    });
    return;
  }
  const id = el.closest("button")?.id;
  if (id === "save-img" && st.persona) {
    void saveImage(st.persona, el.closest("button"));
    return;
  }
  if (id === "go" || id === "go-cover") go(0);
  else if (id === "next") next();
  else if (id === "back") go(st.step - 1);
  else if (id === "zoom-close") closeZoom();
  else if (id === "share" || id === "share-end") {
    const p = st.persona;
    openShare({
      url: `${location.origin}/survey?src=friend`,
      title: L("มาร่วมสร้างคอมมูนิตี้ที่เราอยากได้ด้วยกัน", "Let's build the community we want, together"),
      text: p ? L(`ฉันเป็น${p.name} แล้วคุณเป็นสายไหน มาตอบแบบสอบถาม SAMECOR กัน`, `I'm ${T(p.name)}. Which type are you? Take the SAMECOR survey`) : L("มาร่วมสร้างคอมมูนิตี้สายศิลปะและออกแบบไทยกัน", "Help build a community for Thai art and design"),
      image: `${location.origin}/survey-shots/og.jpg`,
      from: el.closest("button"),
      root: app,
    });
  }
});

const SAVE_ICON =
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>';

/** Makes the result picture, then shares it as a file where the phone allows, or shows it to save by a long press. */
async function saveImage(p: Persona, from: HTMLButtonElement | null) {
  if (from) from.disabled = true;
  try {
    const blob = await resultImage(p, location.host);
    const file = new File([blob], `samecor-${p.key}.png`, { type: "image/png" });
    const text = L(`ฉันเป็น${p.name} แล้วคุณเป็นสายไหน ${location.origin}/survey?src=card`, `I'm ${T(p.name)}. Which type are you? ${location.origin}/survey?src=card`);
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(blob);
    const box = document.createElement("div");
    box.className = "zoom imgsave";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", L("ภาพผลของคุณ", "Your result picture"));
    box.innerHTML = `<div class="isv"><img src="${url}" alt="${esc(T(p.name))}"><p>${HOVER ? L("กดปุ่มด้านล่างเพื่อดาวน์โหลด", "Use the button below to download") : L("กดค้างที่รูปเพื่อบันทึก หรือกดปุ่มด้านล่าง", "Press and hold the picture to save it, or use the button below")}</p><a class="btn main" href="${url}" download="samecor-${p.key}.png">${L("ดาวน์โหลดภาพ", "Download picture")}</a><button type="button" class="btn" id="isv-close">${L("ปิด", "Close")}</button></div>`;
    box.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      if (t === box || t.id === "isv-close") {
        box.remove();
        URL.revokeObjectURL(url);
        app.inert = false;
        from?.focus();
      }
    });
    document.body.appendChild(box);
    app.inert = true;
    (box.querySelector("#isv-close") as HTMLButtonElement | null)?.focus();
  } catch {
    note(L("ทำภาพไม่สำเร็จ ลองแคปหน้าจอแทนได้", "Couldn't make the picture. A screenshot works too."));
  } finally {
    if (from) from.disabled = false;
  }
}

/* ── Language ─────────────────────────────────────────────────────────────── */

// A switch in the corner on every screen (owner 2026-12-31). Answers stay in Thai underneath.
const langBtn = document.createElement("div");
langBtn.className = "lang";
langBtn.setAttribute("role", "group");
langBtn.setAttribute("aria-label", "ภาษา / Language");
const drawLang = () => {
  langBtn.innerHTML = (["th", "en"] as const)
    .map((l) => `<button type="button" data-lang="${l}" aria-pressed="${LANG === l}" lang="${l}">${l === "th" ? "ไทย" : "EN"}</button>`)
    .join("");
};
drawLang();
langBtn.addEventListener("click", (e) => {
  const l = (e.target as HTMLElement).closest<HTMLElement>("[data-lang]")?.dataset.lang;
  if ((l !== "th" && l !== "en") || l === LANG) return;
  setLang(l);
  drawLang();
  document.title = L("แบบสอบถาม SAMECOR · มาร่วมสร้างคอมมูนิตี้ที่เราอยากได้ด้วยกัน", "SAMECOR survey · Let's build the community we want, together");
  const y = window.scrollY;
  draw();
  window.scrollTo(0, y);
});
app.before(langBtn);
if (LANG === "en") document.title = "SAMECOR survey · Let's build the community we want, together";

/* ── Start ────────────────────────────────────────────────────────────────── */

// Test sites only: ?again starts over on this device, so the page can be checked more than once.
if (IS_TEST && new URLSearchParams(location.search).has("again")) {
  store("local")?.removeItem(DONE_KEY);
  store("local")?.removeItem(DRAFT_KEY);
  store("local")?.removeItem(DEVICE_KEY);
}
const done = store("local")?.getItem(DONE_KEY);
if (done) {
  try {
    const d = JSON.parse(done) as { mine?: Record<string, Value>; persona?: string };
    st.mine = d.mine ?? {};
    st.persona = personaByKey(d.persona);
  } catch {
    st.mine = {};
  }
  st.step = last;
  draw();
  loadStats();
} else {
  try {
    const d = JSON.parse(store("local")?.getItem(DRAFT_KEY) ?? "null") as { step?: number; a?: Record<string, Value>; at?: number } | null;
    const fresh = (d?.at ?? 0) > Date.now() - 7 * 24 * 3600 * 1000;
    if (d && fresh && typeof d.step === "number" && d.step >= 0 && d.step < last) st = { ...st, step: d.step, a: d.a ?? {} };
  } catch {
    // start fresh
  }
  draw();
}
history.replaceState({ step: st.step }, "");
