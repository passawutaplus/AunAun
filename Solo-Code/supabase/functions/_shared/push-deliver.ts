// Shared by send-push (one notification, right away) and push-flush (queued notifications, batched):
// builds the push payload for a shared.notifications row and delivers it to every device the user
// registered (web push, APNs for the iOS app, FCM for the Android app).
//
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, APNS_* (./apns.ts), FCM_SERVICE_ACCOUNT (./fcm.ts).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { apnsConfigFromEnv, sendApns } from "./apns.ts";
import { signReplyToken } from "./push-reply-token.ts";
import { fcmConfigFromEnv, sendFcm } from "./fcm.ts";

export const SITE = "https://samecor.com";
export const BADGE = `${SITE}/icons/notification-badge.png`;
export const FALLBACK_ICON = `${SITE}/icons/icon-192.png`;
/** Kinds that are internal / admin bookkeeping: stay in the in-app list, never buzz a phone. */
export const SKIP_KINDS = /^(admin_|asset_scan_)/;
/** Kinds that buzz even during quiet hours: chat, hiring / jobs, collabs, money, identity, account safety. */
export const URGENT_KINDS =
  /^(chat\.|hire|job|collab|kyc|wallet|cashout|topup|deposit|escrow|payment|payout|security|account)/;
/** Jobs, collabs, money and account safety: always make a sound, even right after another notification. */
export const alwaysSounds = (kind: string) => URGENT_KINDS.test(kind) && !kind.startsWith("chat.");
/** Kinds collected into one evening summary instead of one push each. */
export const DIGEST_KINDS = /^(social\.)?follow$/;
/** Pushed at the 20:00 round instead of right away (the bell row keeps folding until then). */
export const EVENING_KINDS = /^event\.moment_new$/;
/** Event Moments kinds with their own push lines (title/body are written by the SQL). */
export const MOMENT_KINDS = /^(moment\.|event\.moment_)/;

/** Quiet hours in Bangkok time: 22:00 up to 08:00. Evening digest at 20:00. */
const TZ_OFFSET_MS = 7 * 60 * 60 * 1000;
const QUIET_START = 22;
const QUIET_END = 8;
const DIGEST_HOUR = 20;

/** Next time the given Bangkok hour comes round (today if still ahead, else tomorrow). */
export function nextBangkokHour(hour: number, now = new Date()): Date {
  const local = new Date(now.getTime() + TZ_OFFSET_MS);
  const target = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour) - TZ_OFFSET_MS,
  );
  if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
  return target;
}

export function isQuietHour(now = new Date()): boolean {
  const h = new Date(now.getTime() + TZ_OFFSET_MS).getUTCHours();
  return h >= QUIET_START || h < QUIET_END;
}

/** null = push now; a date = hold it in shared.push_queue until then. */
export function holdUntil(kind: string, now = new Date(), quietNight = true): Date | null {
  if (DIGEST_KINDS.test(kind) || EVENING_KINDS.test(kind)) return nextBangkokHour(DIGEST_HOUR, now);
  if (URGENT_KINDS.test(kind)) return null;
  if (quietNight && isQuietHour(now)) return nextBangkokHour(QUIET_END, now);
  return null;
}

/** Account, security and money: always pushed, whatever the settings say (the locked row in Settings). */
export const ESSENTIAL_KINDS =
  /^(kyc|wallet|cashout|topup|deposit|escrow|payment|payout|security|account|receipt|hire_paid|hire_receipt)/;

/** Settings → การแจ้งเตือน categories (public.set_push_preferences). "rec" uses the recommendations column. */
export type PushCategory =
  | "chat"
  | "follow"
  | "comment"
  | "like"
  | "tag"
  | "hire"
  | "rec"
  | "event"
  | "moment"
  | "news";

export function pushCategory(kind: string): PushCategory | null {
  const k = kind.toLowerCase();
  if (ESSENTIAL_KINDS.test(k)) return null;
  if (k.startsWith("chat.")) return "chat";
  if (k.startsWith("rec.")) return "rec";
  // Event Moments: "hidden" / "removed by the organizer" always arrive; the rest follow the Moments switch.
  if (k === "moment.hidden" || k === "moment.removed") return null;
  if (MOMENT_KINDS.test(k)) return "moment";
  if (k.startsWith("event")) return "event";
  if (/(^tag|collab_invite|credit|mention)/.test(k)) return "tag";
  if (/^(hire|collab|job)/.test(k)) return "hire";
  if (k.includes("follow")) return "follow";
  if (/(comment|reply)/.test(k)) return "comment";
  if (/(like|milestone)/.test(k)) return "like";
  if (k === "system.announcement" || k.startsWith("news")) return "news";
  return null;
}

