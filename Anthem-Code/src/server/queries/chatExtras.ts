/** Data for the new chat's extras (redesign/chat/useChatExtras.ts): emoji reactions, the pinned message, typing. */
import { supabase } from "@/integrations/supabase/client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (name: string) => supabase.from(name as never) as any;

export type ReactionRow = { message_id: string; emoji: string; user_id: string };

export async function getReactions(ids: string[]): Promise<ReactionRow[]> {
  const out: ReactionRow[] = [];
  // Small batches keep the URL short.
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await table("message_reactions").select("message_id, emoji, user_id").in("message_id", ids.slice(i, i + 80));
    if (error) throw error;
    out.push(...((data ?? []) as ReactionRow[]));
  }
  return out;
}

/** Adds or takes back my emoji; false when it did not go through. */
export async function setReaction(messageId: string, uid: string, emoji: string, on: boolean): Promise<boolean> {
  const res = on
    ? await table("message_reactions").insert({ message_id: messageId, user_id: uid, emoji })
    : await table("message_reactions").delete().eq("message_id", messageId).eq("user_id", uid).eq("emoji", emoji);
  return !res.error || String(res.error.message ?? "").toLowerCase().includes("duplicate");
}

export type PinnedRow = { messageId: string | null; text: string } | null;

export async function getPinned(roomId: string): Promise<PinnedRow> {
  const { data } = await table("conversations").select("announced_message_id, announced_text").eq("id", roomId).maybeSingle();
  const row = data as { announced_message_id: string | null; announced_text: string | null } | null;
  return row?.announced_text ? { messageId: row.announced_message_id, text: row.announced_text } : null;
}

export async function setPinned(roomId: string, next: PinnedRow): Promise<boolean> {
  const { error } = await table("conversations")
    .update({ announced_message_id: next?.messageId ?? null, announced_text: next?.text ?? null })
    .eq("id", roomId);
  return !error;
}

