import { L, T } from "./i18n";
/**
 * The share sheet of the thank-you page (owner 2026-12-31: one share icon that opens the same popup as the
 * website's share panel, redesign/work/SharePanel.tsx): a preview of the link, the link with Copy, then the
 * places to send it. Apps without a share link open with the link copied and a line on where to paste it.
 */

const enc = encodeURIComponent;
const mobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

type Target = { key: string; label: string; icon: string; href: (url: string, text: string) => string; hint?: string };

const file = (name: string, ext = "svg") => `<img src="/brand-icons/${name}.${ext}" alt="" width="52" height="52">`;
const disc = (bg: string, mark: string) =>
  `<svg aria-hidden="true" viewBox="0 0 52 52" width="52" height="52"><circle cx="26" cy="26" r="26" fill="${bg}"/><g transform="translate(14 14)" fill="#fff">${mark}</g></svg>`;

const X_MARK =
  '<path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" transform="translate(2 2) scale(.84)"/>';
const TIKTOK_MARK =
  '<path d="M14.6 2h3.1c.3 2.3 1.8 3.9 4.1 4.1v3.2c-1.5.1-2.9-.4-4.1-1.2v6.6c0 3.6-2.9 6.3-6.4 6.3S5 18.2 5 14.8s2.9-6.3 6.4-6.3c.3 0 .7 0 1 .1v3.3c-.3-.1-.6-.2-1-.2-1.7 0-3.1 1.3-3.1 3s1.4 3 3.1 3 3.2-1.3 3.2-3z" transform="translate(-1 0)"/>';
const TELEGRAM_MARK =
  '<path d="M2.2 11.4l17.6-6.8c.8-.3 1.6.2 1.3 1.5l-3 14c-.2 1-.8 1.2-1.6.8l-4.5-3.3-2.2 2.1c-.2.2-.5.4-.9.4l.3-4.6 8.4-7.6c.4-.3-.1-.5-.6-.2L6.6 14.3l-4.5-1.4c-1-.3-1-1 .1-1.5z"/>';
const IG_STORY =
  '<svg aria-hidden="true" viewBox="0 0 52 52" width="52" height="52"><defs><linearGradient id="sv-igs" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEDA75"/><stop offset=".35" stop-color="#FA7E1E"/><stop offset=".6" stop-color="#D62976"/><stop offset=".8" stop-color="#962FBF"/><stop offset="1" stop-color="#4F5BD5"/></linearGradient></defs><circle cx="26" cy="26" r="26" fill="#fff"/><circle cx="26" cy="26" r="22.5" fill="none" stroke="url(#sv-igs)" stroke-width="3" stroke-dasharray="10 3.5"/><rect x="17" y="17" width="18" height="18" rx="5.5" fill="none" stroke="url(#sv-igs)" stroke-width="2.2"/><circle cx="26" cy="26" r="4.2" fill="none" stroke="url(#sv-igs)" stroke-width="2.2"/><circle cx="31.3" cy="20.7" r="1.3" fill="url(#sv-igs)"/></svg>';
const MAIL =
  '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#282929" stroke-width="1.4" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/></svg>';
const DOTS =
  '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#282929" stroke-width="1.6" stroke-linecap="round"><circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/></svg>';
const chevron = (up: boolean) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#282929" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"}"/></svg>`;

export const SHARE_ICON =
  '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v11M7.5 8L12 3.5 16.5 8"/><path d="M5 12.5v6a2 2 0 002 2h10a2 2 0 002-2v-6"/></svg>';

const TARGETS: Target[] = [
  { key: "facebook", label: "Facebook", icon: file("facebook"), href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
  { key: "instagram", label: "Instagram", icon: file("instagram"), href: () => "https://www.instagram.com/", hint: "คัดลอกแล้ว วางลิงก์ในแชตหรือโพสต์ได้เลย" },
  { key: "line", label: "LINE", icon: file("line"), href: (u) => `https://social-plugins.line.me/lineit/share?url=${enc(u)}` },
  { key: "x", label: "X", icon: disc("#000000", X_MARK), href: (u, t) => `https://twitter.com/intent/tweet?url=${enc(u)}&text=${enc(t)}` },
  { key: "messenger", label: "Messenger", icon: file("messenger"), href: (u) => (mobile() ? `fb-messenger://share/?link=${enc(u)}` : "https://www.messenger.com/"), hint: "คัดลอกแล้ว วางลิงก์ในแชต Messenger ได้เลย" },
  { key: "ig-story", label: "IG Story", icon: IG_STORY, href: () => (mobile() ? "instagram://story-camera" : "https://www.instagram.com/"), hint: "คัดลอกแล้ว ในสตอรี่ใช้สติกเกอร์ลิงก์แล้ววางได้เลย" },
  { key: "lemon8", label: "Lemon8", icon: file("lemon8", "png"), href: () => "https://www.lemon8-app.com/", hint: "คัดลอกแล้ว วางลิงก์ในโพสต์ Lemon8 ได้เลย" },
  { key: "whatsapp", label: "WhatsApp", icon: file("whatsapp"), href: (u, t) => `https://api.whatsapp.com/send?text=${enc(`${t} ${u}`)}` },
  { key: "telegram", label: "Telegram", icon: disc("#26A5E4", TELEGRAM_MARK), href: (u, t) => `https://t.me/share/url?url=${enc(u)}&text=${enc(t)}` },
  { key: "tiktok", label: "TikTok", icon: disc("#000000", TIKTOK_MARK), href: () => "https://www.tiktok.com/", hint: "คัดลอกแล้ว วางลิงก์ในแคปชันหรือแชต TikTok ได้เลย" },
  { key: "email", label: "อีเมล", icon: MAIL, href: (u, t) => `mailto:?subject=${enc("SAMECOR")}&body=${enc(`${t} ${u}`)}` },
];
const MAIN = 4;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

let opener: HTMLElement | null = null;

async function copyLink(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // fall through to the old way
  }
  const field = document.getElementById("sv-url") as HTMLInputElement | null;
  if (!field) return false;
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  }
}