export type PushPrefs = {
  recommendations: boolean;
  off: Partial<Record<PushCategory, boolean>>;
  allOff: boolean;
  pausedUntil: number | null;
  quietNight: boolean;
};

const DEFAULT_PUSH_PREFS: PushPrefs = {
  recommendations: true,
  off: {},
  allOff: false,
  pausedUntil: null,
  quietNight: true,
};

/** Reads shared.notification_preferences; columns that don't exist yet fall back to the defaults. */
export async function loadPushPrefs(admin: Admin, userId: string): Promise<PushPrefs> {
  const { data, error } = await admin
    .schema("shared")
    .from("notification_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return DEFAULT_PUSH_PREFS;
  const row = data as Record<string, unknown>;
  const off =
    row.push_off && typeof row.push_off === "object" ? (row.push_off as PushPrefs["off"]) : {};
  const paused =
    typeof row.push_paused_until === "string" ? Date.parse(row.push_paused_until) : NaN;
  return {
    recommendations: row.recommendations !== false,
    off,
    allOff: row.push_all_off === true,
    pausedUntil: Number.isFinite(paused) ? paused : null,
    quietNight: row.push_quiet_night !== false,
  };
}

/** false = the person switched this kind of push off (or paused / stopped all), so skip the push. */
export function pushAllowed(prefs: PushPrefs, kind: string, now = Date.now()): boolean {
  if (ESSENTIAL_KINDS.test(kind.toLowerCase())) return true;
  if (prefs.allOff) return false;
  if (prefs.pausedUntil && prefs.pausedUntil > now) return false;
  const cat = pushCategory(kind);
  if (!cat) return true;
  if (cat === "rec") return prefs.recommendations;
  return prefs.off[cat] !== true;
}

export type NotificationRow = {
  id: string;
  user_id: string;
  app: string;
  kind: string;
  title: string | null;
  body: string | null;
  link: string | null;
  metadata: Record<string, unknown> | null;
};

export type PushAction = { action: string; title: string; url?: string };

export type PushPayload = {
  title: string;
  body: string;
  icon: string;
  badge: string;
  image?: string;
  /** Weekly picks with 3+ works: wide strip of thumbnails for the Android app's own notification layout. */
  strip?: string;
  url: string;
  tag: string;
  renotify: boolean;
  actions: PushAction[];
  /** Chat pushes: who sent it, so the iPhone shows their photo and can reply from the notification. */
  chat?: { conversationId: string; senderName: string; senderAvatar?: string };
  /** Red number on the app icon (unread notifications), filled in by deliverToUser. */
  badge_count?: number;
  /** See alwaysSounds: skips the "one sound, then 30 s quiet" rule of the apps. */
  always_sound?: boolean;
};

/** Unread notifications of a user (the number on the app icon), at most 99. */
export async function unreadCount(admin: Admin, userId: string): Promise<number | undefined> {
  const { count, error } = await admin
    .schema("shared")
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("app", "anthem")
    .eq("is_read", false)
    .eq("is_dismissed", false);
  if (error || typeof count !== "number") return undefined;
  return Math.min(count, 99);
}

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Admin = SupabaseClient<any, any, any>;

export const absolute = (link: string | null | undefined) => {
  if (!link) return `${SITE}/notifications`;
  if (/^https?:\/\//.test(link)) return link.replace(/^https?:\/\/(an1hem\.app|aplus1\.app)/, SITE);
  return `${SITE}${link.startsWith("/") ? "" : "/"}${link}`;
};

const httpsOrUndefined = (url: unknown) =>
  typeof url === "string" && url.startsWith("https://") ? url : undefined;

/** Notification icons must be raster: DiceBear default avatars come as SVG, ask for PNG instead. */
export const rasterAvatar = (url: string | undefined) =>
  url?.includes("api.dicebear.com/") ? url.replace(/\/svg(\?|$)/, "/png$1") : url;

/** 2–3 recommended works → one 2:1 image composed by the website (api/push-collage.js). */
const collageUrl = (ids: string[]) => `${SITE}/api/push-collage?ids=${ids.slice(0, 3).join(",")}`;

/** Up to 4 picks → a strip of rounded square thumbnails (Pinterest style), drawn by the Android app 1.3.0+. */
const stripUrl = (ids: string[]) =>
  `${SITE}/api/push-collage?layout=strip&ids=${ids.slice(0, 4).join(",")}`;

export const truncate = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

let vapidSet = false;

/** Sends one payload to every device of one user. Returns how many devices accepted it. */
export async function deliverToUser(
  admin: Admin,
  userId: string,
  payload: PushPayload,
  highPriority: boolean,
): Promise<number> {
  const shared = admin.schema("shared");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidReady = !!publicKey && !!privateKey;
  if (vapidReady && !vapidSet) {
    webpush.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT") ?? "mailto:support@samecor.com",
      publicKey!,
      privateKey!,
    );
    vapidSet = true;
  }
  const apns = apnsConfigFromEnv();
  const fcm = fcmConfigFromEnv();

  const { data: subs } = await shared
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, shell, failure_count, user_agent")
    .eq("user_id", userId);
  if (!subs?.length) return 0;
  const badge = payload.badge_count ?? (await unreadCount(admin, userId));
  if (typeof badge === "number") payload = { ...payload, badge_count: badge };
  // Android app 1.3.0+ draws its own notifications (photo, cover, reply / mute buttons).
  const richAndroid = (sub: { user_agent?: string | null }) =>
    (sub.user_agent ?? "").includes("SamecorRichPush");
  const replyToken =
    payload.chat && subs.some((s) => s.shell === "ios" || richAndroid(s))
      ? await signReplyToken(payload.chat.conversationId, userId).catch(() => null)
      : null;

  // Opened from the Android app's notification → keep the app-only rules (see src/lib/appShell.ts).
  const bodyFor = (shell: string | null) => {
    if (shell !== "android") return JSON.stringify(payload);
    const tag = (href: string) => {
      const u = new URL(href);
      u.searchParams.set("source", "android");
      return u.toString();
    };
    return JSON.stringify({
      ...payload,
      url: tag(payload.url),
      actions: payload.actions.map((a) => (a.url ? { ...a, url: tag(a.url) } : a)),
    });
  };

  const markSent = (id: string) =>
    shared
      .from("push_subscriptions")
      .update({ last_success_at: new Date().toISOString(), failure_count: 0 })
      .eq("id", id);
  const markFailed = (id: string, failures: number, gone: boolean) =>
    gone || failures >= 4
      ? shared.from("push_subscriptions").delete().eq("id", id)
      : shared
          .from("push_subscriptions")
          .update({ failure_count: failures + 1 })
          .eq("id", id);

  let sent = 0;
  await Promise.all(
    subs.map(async (sub) => {
      const failures = sub.failure_count ?? 0;
      if (sub.endpoint.startsWith("fcm:")) {
        if (!fcm) return;
        try {
          const result = await sendFcm(fcm, sub.endpoint.slice("fcm:".length), {
            title: payload.title,
            body: payload.body,
            url: payload.url,
            tag: payload.tag,
            image: payload.image,
            highPriority,
            badge,
            ...(richAndroid(sub)
              ? {
                  rich: {
                    style: payload.chat ? "chat" : "general",
                    ...(payload.tag ? { tag: payload.tag } : {}),
                    ...(payload.always_sound ? { alert: "always" } : {}),
                    ...(payload.icon && payload.icon !== FALLBACK_ICON
                      ? { icon: payload.icon }
                      : {}),
                    ...(payload.image ? { image: payload.image } : {}),
                    ...(payload.strip ? { style: "picks", strip: payload.strip } : {}),
                    ...(payload.chat ? { conversation_id: payload.chat.conversationId } : {}),
                    ...(payload.chat && replyToken ? { reply_token: replyToken } : {}),
                  },
                }
              : {}),
          });
          if (result.ok) {
            sent += 1;
            await markSent(sub.id);
          } else {
            console.warn("[push] fcm", result.status, result.reason);
            await markFailed(sub.id, failures, result.gone);
          }
        } catch (err) {
          console.warn("[push] fcm error", err instanceof Error ? err.message : err);
          await markFailed(sub.id, failures, false);
        }
        return;
      }
      if (sub.shell === "ios") {
        if (!apns || !sub.endpoint.startsWith("apns:")) return;
        try {
          const result = await sendApns(apns, sub.endpoint.slice("apns:".length), {
            title: payload.title,
            body: payload.body,
            url: payload.url,
            collapseId: payload.tag,
            image: payload.image,
            highPriority,
            badge,
            // iOS 1.5.0+ has our own sounds in the app; older builds keep the phone's sound.
            ...((sub.user_agent ?? "").includes("SamecorSounds")
              ? {
                  sound: payload.chat ? "notif_chat.wav" : "notif_general.wav",
                  ...(payload.always_sound
                    ? {}
                    : { soundKey: payload.chat ? payload.tag : "general" }),
                }
              : {}),
            ...(payload.chat
              ? {
                  category: "CHAT_MESSAGE",
                  extra: {
                    conversation_id: payload.chat.conversationId,
                    sender_name: payload.chat.senderName,
                    ...(payload.chat.senderAvatar
                      ? { sender_avatar: payload.chat.senderAvatar }
                      : {}),
                    ...(replyToken ? { reply_token: replyToken } : {}),
                  },
                }
              : {}),
          });
          if (result.ok) {
            sent += 1;
            await markSent(sub.id);
          } else {
            console.warn("[push] apns", result.status, result.reason);
            await markFailed(sub.id, failures, result.gone);
          }
        } catch (err) {
          console.warn("[push] apns error", err instanceof Error ? err.message : err);
          await markFailed(sub.id, failures, false);
        }
        return;
      }
      if (!vapidReady) return;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          bodyFor(sub.shell),
          { TTL: 60 * 60 * 24, urgency: highPriority ? "high" : "normal" },
        );
        sent += 1;
        await markSent(sub.id);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404 / 410: the device unsubscribed or the app was uninstalled.
        await markFailed(sub.id, failures, status === 404 || status === 410);
      }
    }),
  );
  return sent;
}