export function subscribePinned(roomId: string, onChange: () => void): () => void {
  const ch = supabase
    .channel(`sc-chat-pin-${roomId}-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "UPDATE", schema: "shared", table: "conversations", filter: `id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => void supabase.removeChannel(ch);
}

export type TypingPayload = { uid?: string; stop?: boolean };

/** A broadcast channel of one room for "กำลังพิมพ์…" (nothing is stored). */
export function typingChannel(roomId: string, onTyping: (p: TypingPayload) => void) {
  const ch = supabase.channel(`sc-typing-${roomId}`, { config: { broadcast: { self: false } } });
  ch.on("broadcast", { event: "typing" }, ({ payload }) => onTyping(payload as TypingPayload)).subscribe();
  return {
    send: (p: TypingPayload) => void ch.send({ type: "broadcast", event: "typing", payload: p }),
    close: () => void supabase.removeChannel(ch),
  };
}

type RtChannel = ReturnType<typeof supabase.channel>;
export type TypingWatch = { topic: string; channel: RtChannel; owned: boolean };

/**
 * Chat list (owner 2026-12-16): listen for "typing" in a room on the same topic as the open chat. supabase hands back
 * the existing channel for a topic, so this joins one that is already there instead of opening a second one, and
 * returns null while an old one is still closing (try again later).
 */
export function watchTyping(roomId: string, onTyping: (p: TypingPayload) => void): TypingWatch | null {
  const topic = `realtime:sc-typing-${roomId}`;
  const existing = supabase.getChannels().find((c) => c.topic === topic);
  if (existing && existing.state !== "joined" && existing.state !== "joining") return null;
  const channel = existing ?? supabase.channel(`sc-typing-${roomId}`, { config: { broadcast: { self: false } } });
  channel.on("broadcast", { event: "typing" }, ({ payload }) => onTyping(payload as TypingPayload));
  if (!existing) channel.subscribe();
  return { topic, channel, owned: !existing };
}

/** False once the channel was closed (e.g. the open chat that shared it left): watch again. */
export const typingWatchAlive = (w: TypingWatch) => supabase.getChannels().some((c) => c === w.channel);

/** Closes the channel only if the list opened it. */
export function unwatchTyping(w: TypingWatch) {
  if (w.owned) void supabase.removeChannel(w.channel);
}

/* ───────────── edit (15 minutes) ───────────── */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

export const EDIT_MINUTES = 15;

export async function editMessage(id: string, text: string): Promise<void> {
  const { error } = await rpc("edit_message", { p_message_id: id, p_content: text });
  if (!error) return;
  const msg = String(error.message ?? "");
  if (msg.includes("EDIT_NOT_ALLOWED")) throw new Error(`แก้ไขได้ภายใน ${EDIT_MINUTES} นาทีหลังส่งเท่านั้น`);
  if (msg.includes("EDIT_TEXT_INVALID")) throw new Error("ข้อความนี้แก้ไขแบบนี้ไม่ได้");
  throw new Error("แก้ไขไม่สำเร็จ ลองอีกครั้ง");
}

/* ───────────── quick replies ───────────── */

export type QuickReply = { id: string; title: string; body: string; sort: number };

export async function getQuickReplies(uid: string): Promise<QuickReply[]> {
  const { data, error } = await table("chat_quick_replies").select("id, title, body, sort").eq("user_id", uid).order("sort").order("created_at");
  if (error) throw error;
  return (data ?? []) as QuickReply[];
}

export async function addQuickReply(uid: string, title: string, body: string, sort: number): Promise<void> {
  const { error } = await table("chat_quick_replies").insert({ user_id: uid, title: title.trim(), body: body.trim(), sort });
  if (error) throw new Error("บันทึกไม่สำเร็จ ลองอีกครั้ง");
}

export async function deleteQuickReply(id: string): Promise<void> {
  const { error } = await table("chat_quick_replies").delete().eq("id", id);
  if (error) throw new Error("ลบไม่สำเร็จ ลองอีกครั้ง");
}

/* ───────────── away auto-reply ───────────── */

export type Away = { enabled: boolean; message: string; until: string | null };

export async function getAway(uid: string): Promise<Away> {
  const { data } = await table("chat_away").select("enabled, message, until").eq("user_id", uid).maybeSingle();
  const row = data as Away | null;
  return { enabled: !!row?.enabled, message: row?.message ?? "", until: row?.until ?? null };
}

export async function saveAway(uid: string, a: Away): Promise<void> {
  const { error } = await table("chat_away").upsert(
    { user_id: uid, enabled: a.enabled, message: a.message.trim(), until: a.until, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) throw new Error("บันทึกไม่สำเร็จ ลองอีกครั้ง");
}

/* ───────────── my private room labels ───────────── */

export const ROOM_LABELS = ["inquiry", "working", "awaiting_payment", "done"] as const;
export type RoomLabel = (typeof ROOM_LABELS)[number];

export async function getMyLabels(uid: string): Promise<Record<string, RoomLabel>> {
  const { data, error } = await table("conversation_prefs").select("conversation_id, label").eq("user_id", uid).not("label", "is", null);
  if (error) return {};
  const out: Record<string, RoomLabel> = {};
  for (const r of (data ?? []) as Array<{ conversation_id: string; label: RoomLabel }>) out[r.conversation_id] = r.label;
  return out;
}

export async function setMyLabel(uid: string, roomId: string, label: RoomLabel | null): Promise<void> {
  const { error } = await table("conversation_prefs").upsert(
    { conversation_id: roomId, user_id: uid, label, updated_at: new Date().toISOString() },
    { onConflict: "conversation_id,user_id" },
  );
  if (error) throw new Error("ตั้งป้ายไม่สำเร็จ ลองอีกครั้ง");
}

/* ───────────── my private note on a chat (next to the label) ───────────── */

export const NOTE_MAX = 500;

/**
 * My notes by room, or null when the database has no `note` column yet (migration 20261212150000 not run):
 * the note box then stays hidden.
 */
export async function getMyNotes(uid: string): Promise<Record<string, string> | null> {
  const { data, error } = await table("conversation_prefs").select("conversation_id, note").eq("user_id", uid).not("note", "is", null);
  if (error) return null;
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as Array<{ conversation_id: string; note: string | null }>) if (r.note) out[r.conversation_id] = r.note;
  return out;
}

export async function setMyNote(uid: string, roomId: string, note: string): Promise<void> {
  const clean = note.slice(0, NOTE_MAX);
  const { error } = await table("conversation_prefs").upsert(
    { conversation_id: roomId, user_id: uid, note: clean.trim() ? clean : null, updated_at: new Date().toISOString() },
    { onConflict: "conversation_id,user_id" },
  );
  if (error) throw new Error("บันทึกโน้ตไม่สำเร็จ ลองอีกครั้ง");
}

/* ───────────── comments pinned on a picture ───────────── */

export type Annotation = { id: string; message_id: string; user_id: string; x: number; y: number; body: string; resolved_at: string | null; created_at: string };

export async function getAnnotations(roomId: string): Promise<Annotation[]> {
  const { data, error } = await table("message_annotations")
    .select("id, message_id, user_id, x, y, body, resolved_at, created_at")
    .eq("conversation_id", roomId)
    .order("created_at")
    .limit(500);
  if (error) return [];
  return (data ?? []) as Annotation[];
}

export async function addAnnotation(roomId: string, messageId: string, uid: string, x: number, y: number, body: string): Promise<void> {
  const { error } = await table("message_annotations").insert({ conversation_id: roomId, message_id: messageId, user_id: uid, x, y, body: body.trim() });
  if (error) throw new Error("ส่งคอมเมนต์ไม่สำเร็จ ลองอีกครั้ง");
}

export async function resolveAnnotation(id: string, done: boolean): Promise<void> {
  const { error } = await table("message_annotations").update({ resolved_at: done ? new Date().toISOString() : null }).eq("id", id);
  if (error) throw new Error("ทำไม่สำเร็จ ลองอีกครั้ง");
}

export async function deleteAnnotation(id: string): Promise<void> {
  const { error } = await table("message_annotations").delete().eq("id", id);
  if (error) throw new Error("ลบไม่สำเร็จ ลองอีกครั้ง");
}

/* ───────────── event invites and meetups ───────────── */

export type Rsvp = "going" | "maybe" | "no";
export type PlanRow = {
  id: string;
  conversation_id: string;
  created_by: string;
  kind: "event" | "meetup";
  event_id: string | null;
  title: string;
  starts_at: string | null;
  place: string | null;
  note: string | null;
  cancelled_at: string | null;
  created_at: string;
  rsvps: Array<{ user_id: string; status: Rsvp }>;
  /** The event's cover (event invites only; read from anthem.events). */
  cover_url?: string | null;
};

export async function getPlans(roomId: string): Promise<PlanRow[]> {
  const { data, error } = await table("chat_plans")
    .select("id, conversation_id, created_by, kind, event_id, title, starts_at, place, note, cancelled_at, created_at, rsvps:chat_plan_rsvps(user_id, status)")
    .eq("conversation_id", roomId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return [];
  const plans = (data ?? []) as PlanRow[];
  // Covers live in anthem.events (another schema, so no embed): one extra read for the event invites.
  const ids = [...new Set(plans.map((p) => p.event_id).filter((x): x is string => !!x))];
  if (ids.length) {
    const ev = await table("events").select("id, cover_url").in("id", ids);
    const covers = new Map(((ev.data ?? []) as Array<{ id: string; cover_url: string | null }>).map((e) => [e.id, e.cover_url]));
    for (const p of plans) if (p.event_id) p.cover_url = covers.get(p.event_id) ?? null;
  }
  return plans;
}

export async function createPlan(p: {
  roomId: string;
  uid: string;
  kind: "event" | "meetup";
  eventId?: string | null;
  title: string;
  startsAt: string | null;
  place?: string | null;
  note?: string | null;
}): Promise<string> {
  const { data, error } = await table("chat_plans")
    .insert({
      conversation_id: p.roomId,
      created_by: p.uid,
      kind: p.kind,
      event_id: p.eventId ?? null,
      title: p.title.trim().slice(0, 120),
      starts_at: p.startsAt,
      place: p.place?.trim() || null,
      note: p.note?.trim() || null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("สร้างนัดไม่สำเร็จ ลองอีกครั้ง");
  const id = (data as { id: string }).id;
  // The one who invites is going.
  await table("chat_plan_rsvps").insert({ plan_id: id, user_id: p.uid, status: "going" });
  return id;
}

/**
 * Only status and updated_at may be updated (column grant), and an upsert also
 * sets plan_id and user_id, so: update my row, or add it when there is none.
 */
export async function setRsvp(planId: string, uid: string, status: Rsvp): Promise<void> {
  const updated = await table("chat_plan_rsvps")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("plan_id", planId)
    .eq("user_id", uid)
    .select("plan_id");
  if (!updated.error && (updated.data ?? []).length > 0) return;
  const added = updated.error ? updated : await table("chat_plan_rsvps").insert({ plan_id: planId, user_id: uid, status });
  if (added.error) throw new Error("ตอบไม่สำเร็จ ลองอีกครั้ง");
}

export async function cancelPlan(planId: string): Promise<void> {
  const { error } = await table("chat_plans").update({ cancelled_at: new Date().toISOString() }).eq("id", planId);
  if (error) throw new Error("ยกเลิกนัดไม่สำเร็จ ลองอีกครั้ง");
}

export type UpcomingEvent = { id: string; title: string; cover_url: string | null; starts_on: string | null; ends_on: string | null; location_name: string | null };

/** Events that have not ended yet (soonest first), for "แชร์อีเวนต์" / "ชวนไปด้วยกัน". */
export async function getUpcomingEvents(q: string): Promise<UpcomingEvent[]> {
  const today = new Date().toISOString().slice(0, 10);
  let query = table("events")
    .select("id, title, cover_url, starts_on, ends_on, location_name")
    .eq("status", "published")
    .is("parent_id", null)
    .or(`ends_on.gte.${today},and(ends_on.is.null,starts_on.gte.${today})`)
    .order("starts_on", { ascending: true })
    .limit(30);
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.ilike("title", `%${term}%`);
  const { data, error } = await query;
  if (error) return [];
  return (data ?? []) as UpcomingEvent[];
}
