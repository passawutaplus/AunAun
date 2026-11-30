/**
 * SAMECOR email layout v2 (2026-11-29) — matches the "SAMECOR Email Wireframes" canvas:
 * logo header, editorial body (overline · title · copy), and the shared "Gallery Label" footer
 * (tagline · app badges · contact · one short legal line).
 *
 * Email-safe: tables + inline styles, images are absolute PNGs on samecor.com, one small
 * @media block for phones (clients that drop it still get a readable layout).
 */
import { samecorLink, samecorSiteUrl } from "./samecor-site.ts";

export const V2 = {
  ink: "#282929",
  body: "#474847",
  mute: "#696966",
  faint: "#8A8A87",
  line: "#E2E2DF",
  soft: "#F5F5F3",
  canvas: "#F2F2F0",
  white: "#FFFFFF",
  red: "#EE3D29",
} as const;

const FONT = "'IBM Plex Sans Thai','Helvetica Neue',Arial,sans-serif";
const FONT_HEAD = "'Elms Sans','IBM Plex Sans Thai','Helvetica Neue',Arial,sans-serif";
const FONTS_CSS =
  "https://fonts.googleapis.com/css2?family=Elms+Sans:wght@400;500&amp;family=IBM+Plex+Sans+Thai:wght@300;400;500&amp;display=swap";

export const CONTACT = {
  email: "support@samecor.com",
  lineId: "@samecor",
  lineUrl: "https://lin.ee/SsLcqdK",
  facebookUrl: "https://www.facebook.com/samecor2026",
  appStoreUrl: "https://apps.apple.com/th/app/samecor/id6836398087",
  playUrl:
    "https://play.google.com/store/apps/details?id=com.samecor.app&utm_source=samecor_email&utm_medium=email",
} as const;

export function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// Body blocks (each returns a <tr> for the content table)

const row = (html: string, pad = "0 0 20px") =>
  `<tr><td style="padding:${pad};font-family:${FONT}">${html}</td></tr>`;