/** "ปิดแจ้งเตือนแชทนี้" (shared.conversation_prefs.muted): no push for that chat; it stays in the app. */
export async function chatMuted(admin: Admin, row: NotificationRow): Promise<boolean> {
  if (row.kind !== "chat.message") return false;
  const conversationId = row.metadata?.conversation_id;
  if (typeof conversationId !== "string") return false;
  const { data } = await admin
    .schema("shared")
    .from("conversation_prefs")
    .select("muted")
    .eq("conversation_id", conversationId)
    .eq("user_id", row.user_id)
    .maybeSingle();
  return (data as { muted?: boolean } | null)?.muted === true;
}

export async function actorProfile(admin: Admin, actorId: string | undefined) {
  if (!actorId) return null;
  const { data } = await admin
    .from("profiles")
    .select("display_name, username, avatar_url")
    .eq("user_id", actorId)
    .maybeSingle();
  const p = data as { display_name?: string; username?: string; avatar_url?: string } | null;
  if (!p) return null;
  return {
    name: p.display_name?.trim() || p.username || undefined,
    icon: rasterAvatar(httpsOrUndefined(p.avatar_url)),
  };
}

/**
 * Instagram-style lines: the person's name is the title and the body says what they did.
 * Returns null when the kind has no person line or we don't know who did it.
 */
