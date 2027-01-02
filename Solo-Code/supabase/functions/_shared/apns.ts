// Apple Push Notification service (APNs) for the SAMECOR iOS app, using token auth:
// a short JWT signed with the team's .p8 key, sent over HTTP/2 to api.push.apple.com.
//
// Secrets: APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (full contents of AuthKey_XXXXXXXXXX.p8),
// APNS_TOPIC (bundle id, default com.samecor.app), APNS_HOST (default api.push.apple.com; TestFlight and
// App Store builds use production, only Xcode debug builds need api.sandbox.push.apple.com).

import { signEs256Jwt } from "./es256-jwt.ts";

export type ApnsConfig = {
  keyId: string;
  teamId: string;
  privateKey: string;
  topic: string;
  host: string;
};

export type ApnsMessage = {
  title: string;
  body: string;
  /** Opened when the notification is tapped (src/lib/pushNotifications.ts reads data.url). */
  url: string;
  /** Same id → the new notification replaces the old one (like the web push tag). */
  collapseId?: string;
  highPriority?: boolean;
  /** https image; the app's Notification Service Extension downloads it and shows it in the notification. */
  image?: string;
  /** Notification category the app registered (AppDelegate.swift): "CHAT_MESSAGE" adds the Reply field. */
  category?: string;
  /** Extra top-level keys for the app, e.g. the chat sender for the avatar and the reply token. */
  extra?: Record<string, string>;
  /** Red number on the app icon: unread notifications. */
  badge?: number;
  /** Sound file inside the app (iOS 1.5.0+ with "SamecorSounds"); "default" = the phone's own sound. */
  sound?: string;
  /** Repeats with the same key within 30 s stay silent (NotificationService.swift). Absent = always sounds. */
  soundKey?: string;
};

export type ApnsResult =
  | { ok: true }
  | { ok: false; status: number; reason: string; gone: boolean };

export function apnsConfigFromEnv(): ApnsConfig | null {
  const keyId = Deno.env.get("APNS_KEY_ID")?.trim();
  const teamId = Deno.env.get("APNS_TEAM_ID")?.trim();
  const privateKey = Deno.env.get("APNS_PRIVATE_KEY")?.trim();
  if (!keyId || !teamId || !privateKey) return null;
  return {
    keyId,
    teamId,
    privateKey,
    topic: Deno.env.get("APNS_TOPIC")?.trim() || "com.samecor.app",
    host: Deno.env.get("APNS_HOST")?.trim() || "api.push.apple.com",
  };
}

let cachedToken: { jwt: string; issuedAt: number; keyId: string } | null = null;

/** Apple accepts a provider token for an hour and rejects refreshing it more than every 20 minutes. */
async function providerToken(config: ApnsConfig): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.keyId === config.keyId && now - cachedToken.issuedAt < 50 * 60) {
    return cachedToken.jwt;
  }
  const jwt = await signEs256Jwt(config.keyId, config.privateKey, { iss: config.teamId, iat: now });
  cachedToken = { jwt, issuedAt: now, keyId: config.keyId };
  return jwt;
}

export async function sendApns(
  config: ApnsConfig,
  deviceToken: string,
  message: ApnsMessage,
): Promise<ApnsResult> {
  const headers: Record<string, string> = {
    authorization: `bearer ${await providerToken(config)}`,
    "apns-topic": config.topic,
    "apns-push-type": "alert",
    "apns-priority": message.highPriority ? "10" : "5",
    "apns-expiration": String(Math.floor(Date.now() / 1000) + 24 * 60 * 60),
    "content-type": "application/json",
  };
  if (message.collapseId) headers["apns-collapse-id"] = message.collapseId.slice(0, 64);

  const payload = {
    aps: {
      alert: { title: message.title, body: message.body },
      sound: message.sound ?? "default",
      ...(typeof message.badge === "number" ? { badge: message.badge } : {}),
      ...(message.collapseId ? { "thread-id": message.collapseId } : {}),
      ...(message.category ? { category: message.category } : {}),
      // Wakes the Notification Service Extension so it can attach the image or the sender's avatar.
      // It also keeps quick repeats quiet (sound_key).
      ...(message.image || message.extra?.sender_name || message.soundKey
        ? { "mutable-content": 1 }
        : {}),
    },
    ...(message.extra ?? {}),
    url: message.url,
    ...(message.soundKey ? { sound_key: message.soundKey } : {}),
    ...(message.image ? { image: message.image } : {}),
  };

  const res = await fetch(`https://${config.host}/3/device/${deviceToken}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (res.ok) return { ok: true };

  let reason = "";
  try {
    reason = String((await res.json()).reason ?? "");
  } catch {
    // empty body
  }
  // 410 = the app was removed or notifications turned off; these 400s mean the token can never work.
  const gone =
    res.status === 410 ||
    (res.status === 400 && /BadDeviceToken|DeviceTokenNotForTopic/.test(reason));
  return { ok: false, status: res.status, reason, gone };
}