export const blocks = {
  /** Pre-built HTML in its own row */
  raw: (html: string, pad = "0 0 20px") => row(html, pad),
  overline: (t: string) =>
    row(
      `<p style="margin:0;font-size:11px;line-height:1.4;letter-spacing:.08em;text-transform:uppercase;color:${V2.faint}">${esc(t)}</p>`,
      "0 0 12px",
    ),
  title: (t: string) =>
    row(
      `<h1 style="margin:0;font-family:${FONT_HEAD};font-size:26px;line-height:1.35;font-weight:500;color:${V2.ink}">${esc(t)}</h1>`,
    ),
  /** Plain paragraph; pass pre-escaped HTML via `html` */
  p: (html: string) =>
    row(
      `<p style="margin:0;font-size:15px;line-height:1.7;font-weight:300;color:${V2.body}">${html}</p>`,
      "0 0 16px",
    ),
  /** Grey rounded box with an overline, an optional lead line and copy */
  about: (over: string, lead: string, copy: string) =>
    row(
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${V2.soft}" style="background-color:${V2.soft};border-radius:20px;padding:24px">` +
        `<p style="margin:0 0 10px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${V2.faint}">${esc(over)}</p>` +
        (lead
          ? `<p style="margin:0 0 8px;font-family:${FONT_HEAD};font-size:18px;line-height:1.45;font-weight:500;color:${V2.ink}">${esc(lead)}</p>`
          : "") +
        `<p style="margin:0;font-size:14px;line-height:1.65;color:${V2.mute}">${esc(copy)}</p>` +
        `</td></tr></table>`,
      "4px 0 28px",
    ),
  /** Quote box (e.g. a personal note from the team) */
  quote: (text: string) =>
    row(
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="border-left:2px solid ${V2.ink};padding:4px 0 4px 16px">` +
        `<p style="margin:0;font-size:14px;line-height:1.7;color:${V2.body}">“${esc(text)}”</p></td></tr></table>`,
    ),
  /** Section label with the small red dot */
  section: (t: string) =>
    row(
      `<p style="margin:0;font-size:12px;line-height:1.4;font-weight:500;letter-spacing:.06em;color:${V2.ink}"><span style="display:inline-block;width:6px;height:6px;border-radius:3px;background-color:${V2.red};vertical-align:middle;margin-right:8px"></span>${esc(t)}</p>`,
      "0 0 16px",
    ),
  /** Full-width picture (absolute URL) with an optional caption under it */
  image: (src: string, w: number, h: number, alt: string, caption?: string) =>
    row(
      `<img src="${esc(src)}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${w}px;height:auto;border:0;border-radius:16px"/>` +
        (caption
          ? `<p style="margin:8px 0 0;font-size:12px;line-height:1.5;color:${V2.faint}">${esc(caption)}</p>`
          : ""),
      "4px 0 24px",
    ),
  /** 2-column grid of benefits: picture 3:2 (absolute URL) · number · title · copy */
  benefits: (items: { img: string; title: string; copy: string }[]) => {
    const cell = (it: { img: string; title: string; copy: string } | undefined, i: number) =>
      it
        ? `<td class="v2-col" width="50%" valign="top" style="padding:0 ${i % 2 === 0 ? "10px" : "0"} 24px ${i % 2 === 1 ? "10px" : "0"}">` +
          `<img src="${esc(it.img)}" width="234" height="156" alt="" style="display:block;width:100%;max-width:480px;height:auto;border:0;border-radius:12px;margin:0 0 12px"/>` +
          `<p style="margin:0 0 2px;font-size:11px;letter-spacing:.08em;color:${V2.faint}">0${i + 1}</p>` +
          `<p style="margin:0 0 4px;font-size:15px;line-height:1.45;font-weight:500;color:${V2.ink}">${esc(it.title)}</p>` +
          `<p style="margin:0;font-size:13px;line-height:1.6;color:${V2.mute}">${esc(it.copy)}</p></td>`
        : `<td class="v2-col" width="50%"></td>`;
    let rows = "";
    for (let i = 0; i < items.length; i += 2)
      rows += `<tr>${cell(items[i], i)}${cell(items[i + 1], i + 1)}</tr>`;
    return row(
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows}</table>`,
      "0 0 4px",
    );
  },
  divider: () =>
    row(`<div style="height:1px;line-height:1px;font-size:1px;background-color:${V2.line}">&nbsp;</div>`, "0 0 24px"),
  /** Numbered steps */
  steps: (items: { title: string; copy: string }[]) =>
    row(
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">` +
        items
          .map(
            (s, i) =>
              `<tr><td width="28" valign="top" style="padding:0 14px 14px 0"><div style="width:28px;height:28px;line-height:28px;border-radius:14px;background-color:${V2.ink};color:${V2.white};font-size:13px;text-align:center">${i + 1}</div></td>` +
              `<td valign="top" style="padding:2px 0 14px"><p style="margin:0 0 2px;font-size:15px;line-height:1.45;font-weight:500;color:${V2.ink}">${esc(s.title)}</p><p style="margin:0;font-size:13px;line-height:1.55;color:${V2.mute}">${esc(s.copy)}</p></td></tr>`,
          )
          .join("") +
        `</table>`,
      "0 0 10px",
    ),
  /** Black pill button (bulletproof: padding on the <a>) */
  button: (label: string, href: string) =>
    row(
      `<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${V2.ink}" style="background-color:${V2.ink};border-radius:999px">` +
        `<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 32px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:500;color:${V2.white};text-decoration:none;border-radius:999px">${esc(label)}</a></td></tr></table>`,
      "4px 0 18px",
    ),
  link: (label: string, href: string) =>
    row(
      `<a href="${esc(href)}" target="_blank" style="font-size:14px;color:${V2.ink};text-decoration:underline">${esc(label)}</a>`,
      "0 0 18px",
    ),
  small: (html: string) =>
    row(`<p style="margin:0;font-size:12px;line-height:1.6;color:${V2.faint}">${html}</p>`, "0 0 8px"),
  /** Plain-text fallback for the button */
  fallback: (label: string, href: string) =>
    row(
      `<p style="margin:0 0 2px;font-size:12px;line-height:1.6;color:${V2.faint}">${esc(label)}</p>` +
        `<p style="margin:0;font-size:12px;line-height:1.6;word-break:break-all"><a href="${esc(href)}" target="_blank" style="color:${V2.mute}">${esc(href)}</a></p>`,
      "8px 0 8px",
    ),
};

// ---------------------------------------------------------------------------
// Layout

export type FooterLink = { label: string; href: string };