export function personLine(
  kind: string,
  actorName: string | undefined,
  projectTitle: string | undefined,
  text: string,
): { title: string; body: string } | null {
  if (!actorName) return null;
  const work = projectTitle ? `“${projectTitle}”` : "";
  if (kind === "rec.following") {
    const name = projectTitle || text;
    return { title: actorName, body: name ? `ลงผลงานใหม่: ${name}` : "ลงผลงานใหม่" };
  }
  if (kind === "collab_invite" || /(^|[._])tag/.test(kind)) {
    return {
      title: actorName,
      body: work ? `แท็กคุณเป็นผู้ร่วมงานใน ${work}` : "แท็กคุณเป็นผู้ร่วมงาน",
    };
  }
  if (/reply/.test(kind))
    return { title: actorName, body: text ? `ตอบกลับ: ${text}` : "ตอบกลับคุณ" };
  if (/comment/.test(kind)) {
    return { title: actorName, body: text ? `คอมเมนต์: ${text}` : `คอมเมนต์ผลงาน ${work}`.trim() };
  }
  if (/like/.test(kind)) {
    return { title: actorName, body: work ? `ถูกใจผลงาน ${work}` : "ถูกใจผลงานของคุณ" };
  }
  return null;
}

/** Other people (not this actor) with an unread notification of the same kind on the same work in the last 2 days. */
async function othersOnWork(
  admin: Admin,
  row: NotificationRow,
  projectId: string,
  actorId: string | undefined,
) {
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const { data, error } = await admin
    .schema("shared")
    .from("notifications")
    .select("metadata")
    .eq("user_id", row.user_id)
    .eq("kind", row.kind)
    .eq("is_read", false)
    .eq("metadata->>project_id", projectId)
    .neq("id", row.id)
    .gte("created_at", since)
    .limit(200);
  if (error || !data) return 0;
  const people = new Set<string>();
  for (const r of data as Array<{ metadata: Record<string, unknown> | null }>) {
    const m = r.metadata ?? {};
    const who = [m.sender_id, m.actor_id, m.from_user_id].find(
      (v): v is string => typeof v === "string",
    );
    if (who && who !== actorId) people.add(who);
  }
  return people.size;
}

