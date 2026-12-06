/**
 * Group chat extras (owner 2026-12-06): polls, invite links, several pinned messages, "only when mentioned".
 * They come with 20261206120000_redesign_group_chat_extras.sql: until it runs, every read says "not ready" and the
 * screens hide these tools (no error shown).
 */
import { supabase } from "@/integrations/supabase/client";
import { isBenignQueryError } from "@/lib/supabaseErrors";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (name: string) => supabase.from(name as never) as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

/** Thrown by reads when the SQL has not run yet. */
export const NOT_READY = "GROUP_EXTRAS_NOT_READY";
const check = (error: { message?: string; code?: string } | null) => {
  if (!error) return;
  if (isBenignQueryError(error)) throw new Error(NOT_READY);
  throw error;
};

/* ───────────── polls ───────────── */

export type PollRow = {
  id: string;
  conversation_id: string;
  created_by: string;
  question: string;
  options: string[];
  multi: boolean;
  closed_at: string | null;
  created_at: string;
};
export type PollVote = { poll_id: string; user_id: string; option_idx: number };

export async function getPolls(roomId: string): Promise<{ polls: PollRow[]; votes: PollVote[] }> {
  const { data, error } = await table("chat_polls").select("*").eq("conversation_id", roomId).order("created_at", { ascending: false }).limit(50);
  check(error);
  const polls = (data ?? []) as PollRow[];
  if (!polls.length) return { polls, votes: [] };
  const v = await table("chat_poll_votes").select("poll_id, user_id, option_idx").in("poll_id", polls.map((p) => p.id));
  check(v.error);
  return { polls, votes: (v.data ?? []) as PollVote[] };
}

export async function createPoll(roomId: string, uid: string, question: string, options: string[], multi: boolean): Promise<string> {
  const { data, error } = await table("chat_polls")
    .insert({ conversation_id: roomId, created_by: uid, question: question.trim(), options: options.map((o) => o.trim()).filter(Boolean), multi })
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

/** Tap an option: single choice replaces my vote, multi toggles it. */
export async function votePoll(poll: Pick<PollRow, "id" | "multi">, uid: string, idx: number, mine: number[]): Promise<void> {
  const had = mine.includes(idx);
  if (!poll.multi) {
    const del = await table("chat_poll_votes").delete().eq("poll_id", poll.id).eq("user_id", uid);
    if (del.error) throw del.error;
    if (had) return;
  } else if (had) {
    const del = await table("chat_poll_votes").delete().eq("poll_id", poll.id).eq("user_id", uid).eq("option_idx", idx);
    if (del.error) throw del.error;
    return;
  }
  const ins = await table("chat_poll_votes").insert({ poll_id: poll.id, user_id: uid, option_idx: idx });
  if (ins.error) throw ins.error;
}

export async function closePoll(pollId: string): Promise<void> {
  const { error } = await table("chat_polls").update({ closed_at: new Date().toISOString() }).eq("id", pollId);
  if (error) throw error;
}

export function subscribePolls(roomId: string, onChange: () => void): () => void {
  const ch = supabase
    .channel(`sc-chat-polls-${roomId}-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "shared", table: "chat_poll_votes" }, onChange)
    .on("postgres_changes", { event: "*", schema: "shared", table: "chat_polls", filter: `conversation_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => void supabase.removeChannel(ch);
}

/* ───────────── several pins ───────────── */

export type PinRow = { message_id: string; text: string; pinned_by: string; pinned_at: string };
export const MAX_PINS = 5;

export async function getPins(roomId: string): Promise<PinRow[]> {
  const { data, error } = await table("chat_pins").select("message_id, text, pinned_by, pinned_at").eq("conversation_id", roomId).order("pinned_at", { ascending: false });
  check(error);
  return (data ?? []) as PinRow[];
}

export async function addPin(roomId: string, uid: string, messageId: string, text: string): Promise<void> {
  const { error } = await table("chat_pins").insert({ conversation_id: roomId, message_id: messageId, text: text.slice(0, 280), pinned_by: uid });
  if (error && !String(error.message ?? "").toLowerCase().includes("duplicate")) throw new Error(`ปักหมุดได้สูงสุด ${MAX_PINS} ข้อความ`);
}

export async function removePin(roomId: string, messageId: string): Promise<void> {
  const { error } = await table("chat_pins").delete().eq("conversation_id", roomId).eq("message_id", messageId);
  if (error) throw error;
}

export function subscribePins(roomId: string, onChange: () => void): () => void {
  const ch = supabase
    .channel(`sc-chat-pins-${roomId}-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "shared", table: "chat_pins", filter: `conversation_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => void supabase.removeChannel(ch);
}

/* ───────────── invite links ───────────── */

export type InvitePreview = { conversation_id: string; title: string | null; members: number; valid: boolean };

/** A link still open for this group (mine or a member's), or a new one (7 days). */
export async function getOrCreateInvite(roomId: string, uid: string): Promise<{ code: string; expires_at: string }> {
  const { data, error } = await table("group_invites")
    .select("code, expires_at")
    .eq("conversation_id", roomId)
    .is("revoked_at", null)
    .gt("expires_at", new Date(Date.now() + 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  check(error);
  const open = (data ?? [])[0] as { code: string; expires_at: string } | undefined;
  if (open) return open;
  const ins = await table("group_invites").insert({ conversation_id: roomId, created_by: uid }).select("code, expires_at").single();
  if (ins.error) throw ins.error;
  return ins.data as { code: string; expires_at: string };
}

/** Close every open link of the group (anyone who has the old link can no longer join). */
export async function revokeInvites(roomId: string): Promise<void> {
  const { error } = await table("group_invites").update({ revoked_at: new Date().toISOString() }).eq("conversation_id", roomId).is("revoked_at", null);
  if (error) throw error;
}

export async function previewInvite(code: string): Promise<InvitePreview | null> {
  const { data, error } = await rpc("group_invite_preview", { p_code: code });
  check(error);
  return ((data ?? []) as InvitePreview[])[0] ?? null;
}

export async function joinByInvite(code: string): Promise<string> {
  const { data, error } = await rpc("join_group_by_invite", { p_code: code });
  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("GROUP_FULL")) throw new Error("กลุ่มนี้เต็มแล้ว (50 คน)");
    if (msg.includes("INVITE_INVALID")) throw new Error("ลิงก์นี้หมดอายุหรือถูกปิดแล้ว");
    throw error;
  }
  return data as string;
}

/* ───────────── notify: all / only when mentioned ───────────── */

export type NotifyMode = "all" | "mentions";

export async function getNotifyMode(roomId: string, uid: string): Promise<NotifyMode> {
  const { data, error } = await table("conversation_prefs").select("notify").eq("conversation_id", roomId).eq("user_id", uid).maybeSingle();
  check(error);
  return (data as { notify?: string } | null)?.notify === "mentions" ? "mentions" : "all";
}

export async function setNotifyMode(roomId: string, uid: string, mode: NotifyMode): Promise<void> {
  const { error } = await table("conversation_prefs").upsert({ conversation_id: roomId, user_id: uid, notify: mode, updated_at: new Date().toISOString() }, { onConflict: "conversation_id,user_id" });
  if (error) throw error;
}
