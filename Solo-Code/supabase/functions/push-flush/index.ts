// Sends the pushes send-push held back in shared.push_queue (migration 20261129120000_push_queue.sql):
// - new followers: one summary per person, "A และอีก 2 คนเริ่มติดตามคุณ" (20:00 Bangkok)
// - anything held over quiet hours: the one notification, or "N new notifications" (08:00 Bangkok)
// Rows the person already read in the app are dropped without a push.
// Called hourly by the samecor-push-flush cron with header x-internal-secret = PUSH_DISPATCH_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  absolute,
  type Admin,
  actorProfile,
  BADGE,
  buildPayload,
  deliverToUser,
  DIGEST_KINDS,
  FALLBACK_ICON,
  loadPushPrefs,
  type NotificationRow,
  pushAllowed,
  type PushPayload,
  SITE,
  truncate,
} from "../_shared/push-deliver.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type QueueRow = { id: string; user_id: string; notification_id: string; kind: string };
type Note = NotificationRow & { is_read: boolean | null; is_dismissed: boolean | null };

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const expected = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  if (!expected || req.headers.get("x-internal-secret")?.trim() !== expected) {
    return json({ error: "unauthorized" }, 401);
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const shared = admin.schema("shared");

  const { data: due, error } = await shared
    .from("push_queue")
    .select("id, user_id, notification_id, kind")
    .is("sent_at", null)
    .lte("send_after", new Date().toISOString())
    .order("created_at")
    .limit(2000);
  if (error) return json({ error: error.message }, 500);
  if (!due?.length) return json({ users: 0, sent: 0 });

  const ids = (due as QueueRow[]).map((q) => q.notification_id);
  const { data: notes } = await shared
    .from("notifications")
    .select("id, user_id, app, kind, title, body, link, metadata, is_read, is_dismissed")
    .in("id", ids);
  const byId = new Map(((notes as Note[] | null) ?? []).map((n) => [n.id, n]));

  // Claim first, so an overlapping run cannot push the same rows twice.
  await shared
    .from("push_queue")
    .update({ sent_at: new Date().toISOString() })
    .in(
      "id",
      (due as QueueRow[]).map((q) => q.id),
    );

  const perUser = new Map<string, Note[]>();
  for (const q of due as QueueRow[]) {
    const n = byId.get(q.notification_id);
    if (!n || n.is_read || n.is_dismissed) continue;
    perUser.set(q.user_id, [...(perUser.get(q.user_id) ?? []), n]);
  }

  let sent = 0;
  for (const [userId, queued] of perUser) {
    // Settings may have changed since the row was queued (switched off, paused, stopped all).
    const prefs = await loadPushPrefs(admin, userId);
    const list = queued.filter((n) => pushAllowed(prefs, n.kind));
    if (!list.length) continue;
    const follows = list.filter((n) => DIGEST_KINDS.test(n.kind));
    const others = list.filter((n) => !DIGEST_KINDS.test(n.kind));
    try {
      if (follows.length)
        sent += await deliverToUser(admin, userId, await followSummary(admin, follows), false);
      if (others.length === 1) {
        sent += await deliverToUser(admin, userId, await buildPayload(admin, others[0]), false);
      } else if (others.length > 1) {
        sent += await deliverToUser(admin, userId, roundUp(others), false);
      }
    } catch (err) {
      console.warn("[push-flush]", userId, err instanceof Error ? err.message : err);
    }
  }
  return json({ users: perUser.size, sent });
});

async function followSummary(admin: Admin, follows: Note[]): Promise<PushPayload> {
  const actorIds = [
    ...new Set(
      follows
        .map((n) => (n.metadata ?? {}).follower_id ?? (n.metadata ?? {}).actor_id)
        .filter((v): v is string => typeof v === "string"),
    ),
  ];
  const first = await actorProfile(admin, actorIds[0]);
  const count = Math.max(actorIds.length, 1);
  const name = first?.name ?? "มีคน";
  const single = count === 1;
  return {
    title: single ? "New follower" : `${count} new followers`,
    body: single
      ? `${name} เริ่มติดตามคุณ · ดูโปรไฟล์ แล้วติดตามกลับได้`
      : `${name} และอีก ${count - 1} คนเริ่มติดตามคุณ`,
    icon: first?.icon ?? FALLBACK_ICON,
    badge: BADGE,
    url: single && actorIds[0] ? `${SITE}/u/${actorIds[0]}` : `${SITE}/notifications`,
    tag: "follow-digest",
    renotify: false,
    actions: [{ action: "open", title: single ? "View profile" : "View all" }],
  };
}

function roundUp(list: Note[]): PushPayload {
  const latest = list[list.length - 1];
  const head = latest.title?.trim() || "SAMECOR";
  return {
    title: list.length === 1 ? head : `${list.length} new notifications`,
    body: truncate(
      list.length === 1 ? latest.body?.trim() || "" : `${head} และอีก ${list.length - 1} รายการ`,
      140,
    ),
    icon: FALLBACK_ICON,
    badge: BADGE,
    url: list.length === 1 ? absolute(latest.link) : `${SITE}/notifications`,
    tag: "morning-roundup",
    renotify: false,
    actions: [{ action: "open", title: "Open" }],
  };
}
