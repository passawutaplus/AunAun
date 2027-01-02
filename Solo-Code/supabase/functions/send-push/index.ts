// Delivers one shared.notifications row to every device the recipient registered: web push for the
// browser, installed PWA and old Android app builds; APNs for the iOS app (rows with shell 'ios', migration
// 20261118120000_ios_push_tokens.sql); FCM for the Android app from 1.2.0 ('fcm:' endpoints, migration
// 20261120100000_android_fcm_tokens.sql). Called by the notifications_dispatch_push trigger
// (migration 20261028090000_push_notifications.sql) with { notification_id }.
//
// Some pushes wait (see holdUntil in ../_shared/push-deliver.ts): new followers are summed up once a day at
// 20:00 Bangkok, and anything that is not chat / hiring / money waits out quiet hours (22:00–08:00).
// Those go into shared.push_queue (migration 20261129120000_push_queue.sql) and push-flush sends them.
//
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…), PUSH_DISPATCH_SECRET,
// for iOS APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (see ../_shared/apns.ts),
// and for Android FCM_SERVICE_ACCOUNT (see ../_shared/fcm.ts).
import { createClient } from "npm:@supabase/supabase-js@2";
import { apnsConfigFromEnv } from "../_shared/apns.ts";
import { fcmConfigFromEnv } from "../_shared/fcm.ts";
import {
  alwaysSounds,
  buildPayload,
  deliverToUser,
  holdUntil,
  loadPushPrefs,
  pushAllowed,
  chatMuted,
  type NotificationRow,
  SKIP_KINDS,
} from "../_shared/push-deliver.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const expected = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  if (!expected || req.headers.get("x-internal-secret")?.trim() !== expected) {
    return json({ error: "unauthorized" }, 401);
  }

  const vapidReady = !!Deno.env.get("VAPID_PUBLIC_KEY") && !!Deno.env.get("VAPID_PRIVATE_KEY");
  if (!vapidReady && !apnsConfigFromEnv() && !fcmConfigFromEnv()) {
    return json({ error: "push_not_configured" }, 500);
  }

  let notificationId: string;
  try {
    notificationId = String((await req.json()).notification_id ?? "");
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  if (!/^[0-9a-f-]{36}$/i.test(notificationId)) return json({ error: "invalid_body" }, 400);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const shared = admin.schema("shared");

  const { data: row } = await shared
    .from("notifications")
    .select("id, user_id, app, kind, title, body, link, metadata")
    .eq("id", notificationId)
    .maybeSingle<NotificationRow>();
  if (!row || row.app !== "anthem" || SKIP_KINDS.test(row.kind)) return json({ skipped: true });

  const { count } = await shared
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", row.user_id);
  if (!count) return json({ sent: 0 });

  const prefs = await loadPushPrefs(admin, row.user_id);
  if (!pushAllowed(prefs, row.kind)) return json({ skipped: "preferences" });
  if (await chatMuted(admin, row)) return json({ skipped: "chat_muted" });

  const until = holdUntil(row.kind, new Date(), prefs.quietNight);
  if (until) {
    const { error } = await shared.from("push_queue").upsert(
      {
        notification_id: row.id,
        user_id: row.user_id,
        kind: row.kind,
        send_after: until.toISOString(),
      },
      { onConflict: "notification_id", ignoreDuplicates: true },
    );
    // Queue table missing (migration not applied yet): fall back to pushing now.
    if (!error) return json({ queued: until.toISOString() });
    console.warn("[send-push] queue", error.message);
  }

  const payload = {
    ...(await buildPayload(admin, row)),
    always_sound: alwaysSounds(row.kind),
  };
  const sent = await deliverToUser(admin, row.user_id, payload, row.kind === "chat.message");
  return json({ sent });
});