/** Opens the sheet. `text` goes with the link where the app takes words (X, WhatsApp, Telegram, email). */
export function openShare(opts: { url: string; title: string; text: string; image: string; from: HTMLElement | null; root: HTMLElement }) {
  closeShare();
  opener = opts.from;
  const { url, title, text, image, root } = opts;
  const host = new URL(url).host.replace(/^www\./, "");
  const native = typeof navigator.share === "function";
  const veil = document.createElement("div");
  veil.className = "sv-veil";
  const draw = (more: boolean) => {
    const shown = more ? TARGETS : TARGETS.slice(0, MAIN);
    veil.innerHTML = `<div class="sv-hit" data-sv="close"></div><div class="sv-box" role="dialog" aria-modal="true" aria-labelledby="sv-h">
<button type="button" class="sv-x" data-sv="close" aria-label="${L("ปิด", "Close")}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
<h2 id="sv-h">${L("แชร์", "Share")}</h2>
<div class="sv-card"><span class="sv-pic"><img src="${esc(image)}" alt=""></span><span class="sv-meta"><span class="sv-title">${esc(title)}</span><span class="sv-host">${esc(host)}</span></span></div>
<div class="sv-link"><label class="sr" for="sv-url">${L("ลิงก์", "Link")}</label><input id="sv-url" readonly value="${esc(url)}"><button type="button" data-sv="copy">${L("คัดลอก", "Copy")}</button></div>
<p class="sv-note" id="sv-note" aria-live="polite"></p>
<section class="sv-sec" aria-labelledby="sv-to"><h3 id="sv-to">${L("แชร์ไปยัง", "Share to")}</h3><div class="sv-targets">${shown
      .map(
        (t) =>
          `<a class="sv-t" href="${esc(t.href(url, text))}" target="_blank" rel="noopener noreferrer" data-key="${t.key}"><span class="sv-ic">${t.icon}</span><span class="sv-tl">${esc(T(t.label))}</span></a>`,
      )
      .join("")}${
      more && native ? `<button type="button" class="sv-t" data-sv="native"><span class="sv-ic">${DOTS}</span><span class="sv-tl">${L("แอปอื่น", "Other apps")}</span></button>` : ""
    }<button type="button" class="sv-t" data-sv="more" aria-expanded="${more}"><span class="sv-ic">${chevron(more)}</span><span class="sv-tl">${more ? L("ย่อ", "Less") : L("เพิ่มเติม", "More")}</span></button></div></section></div>`;
  };
  draw(false);
  const say = (s: string) => {
    const n = veil.querySelector("#sv-note");
    if (n) n.textContent = s;
  };
  veil.addEventListener("click", (e) => {
    const el = e.target as HTMLElement;
    const a = el.closest<HTMLAnchorElement>("a.sv-t");
    if (a) {
      const t = TARGETS.find((x) => x.key === a.dataset.key);
      if (t?.hint) void copyLink(url).then((ok) => say(ok ? T(t.hint ?? "") : L("กดคัดลอกลิงก์ก่อน แล้วไปวางในแอป", "Copy the link first, then paste it in the app")));
      return;
    }
    const act = el.closest<HTMLElement>("[data-sv]")?.dataset.sv;
    if (act === "close") closeShare();
    else if (act === "copy") void copyLink(url).then((ok) => say(ok ? L("คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย", "Link copied. Send it to your friends!") : L("กดค้างที่ลิงก์เพื่อคัดลอก", "Press and hold the link to copy it")));
    else if (act === "native") void navigator.share({ title, text, url }).catch(() => undefined);
    else if (act === "more") {
      const more = el.closest("[data-sv]")?.getAttribute("aria-expanded") !== "true";
      draw(more);
      veil.querySelector<HTMLElement>('[data-sv="more"]')?.focus();
    }
  });
  veil.addEventListener("focusin", (e) => {
    if ((e.target as HTMLElement).id === "sv-url") (e.target as HTMLInputElement).select();
  });
  document.body.appendChild(veil);
  document.body.style.overflow = "hidden";
  root.inert = true;
  veil.querySelector<HTMLElement>('[data-sv="copy"]')?.focus();
  history.pushState({ ...(history.state as object | null), share: true }, "");
}

export function shareOpen(): boolean {
  return !!document.querySelector(".sv-veil");
}

export function closeShare(fromHistory = false) {
  const veil = document.querySelector(".sv-veil");
  if (!veil) return;
  veil.remove();
  document.body.style.overflow = "";
  const app = document.getElementById("app");
  if (app) app.inert = false;
  opener?.focus({ preventScroll: true });
  opener = null;
  if (!fromHistory && (history.state as { share?: boolean } | null)?.share) history.back();
}
