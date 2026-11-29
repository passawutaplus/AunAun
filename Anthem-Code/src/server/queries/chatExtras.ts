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
