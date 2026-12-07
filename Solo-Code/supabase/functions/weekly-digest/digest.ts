/**
 * Weekly summary e-mail: who gets one and what it says. Data from public.weekly_digest_members() and
 * public.weekly_digest_board() (migration 20261129120000). No network or env reads except the shared
 * layout's site URL, so the web app's tests render it with fixtures.
 */
import { brand, escapeHtml, FONT, FONT_HEADING, layout } from "../_shared/anthem-email-html.ts";
import { interestWords, scoreOpenCalls, type WorkSignal } from "./for-you.ts";

export type TopWork = {
  id: string;
  title: string | null;
  cover_url: string | null;
  cover_width: number | null;
  cover_height: number | null;
  views: number;
  likes: number;
};

export type DigestMember = {
  user_id: string;
  email: string;
  display_name: string | null;
  username: string | null;
  sc_categories: string[] | null;
  views: number;
  followers: number;
  likes: number;
  top_work: TopWork | null;
  works: WorkSignal[];
  /** Works picked for this person by taste (public.weekly_digest_picks); missing = none found. */
  picks?: PickedWork[];
};

export type PickedWork = {
  id: string;
  title: string | null;
  cover_url: string | null;
  cover_width: number | null;
  cover_height: number | null;
  creator: string | null;
};

/** Cover picture of an open call or event (sizes may be missing on old rows). */
type Cover = {
  cover_url?: string | null;
  cover_width?: number | null;
  cover_height?: number | null;
};

export type BoardCall = Cover & {
  id: string;
  slug: string | null;
  title: string;
  description: string | null;
  insights: unknown;
  location_name: string | null;
  starts_on: string | null;
  ends_on: string | null;
  /** insights.deadline, else the last day */
  closes_on: string;
};

export type BoardEvent = Cover & {
  id: string;
  slug: string | null;
  title: string;
  category: string;
  location_name: string | null;
  starts_on: string;
  ends_on: string | null;
  is_featured: boolean | null;
};

export type Board = { open_calls: BoardCall[]; events: BoardEvent[] };

/** `start`–`end` = the week summed up (Mon–Sun, Bangkok); `sendDay` = the Monday after it. */
export type Week = { start: string; end: string; sendDay: string };

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (isoDay: string) => Date.parse(`${isoDay}T00:00:00Z`);

/** The last full Mon–Sun week in Bangkok time (UTC+7, no daylight saving) before `now`. */
export function lastWeek(now: Date): Week {
  const bkk = now.getTime() + 7 * 3_600_000;
  const today = dayMs(iso(bkk));
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  return weekStarting(iso(monday - 7 * DAY)) as Week;
}

/** The week that starts on `start` (must be a Monday); null for anything else. */
export function weekStarting(start: string): Week | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const ms = dayMs(start);
  if (Number.isNaN(ms) || new Date(ms).getUTCDay() !== 1) return null;
  return { start, end: iso(ms + 6 * DAY), sendDay: iso(ms + 7 * DAY) };
}

const MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

