/**
 * Phone / browser push notifications (Web Push). The service worker (public/sw.js) shows them;
 * the send-push edge function (Solo-Code/supabase/functions/send-push) sends one for every
 * in-app notification once this device is registered with save_push_subscription.
 * Inside the store apps the same calls go to APNs / FCM instead (nativePush.ts).
 */
import { supabase } from "@/integrations/supabase/client";
import { isAndroidApp, isIosApp, isStandaloneDisplay } from "@/lib/appShell";
import {
  disableNativePush,
  enableNativePush,
  getNativePushState,
  hasNativePush,
} from "@/lib/nativePush";

export type PushState =
  | "unsupported"
  | "unconfigured"
  | "denied"
  | "off"
  | "on";

/** What to tell the user when notifications are blocked, in the place they can turn them back on. */
export function pushBlockedMessage(): string {
  if (!hasNativePush())
    return "เบราว์เซอร์บล็อกการแจ้งเตือนไว้ เปิดได้ในการตั้งค่าของเบราว์เซอร์หรือมือถือ";
  return isIosApp()
    ? "iPhone ปิดแจ้งเตือนของ SAMECOR ไว้ เปิดได้ที่ ตั้งค่า > SAMECOR > การแจ้งเตือน"
    : "มือถือปิดแจ้งเตือนของ SAMECOR ไว้ เปิดได้ที่ การตั้งค่า > แอป > SAMECOR > การแจ้งเตือน";
}

const vapidPublicKey = () =>
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? "";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = `${base64}${"=".repeat((4 - (base64.length % 4)) % 4)}`
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!isSupported()) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

export async function getPushState(): Promise<PushState> {
  if (hasNativePush()) return getNativePushState();
  if (!isSupported()) return "unsupported";
  if (!vapidPublicKey()) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Call from a click handler — the permission prompt needs a user gesture. */
export async function enablePush(): Promise<PushState> {
  if (hasNativePush()) return enableNativePush();
  if (!isSupported()) return "unsupported";
  const key = vapidPublicKey();
  if (!key) return "unconfigured";

  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    return permission === "denied" ? "denied" : "off";

  const reg =
    (await registration()) ??
    (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    }));

  const json = sub.toJSON();
  const { error } = await supabase.rpc(
    "save_push_subscription" as never,
    {
      _endpoint: sub.endpoint,
      _p256dh: json.keys?.p256dh ?? "",
      _auth: json.keys?.auth ?? "",
      _shell: isAndroidApp()
        ? "android"
        : isStandaloneDisplay()
          ? "pwa"
          : "web",
      _user_agent: navigator.userAgent,
    } as never,
  );
  if (error) {
    await sub.unsubscribe().catch(() => undefined);
    throw error;
  }
  return "on";
}

export async function disablePush(): Promise<PushState> {
  if (hasNativePush()) return disableNativePush();
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.rpc(
      "remove_push_subscription" as never,
      { _endpoint: sub.endpoint } as never,
    );
    await sub.unsubscribe().catch(() => undefined);
  }
  return isSupported() ? "off" : "unsupported";
}

/** Recommendation pushes (new work from people you follow, weekly picks). null = not available yet. */
export async function getRecommendationPushes(): Promise<boolean | null> {
  const { data, error } = await supabase.rpc(
    "get_notification_preferences" as never,
  );
  if (error) return null;
  return (
    (data as { recommendations?: boolean } | null)?.recommendations !== false
  );
}

export async function setRecommendationPushes(on: boolean): Promise<void> {
  const { error } = await supabase.rpc(
    "set_recommendation_notifications" as never,
    { _on: on } as never,
  );
  if (error) throw error;
}

/** Settings → การแจ้งเตือน categories, as stored by public.set_push_preferences. */
export type PushCategoryKey =
  | "chat"
  | "follow"
  | "comment"
  | "like"
  | "tag"
  | "hire"
  | "event"
  | "news";

export type PushPreferences = {
  recommendations: boolean;
  off: Partial<Record<PushCategoryKey, boolean>>;
  allOff: boolean;
  pausedUntil: number | null;
  quietNight: boolean;
  /** Weekly summary / news e-mail (weekly-digest), on unless turned off. */
  emailWeekly: boolean;
  /** One e-mail when a chat message is still unread after 24 hours (chat-unread-email). */
  emailChatUnread: boolean;
};

type RawPrefs = {
  recommendations?: boolean;
  push_off?: Record<string, boolean> | null;
  push_all_off?: boolean;
  push_paused_until?: string | null;
  push_quiet_night?: boolean;
  email_weekly?: boolean;
  email_chat_unread?: boolean;
};

function parsePushPreferences(raw: RawPrefs | null): PushPreferences {
  const paused = raw?.push_paused_until
    ? Date.parse(raw.push_paused_until)
    : NaN;
  return {
    recommendations: raw?.recommendations !== false,
    off: (raw?.push_off ?? {}) as PushPreferences["off"],
    allOff: raw?.push_all_off === true,
    pausedUntil: Number.isFinite(paused) ? paused : null,
    quietNight: raw?.push_quiet_night !== false,
    emailWeekly: raw?.email_weekly !== false,
    emailChatUnread: raw?.email_chat_unread !== false,
  };
}

export async function getPushPreferences(): Promise<PushPreferences | null> {
  const { data, error } = await supabase.rpc(
    "get_notification_preferences" as never,
  );
  if (error) return null;
  return parsePushPreferences(data as RawPrefs | null);
}

export async function setPushPreferences(change: {
  off?: PushPreferences["off"];
  allOff?: boolean;
  pausedUntil?: number | null;
  quietNight?: boolean;
}): Promise<PushPreferences> {
  const args: Record<string, unknown> = {};
  if (change.off) args._push_off = change.off;
  if (change.allOff !== undefined) args._all_off = change.allOff;
  if (change.pausedUntil === null) args._clear_pause = true;
  else if (change.pausedUntil !== undefined)
    args._paused_until = new Date(change.pausedUntil).toISOString();
  if (change.quietNight !== undefined) args._quiet_night = change.quietNight;
  const { data, error } = await supabase.rpc(
    "set_push_preferences" as never,
    args as never,
  );
  if (error) throw error;
  return parsePushPreferences(data as RawPrefs | null);
}

export async function setEmailPreferences(change: {
  weekly?: boolean;
  chatUnread?: boolean;
}): Promise<PushPreferences> {
  const args: Record<string, unknown> = {};
  if (change.weekly !== undefined) args._weekly = change.weekly;
  if (change.chatUnread !== undefined) args._chat_unread = change.chatUnread;
  const { data, error } = await supabase.rpc(
    "set_email_preferences" as never,
    args as never,
  );
  if (error) throw error;
  return parsePushPreferences(data as RawPrefs | null);
}

/** Next 08:00 in Bangkok ("ถึงเช้า"). */
export function nextBangkokMorning(now = Date.now()): number {
  const offset = 7 * 60 * 60 * 1000;
  const local = new Date(now + offset);
  let target =
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate(),
      8,
    ) - offset;
  if (target <= now) target += 24 * 60 * 60 * 1000;
  return target;
}