export async function buildPayload(admin: Admin, row: NotificationRow): Promise<PushPayload> {
  const meta = row.metadata ?? {};
  const actorId = [meta.sender_id, meta.actor_id, meta.follower_id, meta.from_user_id].find(
    (v): v is string => typeof v === "string",
  );
  const projectIds = Array.isArray(meta.project_ids)
    ? meta.project_ids.filter((v): v is string => typeof v === "string")
    : [];
  const projectId = typeof meta.project_id === "string" ? meta.project_id : projectIds[0];

  const [actor, project] = await Promise.all([
    actorId
      ? admin
          .from("profiles")
          .select("display_name, username, avatar_url")
          .eq("user_id", actorId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    projectId
      ? admin
          .schema("anthem")
          .from("projects")
          .select("title, cover_url")
          .eq("id", projectId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const actorName =
    (actor.data as { display_name?: string; username?: string } | null)?.display_name?.trim() ||
    (actor.data as { username?: string } | null)?.username ||
    undefined;
  const icon =
    rasterAvatar(httpsOrUndefined((actor.data as { avatar_url?: string } | null)?.avatar_url)) ??
    FALLBACK_ICON;
  const image = httpsOrUndefined((project.data as { cover_url?: string } | null)?.cover_url);
  const projectTitle = (project.data as { title?: string } | null)?.title?.trim() || undefined;
  const url = absolute(row.link);
  const title = row.title?.trim() || "SAMECOR";
  const text = row.body?.trim() || "";
  const person = personLine(row.kind, actorName, projectTitle, text);

  if (row.kind === "chat.message") {
    const conversationId = typeof meta.conversation_id === "string" ? meta.conversation_id : row.id;
    return {
      title: actorName ?? title,
      body: truncate(text || "ส่งข้อความถึงคุณ", 140),
      icon,
      badge: BADGE,
      url,
      // One notification per chat: new messages replace the old one and buzz again.
      tag: `chat:${conversationId}`,
      renotify: true,
      chat: {
        conversationId,
        senderName: actorName ?? title,
        senderAvatar: icon === FALLBACK_ICON ? undefined : icon,
      },
      actions: [
        { action: "reply", title: "ตอบกลับ" },
        { action: "open", title: "เปิดแชท" },
      ],
    };
  }

  if (row.kind === "rec.following" || row.kind === "rec.weekly") {
    const following = row.kind === "rec.following";
    return {
      title: person?.title ?? title,
      body: truncate(person?.body ?? text, 160),
      // Weekly picks come from SAMECOR itself; new work is from a person you follow.
      icon: following ? icon : FALLBACK_ICON,
      badge: BADGE,
      image: projectIds.length > 1 ? collageUrl(projectIds) : image,
      ...(!following && projectIds.length >= 3 ? { strip: stripUrl(projectIds) } : {}),
      url,
      tag: row.kind,
      renotify: false,
      actions: following
        ? [
            { action: "open", title: "ดูผลงาน" },
            ...(actorId
              ? [{ action: "profile", title: "ดูโปรไฟล์", url: `${SITE}/u/${actorId}` }]
              : []),
          ]
        : [
            { action: "open", title: "ดูผลงาน" },
            {
              action: "mute-recs",
              title: "ปิดแจ้งเตือนแนะนำ",
              url: `${SITE}/settings?mute=recommendations#notifications`,
            },
          ],
    };
  }

  if (MOMENT_KINDS.test(row.kind) || row.kind === "event.recap") {
    return momentPayload(admin, row, actorName, icon, title, text, url);
  }

  if (row.kind.startsWith("system.")) {
    const views =
      row.kind === "system.milestone" ? title.match(/([\d,]+)\s*ครั้ง/)?.[1] : undefined;
    return {
      title: views ? `ยอดวิวครบ ${views} ครั้ง` : title,
      body: truncate(views && projectTitle ? projectTitle : text, 160),
      icon: FALLBACK_ICON,
      badge: BADGE,
      image,
      url,
      tag: row.kind === "system.milestone" ? `milestone:${projectId ?? row.id}` : `n:${row.id}`,
      renotify: false,
      actions: [{ action: "open", title: projectId ? "ดูผลงาน" : "เปิดดู" }],
    };
  }

  if (DIGEST_KINDS.test(row.kind)) {
    return {
      title: actorName ? `${actorName} เริ่มติดตามคุณ` : title,
      body: truncate(text || "ดูโปรไฟล์และผลงานของเขา", 140),
      icon,
      badge: BADGE,
      url,
      tag: `follow:${actorId ?? row.id}`,
      renotify: false,
      actions: [{ action: "open", title: "ดูโปรไฟล์" }],
    };
  }

  // Likes on one work fold into one line (Instagram): "มายด์" · "และอีก 12 คนถูกใจผลงาน “X”".
  let body = person?.body ?? text;
  if (person && projectId && /like/.test(row.kind) && row.user_id) {
    const others = await othersOnWork(admin, row, projectId, actorId);
    if (others > 0) body = `และอีก ${others} คน${person.body}`;
  }
  return {
    title: person?.title ?? title,
    body: truncate(body, 140),
    icon,
    badge: BADGE,
    image,
    url,
    tag: projectId ? `project:${projectId}:${row.kind}` : `n:${row.id}`,
    renotify: false,
    actions: [{ action: "open", title: projectId ? "ดูผลงาน" : "เปิดดู" }],
  };
}

/**
 * Event Moments. The SQL already wrote short Thai lines ("Mint ถูกใจโมเมนต์ของคุณ", "สรุปงาน X");
 * likes on one moment fold like work likes: "Mint" · "และอีก 3 คนถูกใจโมเมนต์ “…”".
 */
async function momentPayload(
  admin: Admin,
  row: NotificationRow,
  actorName: string | undefined,
  icon: string,
  title: string,
  text: string,
  url: string,
): Promise<PushPayload> {
  const meta = row.metadata ?? {};
  const momentId = typeof meta.moment_id === "string" ? meta.moment_id : undefined;
  const eventId = typeof meta.event_id === "string" ? meta.event_id : row.id;
  const image = httpsOrUndefined(typeof meta.image === "string" ? meta.image : undefined);
  const person = row.kind === "moment.like" || row.kind === "event.moment_new";
  let pushTitle = title;
  let body = text;
  if (row.kind === "moment.like" && actorName) {
    pushTitle = actorName;
    body = text ? `ถูกใจโมเมนต์ “${text}”` : "ถูกใจโมเมนต์ของคุณ";
    if (momentId && row.user_id) {
      const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
      const { data } = await admin
        .schema("shared")
        .from("notifications")
        .select("metadata")
        .eq("user_id", row.user_id)
        .eq("kind", row.kind)
        .eq("is_read", false)
        .eq("metadata->>moment_id", momentId)
        .neq("id", row.id)
        .gte("created_at", since)
        .limit(200);
      const others = new Set(
        ((data ?? []) as Array<{ metadata: Record<string, unknown> | null }>)
          .map((r) => r.metadata?.actor_id)
          .filter((v): v is string => typeof v === "string" && v !== meta.actor_id),
      ).size;
      if (others > 0) body = `และอีก ${others} คน${body}`;
    }
  }
  const share = row.kind === "event.moment_prompt";
  return {
    title: truncate(pushTitle, 80),
    body: truncate(body, 140),
    icon: person ? icon : FALLBACK_ICON,
    badge: BADGE,
    image,
    url,
    tag: `moment:${momentId ?? eventId}:${row.kind}`,
    renotify: false,
    actions: [
      {
        action: "open",
        title: share ? "แชร์โมเมนต์" : row.kind === "event.recap" ? "ดูสรุป" : "ดูโมเมนต์",
      },
    ],
  };
}