const dayOf = (isoDay: string) => new Date(dayMs(isoDay));
export const thaiDay = (isoDay: string) => {
  const d = dayOf(isoDay);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/** "23–29 พ.ย." or "30 พ.ย. – 6 ธ.ค." */
export function rangeLabel(week: Week): string {
  const a = dayOf(week.start);
  const b = dayOf(week.end);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`
    : `${thaiDay(week.start)} – ${thaiDay(week.end)}`;
}

const daysBetween = (from: string, to: string) => Math.round((dayMs(to) - dayMs(from)) / DAY);

const EVENT_TYPE: Record<string, string> = {
  exhibition: "Exhibition",
  workshop: "Workshop",
  talk_forum: "Talk",
  art_fair: "Art Fair",
  meetup: "Meetup",
};

export const MAX_CALLS = 3;
export const MAX_EVENTS = 4;

export type DigestPlan =
  | { send: false; reason: "nothing_to_report" }
  | {
      send: true;
      hasStats: boolean;
      picks: PickedWork[];
      calls: Array<{ call: BoardCall; score: number }>;
      events: BoardEvent[];
      eventsTotal: number;
    };

export const MAX_PICKS = 4;

/**
 * Everyone gets the weekly e-mail (owner 2026-12-07: people who only browse still want it). What it holds
 * adapts: their own numbers when they had any, works picked for their taste, open calls that fit their kind of
 * work (or the soonest closing ones when none fit), and the events of the week. Only a person with nothing at
 * all to show (no stats, no picks, no calls, no events) is skipped.
 */
export function planDigest(m: DigestMember, board: Board): DigestPlan {
  const hasStats = m.views + m.followers + m.likes > 0;
  // Ties go to the open call closing first (its closing day, not its last day).
  const scored = scoreOpenCalls(
    board.open_calls.map((c) => ({ ...c, ends_on: c.closes_on })),
    interestWords(m.works, m.sc_categories),
  );
  const fitting = scored.filter((s) => s.score > 0);
  const calls = (fitting.length ? fitting : scored).slice(0, MAX_CALLS);
  const picks = (m.picks ?? []).filter((p) => p.cover_url).slice(0, MAX_PICKS);
  if (!hasStats && !picks.length && !calls.length && !board.events.length)
    return { send: false, reason: "nothing_to_report" };
  return {
    send: true,
    hasStats,
    picks,
    calls,
    events: board.events.slice(0, MAX_EVENTS),
    eventsTotal: board.events.length,
  };
}

const SUPABASE_PUBLIC =
  /^https:\/\/zkflkpbmbozrchqncpzi\.supabase\.co\/storage\/v1\/object\/public\/.+\.(jpe?g|png|webp|avif)$/i;

/**
 * Pictures go through the site's image resizer (Supabase egress), like the web app does. `width` must be
 * one of images.sizes in Anthem-Code/vercel.json.
 */
export function emailImageUrl(src: string, site: string, width = 1080): string {
  return SUPABASE_PUBLIC.test(src)
    ? `${site}/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=75`
    : src;
}

const THUMB_W = 80;
const THUMB_H = 60;

/** Fixed 80×60 tile; the cover is fitted inside it (never cropped). No cover = the plain tile. */
function thumbCell(c: Cover, href: string, site: string): string {
  let img = "";
  if (c.cover_url) {
    const w = c.cover_width ?? 0;
    const h = c.cover_height ?? 0;
    // Unknown size: fill the tile's width and let the height follow (still no crop).
    const fit =
      w > 0 && h > 0
        ? w / h >= THUMB_W / THUMB_H
          ? { width: THUMB_W, height: Math.max(1, Math.round((THUMB_W * h) / w)) }
          : { width: Math.max(1, Math.round((THUMB_H * w) / h)), height: THUMB_H }
        : { width: THUMB_W, height: null };
    img = `<a href="${escapeHtml(href)}" target="_blank" style="text-decoration:none"><img src="${escapeHtml(emailImageUrl(c.cover_url, site, 256))}" alt="" width="${fit.width}"${fit.height ? ` height="${fit.height}"` : ""} style="display:block;width:${fit.width}px;${fit.height ? `height:${fit.height}px` : `height:auto;max-height:${THUMB_H}px`};border:0;margin:0 auto"/></a>`;
  }
  return `<td width="${THUMB_W}" valign="top" style="width:${THUMB_W}px;padding:12px 14px 12px 0"><table role="presentation" width="${THUMB_W}" cellspacing="0" cellpadding="0" border="0"><tr><td width="${THUMB_W}" height="${THUMB_H}" align="center" valign="middle" bgcolor="${brand.surface}" style="width:${THUMB_W}px;height:${THUMB_H}px;background-color:${brand.surface};border-radius:6px;overflow:hidden">${img}</td></tr></table></td>`;
}

const num = (n: number) => n.toLocaleString("en-US");

function sectionLabel(text: string): string {
  return `<p style="margin:0 0 12px;font-family:${FONT_HEADING};font-size:13px;line-height:1.4;font-weight:600;color:${brand.ink}"><span style="display:inline-block;width:6px;height:6px;border-radius:3px;background-color:${brand.red};vertical-align:middle;margin-right:8px"></span>${escapeHtml(text)}</p>`;
}

function statsBlock(m: DigestMember): string {
  const cell = (value: number, label: string, last = false) =>
    `<td width="33%" align="left" valign="top" style="padding:16px 0 16px 20px;${last ? "" : `border-right:1px solid ${brand.border};`}font-family:${FONT}">
<p style="margin:0 0 2px;font-family:${FONT_HEADING};font-size:26px;line-height:1.2;font-weight:600;color:${brand.ink}">${num(value)}</p>
<p style="margin:0;font-size:12px;line-height:1.5;color:${brand.mute}">${label}</p></td>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 28px"><tr><td bgcolor="${brand.surface}" style="background-color:${brand.surface};border-radius:12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${cell(m.views, "Views")}${cell(m.followers, "New followers")}${cell(m.likes, "Likes", true)}</tr></table>
</td></tr></table>`;
}

/** Fits the e-mail column without cropping: full width, or narrower when the picture is tall. */
function coverSize(w: number | null, h: number | null): { width: number; height: number | null } {
  const maxW = 478;
  const maxH = 560;
  if (!w || !h || w <= 0 || h <= 0) return { width: maxW, height: null };
  const ratio = h / w;
  if (maxW * ratio <= maxH) return { width: maxW, height: Math.round(maxW * ratio) };
  return { width: Math.round(maxH / ratio), height: maxH };
}

function topWorkBlock(t: TopWork, site: string): string {
  const href = escapeHtml(`${site}/showcase/${t.id}`);
  const title = escapeHtml(t.title?.trim() || "ผลงานของคุณ");
  const size = coverSize(t.cover_width, t.cover_height);
  const img = t.cover_url
    ? `<a href="${href}" target="_blank" style="text-decoration:none"><img src="${escapeHtml(emailImageUrl(t.cover_url, site))}" alt="${title}" width="${size.width}"${size.height ? ` height="${size.height}"` : ""} style="display:block;width:100%;max-width:${size.width}px;height:auto;border:0;border-radius:8px;margin:0 0 12px"/></a>`
    : "";
  return `${sectionLabel("Top work")}${img}
<p style="margin:0 0 2px;font-size:15px;line-height:1.5;font-weight:600"><a href="${href}" target="_blank" style="color:${brand.ink};text-decoration:none">${title}</a></p>
<p style="margin:0 0 28px;font-size:13px;line-height:1.5;color:${brand.mute}">Views ${num(t.views)} · Likes ${num(t.likes)}</p>`;
}

function listRow(
  href: string,
  title: string,
  meta: string,
  last: boolean,
  thumb: { cover: Cover; site: string },
): string {
  const line = last ? "" : `border-bottom:1px solid ${brand.border};`;
  return `<tr><td style="${line}padding:0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${thumbCell(thumb.cover, href, thumb.site)}<td valign="top" style="padding:12px 0;font-family:${FONT}">
<p style="margin:0 0 2px;font-size:15px;line-height:1.5"><a href="${escapeHtml(href)}" target="_blank" style="color:${brand.ink};text-decoration:none">${escapeHtml(title)}</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:${brand.mute}">${escapeHtml(meta)}</p></td></tr></table></td></tr>`;
}

const listTable = (rows: string, after = "") =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 ${after ? 8 : 28}px">${rows}</table>${after}`;

function callMeta(c: BoardCall, sendDay: string): string {
  const left = daysBetween(sendDay, c.closes_on);
  return `ปิดรับ ${thaiDay(c.closes_on)} · ${left <= 0 ? "ปิดรับวันนี้" : `เหลือ ${left} วัน`}`;
}

function eventMeta(e: BoardEvent): string {
  const d = dayOf(e.starts_on);
  return [
    `${WEEKDAYS[d.getUTCDay()]} ${thaiDay(e.starts_on)}`,
    EVENT_TYPE[e.category] ?? null,
    e.location_name?.trim() || null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export type RenderedDigest = { subject: string; preview: string; html: string; text: string };

export function renderDigest(
  m: DigestMember,
  plan: Extract<DigestPlan, { send: true }>,
  week: Week,
  links: { site: string; unsubscribeUrl: string },
): RenderedDigest {
  const site = links.site;
  const name = m.display_name?.trim() || m.username?.trim() || "ครีเอเตอร์";
  const range = rangeLabel(week);
  const lead = plan.hasStats
    ? `สวัสดี ${escapeHtml(name)} — สรุปผลงานของคุณบน SAMECOR ช่วง ${range}`
    : plan.picks.length
      ? `สวัสดี ${escapeHtml(name)} — ผลงานและความเคลื่อนไหวบน SAMECOR ที่คัดมาให้คุณ ช่วง ${range}`
      : `สวัสดี ${escapeHtml(name)} — ความเคลื่อนไหวบน SAMECOR ที่น่าสนใจ ช่วง ${range}`;

  const parts = [
    `<p style="font-size:15px;color:${brand.body};line-height:1.6;margin:0 0 20px">${lead}</p>`,
  ];
  if (plan.hasStats) parts.push(statsBlock(m));
  if (m.top_work) parts.push(topWorkBlock(m.top_work, site));
  if (plan.picks.length) {
    parts.push(sectionLabel("Picked for you"));
    parts.push(
      listTable(
        plan.picks
          .map((w, i) =>
            listRow(
              `${site}/showcase/${w.id}`,
              w.title?.trim() || "ผลงาน",
              w.creator?.trim() ? `โดย ${w.creator.trim()}` : "ผลงานแนะนำ",
              i === plan.picks.length - 1,
              { cover: w, site },
            ),
          )
          .join(""),
      ),
    );
  }
  if (plan.calls.length) {
    parts.push(
      sectionLabel(plan.picks.length || plan.hasStats ? "Open call for you" : "Open call"),
    );
    parts.push(
      listTable(
        plan.calls
          .map((s, i) =>
            listRow(
              `${site}/exhibition/${s.call.id}`,
              s.call.title,
              callMeta(s.call, week.sendDay),
              i === plan.calls.length - 1,
              { cover: s.call, site },
            ),
          )
          .join(""),
      ),
    );
  }
  if (plan.events.length) {
    const more = plan.eventsTotal - plan.events.length;
    parts.push(sectionLabel("This week"));
    parts.push(
      listTable(
        plan.events
          .map((e, i) =>
            listRow(
              `${site}/exhibition/${e.id}`,
              e.title,
              eventMeta(e),
              i === plan.events.length - 1,
              { cover: e, site },
            ),
          )
          .join(""),
        more > 0
          ? `<p style="margin:0 0 28px;font-size:13px;line-height:1.5"><a href="${escapeHtml(`${site}/?tab=event`)}" target="_blank" style="color:${brand.ink};text-decoration:underline">ดู Event สัปดาห์นี้ทั้งหมด ${plan.eventsTotal} งาน</a></p>`
          : "",
      ),
    );
  }

  const preview = plan.hasStats
    ? `Views ${num(m.views)} · New followers ${num(m.followers)} · Likes ${num(m.likes)}`
    : plan.picks.length
      ? `ผลงานที่คัดมาให้คุณ ${plan.picks.length} ชิ้น · Open call ${plan.calls.length} รายการ`
      : `Open call ${plan.calls.length} รายการ · Event สัปดาห์นี้ ${plan.eventsTotal} งาน`;
  const { html, text: footerText } = layout({
    preview,
    badge: `Weekly · ${range}`,
    badgeTone: "brand",
    icon: "star",
    title: "สรุปประจำสัปดาห์",
    bodyHtml: parts.join("\n"),
    ctaLabel: plan.hasStats ? "ดู Insights" : plan.picks.length ? "ดูผลงานทั้งหมด" : "ดู Open call",
    ctaUrl: plan.hasStats
      ? `${site}/dashboard?tab=insights`
      : plan.picks.length
        ? `${site}/`
        : `${site}/?tab=event`,
    reason: "คุณได้รับอีเมลนี้เพราะเปิดรับอีเมลสรุปรายสัปดาห์ไว้ (ส่งทุกวันจันทร์)",
    settingsUrl: `${site}/settings?tab=Notifications`,
    unsubscribeUrl: links.unsubscribeUrl,
  });

  const lines: string[] = [];
  if (plan.hasStats)
    lines.push(`Views ${num(m.views)} · New followers ${num(m.followers)} · Likes ${num(m.likes)}`);
  if (m.top_work)
    lines.push(
      "",
      `Top work: ${m.top_work.title?.trim() || "ผลงานของคุณ"} (Views ${num(m.top_work.views)} · Likes ${num(m.top_work.likes)})`,
      `${site}/showcase/${m.top_work.id}`,
    );
  if (plan.picks.length) {
    lines.push("", "Picked for you");
    for (const w of plan.picks)
      lines.push(
        `- ${w.title?.trim() || "ผลงาน"}${w.creator ? ` — โดย ${w.creator}` : ""}`,
        `  ${site}/showcase/${w.id}`,
      );
  }
  if (plan.calls.length) {
    lines.push("", "Open call for you");
    for (const s of plan.calls)
      lines.push(
        `- ${s.call.title} — ${callMeta(s.call, week.sendDay)}`,
        `  ${site}/exhibition/${s.call.id}`,
      );
  }
  if (plan.events.length) {
    lines.push("", "This week");
    for (const e of plan.events)
      lines.push(`- ${e.title} — ${eventMeta(e)}`, `  ${site}/exhibition/${e.id}`);
  }
  // The layout's text starts with the title and preview paragraphs; keep its button link and footer only.
  const tail = footerText.split("\n\n").slice(2).join("\n\n");
  const text = `สรุปประจำสัปดาห์ ${range}\n\nสวัสดี ${name}\n\n${lines.join("\n").trim()}\n\n${tail}`;

  return { subject: `[SAMECOR] สรุปประจำสัปดาห์ ${range}`, preview, html, text };
}
