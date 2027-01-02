import type { Notification } from "@/core/notifications";
import { formatDate } from "@/lib/i18n";
import type { HomeEventRow } from "@/server/queries/homeEvents";
import { dayOf, isoDay } from "../main/useHomeEvents";
import { GIFTS_ON } from "../gift/flag";
import { tg } from "../text/pages";

/**
 * Rows of the notification panel (mock: ChatDock.dc.html "การแจ้งเตือน"). The mock has five kinds:
 * a chat message, a comment on your work, a new follower, an event you are interested in, an open call
 * closing. The inbox also holds kinds of the old site (hiring, collab, payouts …) that the new design
 * removed: only the kinds below are shown, everything else stays on the old /notifications page.
 */
type Shape = "person" | "event" | "moment" | "plain";

const SHOWN: Record<string, Shape> = {
  "chat.message": "person",
  "social.follow": "person",
  explore_follow: "person",
  "project.comment": "person",
  "project.comment_reply": "person",
  comment: "person",
  event_reminder: "event",
  // Event Moments (2026-12-06): the SQL writes the whole line, e.g. "Mint ถูกใจโมเมนต์ของคุณ" / "สรุปงาน X".
  "moment.like": "moment",
  "moment.hidden": "moment",
  "moment.removed": "moment",
  "event.moment_new": "moment",
  "event.moment_prompt": "moment",
  "event.recap": "moment",
  // Identity check (2026-12-25): title and reason are written by the database, the row opens /verify.
  ...(GIFTS_ON ? { kyc_approved: "plain" as const, kyc_rejected: "plain" as const } : {}),
  feedback_status: "plain",
  admin_feedback: "plain",
  "system.announcement": "plain",
};

/** The kinds "clear all" removes: only what the panel can show. */
export const SHOWN_KINDS: readonly string[] = Object.keys(SHOWN);

export const isShownNotification = (n: Notification) => n.kind in SHOWN;

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Who did it: the person whose avatar and name lead the row. */
export function actorOf(n: Notification): string | null {
  const m = n.metadata;
  return str(m.sender_id) ?? str(m.follower_id) ?? str(m.commenter_id) ?? str(m.actor_id);
}

export type NotificationRow = {
  id: string;
  href: string;
  who: string;
  what: string;
  time: string;
  unread: boolean;
  /** Round avatar (people) or a 5px-corner picture (events). */
  round: boolean;
  picture: string;
};

/** "29 พ.ย." / "29 Nov" / "11月29日" in the UI language. */
const dayMonth = (d: Date) => formatDate(d, { day: "numeric", month: "short" });

/** Mock: "18:02" today, "เมื่อวาน", "2 วันก่อน", then a date (in the UI language). */
export function notificationTime(iso: string, now = new Date()): string {
  const t = new Date(iso);
  const days = Math.round((dayOf(isoDay(now)).getTime() - dayOf(isoDay(t)).getTime()) / 86_400_000);
  if (days <= 0) return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  if (days === 1) return tg("nrYesterday");
  if (days < 7) return tg("nrDaysAgo", { n: days });
  return dayMonth(t);
}

/** "วันนี้", "พรุ่งนี้", "อีก n วัน" before the event's day (mock dayWord), or nothing once it started. */
function dayWord(startIso: string, now: Date): string {
  const days = Math.round((dayOf(startIso).getTime() - dayOf(isoDay(now)).getTime()) / 86_400_000);
  if (days < 0) return "";
  return days === 0 ? tg("nrToday") : days === 1 ? tg("nrTomorrow") : tg("nrInDays", { n: days });
}

const quoted = (s: string) => (s.trim() ? `“${s.trim()}”` : "");
const joinDot = (...parts: string[]) => parts.filter(Boolean).join(" · ");

type Ctx = {
  /** Name + avatar of the person in `actorOf`. */
  person: (id: string | null) => { name: string; avatar: string } | null;
  event: (id: string | null) => HomeEventRow | null;
  now: Date;
};

export function toNotificationRow(n: Notification, ctx: Ctx): NotificationRow {
  const shape = SHOWN[n.kind] ?? "plain";
  const base = { id: n.id, href: n.link || "/notifications", time: notificationTime(n.created_at, ctx.now), unread: !n.is_read };

  if (shape === "person") {
    const p = ctx.person(actorOf(n));
    // The stored title starts with the sender's handle ("passawut.a.plus ส่งข้อความ"); use it until the profile loads.
    const who = p?.name || n.title.split(" ")[0] || "Samecor";
    const work = /“(.+?)”/.exec(n.title)?.[1] ?? "";
    const what =
      n.kind === "chat.message" ? joinDot(tg("nrSentMsg"), quoted(n.body))
      : n.kind === "social.follow" || n.kind === "explore_follow" ? tg("nrFollowed")
      : n.kind === "project.comment_reply" ? joinDot(tg("nrReplied"), quoted(n.body))
      : joinDot(work ? tg("nrCommentOn", { work }) : tg("nrCommented"), quoted(n.body));
    return { ...base, who, what, round: true, picture: p?.avatar ?? "" };
  }

  if (shape === "event") {
    const e = ctx.event(str(n.metadata.event_id));
    // Stored body: "<event title> · <venue>".
    const [titlePart, ...rest] = n.body.split(" · ");
    const who = e?.title || titlePart || n.title;
    const venue = e?.location_name || rest.join(" · ");
    let what: string;
    if (e?.category === "open_call" && e.ends_on) {
      const left = Math.round((dayOf(e.ends_on).getTime() - dayOf(isoDay(ctx.now)).getTime()) / 86_400_000);
      what = joinDot(tg("nrOpenCall"), left > 0 ? tg("nrClosesIn", { n: left }) : left === 0 ? tg("nrClosesToday") : tg("nrClosed"));
    } else {
      const start = str(n.metadata.starts_on) ?? e?.starts_on ?? null;
      const when = start ? `${dayWord(start, ctx.now)} ${dayMonth(dayOf(start))}`.trim() : "";
      what = joinDot(tg("nrEvent"), when, venue);
    }
    return { ...base, who, what, round: false, picture: e?.cover_url ?? "" };
  }

  if (shape === "moment") {
    const e = ctx.event(str(n.metadata.event_id));
    const what = n.kind === "moment.like" ? quoted(n.body) : n.body;
    return { ...base, who: n.title || "Samecor", what, round: false, picture: str(n.metadata.image) ?? e?.cover_url ?? "" };
  }

  return { ...base, who: n.title || "Samecor", what: n.body, round: true, picture: "" };
}