export function layoutV2(opts: {
  lang?: "th" | "en";
  /** Inbox preview line */
  preview: string;
  /** Rows built with `blocks.*` */
  bodyRows: string;
  /** Links on the last footer line (settings / unsubscribe / privacy …) */
  footerLinks?: FooterLink[];
  /** Plain-text version of the body (without footer) */
  text: string;
}): { html: string; text: string } {
  const site = samecorSiteUrl();
  const en = opts.lang === "en";
  const img = (p: string) => `${site}${p}`;
  const a = (href: string, label: string, underline = false) =>
    `<a href="${esc(samecorLink(href, site))}" target="_blank" style="color:${V2.ink};text-decoration:${underline ? "underline" : "none"}">${esc(label)}</a>`;
  const year = new Date().getFullYear();
  const privacy = { label: en ? "Privacy" : "ความเป็นส่วนตัว", href: `${site}/legal/privacy` };
  const links = [...(opts.footerLinks ?? []), privacy];
  const legal =
    links
      .map((l) => `<a href="${esc(samecorLink(l.href, site))}" target="_blank" style="color:${V2.mute};text-decoration:underline">${esc(l.label)}</a>`)
      .join(" · ") + ` · © ${year} SAMECOR ${en ? "Bangkok" : "กรุงเทพฯ"}`;
  const preheaderPad = "&#847;&zwnj;&nbsp;".repeat(60);
  const social = (href: string, file: string, label: string) =>
    `<a href="${esc(href)}" target="_blank" style="display:inline-block;margin-left:8px"><img src="${img(`/email/social/${file}.png`)}" width="36" height="36" alt="${esc(label)}" style="display:block;width:36px;height:36px;border:0"/></a>`;

  const footer =
    `<tr><td style="padding:8px 0 0;font-family:${FONT}">` +
    // brand line
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding:0 0 18px">` +
    `<img src="${img("/email/logo-email.png")}" width="115" height="35" alt="samecor." style="display:block;width:115px;height:35px;border:0;margin:0 0 4px -8px"/>` +
    `<p style="margin:0;font-family:${FONT_HEAD};font-size:13px;color:${V2.mute}">You Create. We Connect.</p></td></tr>` +
    // app
    `<tr><td style="border-top:1px solid ${V2.line};padding:18px 0">` +
    `<p style="margin:0 0 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${V2.faint}">In your pocket</p>` +
    `<p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${V2.ink}">${en ? "The samecor. app — see work, reply to chats, get notified instantly" : "แอป samecor. ดูผลงาน ตอบแชท รับแจ้งเตือนทันที"}</p>` +
    `<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>` +
    `<td style="padding:0 8px 0 0"><a href="${esc(CONTACT.appStoreUrl)}" target="_blank"><img src="${img("/go/badges/app-store.png")}" width="118" height="40" alt="Download on the App Store" style="display:block;width:118px;height:40px;border:0"/></a></td>` +
    `<td><a href="${esc(CONTACT.playUrl)}" target="_blank"><img src="${img("/go/badges/google-play.png")}" width="116" height="40" alt="Get it on Google Play" style="display:block;width:116px;height:40px;border:0"/></a></td>` +
    `</tr></table></td></tr>` +
    // contact
    `<tr><td style="border-top:1px solid ${V2.line};padding:18px 0">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>` +
    `<td class="v2-col" valign="bottom"><p style="margin:0 0 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${V2.faint}">Contact</p>` +
    `<p style="margin:0;font-size:13px;line-height:1.6;color:${V2.ink}">${a(`mailto:${CONTACT.email}`, CONTACT.email)} · ${a(CONTACT.lineUrl, `LINE ${CONTACT.lineId}`)}</p></td>` +
    `<td class="v2-col v2-social" valign="bottom" align="right" style="white-space:nowrap">${social(CONTACT.facebookUrl, "facebook", "Facebook")}${social(CONTACT.lineUrl, "line", "LINE")}</td>` +
    `</tr></table></td></tr>` +
    // legal
    `<tr><td style="border-top:1px solid ${V2.line};padding:16px 0 0"><p style="margin:0;font-size:11px;line-height:1.7;color:${V2.faint}">${legal}</p></td></tr>` +
    `</table></td></tr>`;

  const html = `<!DOCTYPE html>
<html lang="${en ? "en" : "th"}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light"/>
<link href="${FONTS_CSS}" rel="stylesheet"/>
<style>
@media only screen and (max-width:520px){
  .v2-card{padding:28px 22px 26px !important;border-radius:12px !important}
  .v2-col{display:block !important;width:100% !important;padding-left:0 !important;padding-right:0 !important}
  .v2-social{text-align:left !important;padding-top:12px !important}
  .v2-social a{margin-left:0 !important;margin-right:8px !important}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${V2.canvas}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preview)}${preheaderPad}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${V2.canvas}" style="background-color:${V2.canvas}">
<tr><td align="center" style="padding:28px 12px 40px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin:0 auto">
<tr><td class="v2-card" bgcolor="${V2.white}" style="background-color:${V2.white};border:1px solid ${V2.line};border-radius:20px;padding:32px 36px 30px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr><td style="padding:0 0 20px;border-bottom:1px solid ${V2.line}"><img src="${img("/email/logo-email.png")}" width="144" height="44" alt="samecor." style="display:block;width:144px;height:44px;border:0;margin-left:-10px"/></td></tr>
<tr><td style="height:24px;line-height:24px;font-size:1px">&nbsp;</td></tr>
${opts.bodyRows}
<tr><td style="height:24px;line-height:24px;font-size:1px;border-bottom:1px solid ${V2.line}">&nbsp;</td></tr>
<tr><td style="height:22px;line-height:22px;font-size:1px">&nbsp;</td></tr>
${footer}
</table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text =
    `${opts.text.trim()}\n\n—\nsamecor. · You Create. We Connect.\n` +
    `App Store: ${CONTACT.appStoreUrl}\nGoogle Play: ${CONTACT.playUrl}\n` +
    `${CONTACT.email} · LINE ${CONTACT.lineId} ${CONTACT.lineUrl}\n` +
    links.map((l) => `${l.label}: ${samecorLink(l.href, site)}`).join("\n") +
    `\n© ${year} SAMECOR`;
  return { html, text };
}
