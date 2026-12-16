/**
 * Chat of the new design (step 12): pure async reads. Hooks live in src/redesign/chat.
 * 1:1 chats (connect + the old hire / collab rooms as plain chats) and plain groups (no hire / collab tag) show.
 * `conversation_prefs`, `chat_room_meta` and `chat_unread_rooms` come with the step-12 SQL: until the owner runs it,
 * every read here falls back to what the old tables can tell (no mute, no accepted requests).
 */
import { supabase } from "@/integrations/supabase/client";
import { profilesPublicFrom } from "@/lib/profileAccess";
import { isBenignQueryError } from "@/lib/supabaseErrors";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

const ROOM_LIMIT = 100;
const MESSAGE_LIMIT = 150;

export type RoomRow = {
  id: string;
  kind: string | null;
  request_id?: string | null;
  client_id: string | null;
  freelancer_id: string | null;
  created_by: string | null;
  last_message_at: string | null;
  created_at: string;
  /** Group rooms only. */
  title?: string | null;
  conversation_type?: string | null;
  group_tag?: string | null;
};

export const isGroupRow = (r: Pick<RoomRow, "conversation_type" | "kind">) => r.conversation_type === "group" || r.kind === "group";

const ROOM_COLS = "id, kind, request_id, client_id, freelancer_id, created_by, last_message_at, created_at, conversation_type, title, group_tag";

export type RoomMeta = {
  muted: boolean;
  acceptedAt: string | null;
  seenAt: string | null;
  /** I wrote in this room at least once (a reply counts as accepting a request). */
  iSent: boolean;
  /** Messages from the other side not read yet (and newer than `seenAt`). */
  unread: number;
};

export type LastMessageRow = {
  conversation_id: string;
  content: string | null;
  attachment_url: string | null;
  sender_id: string;
  created_at: string;
  message_type: string | null;
  deleted_at: string | null;
};

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  attachment_url: string | null;
  message_type: string | null;
  project_id: string | null;
  /** Whose profile a "profile" message shares (old rows without it share the sender). */
  profile_user_id?: string | null;
  /** The message this one answers (reply with a quote). */
  reply_to_id?: string | null;
  created_at: string;
  deleted_at: string | null;
  read_at: string | null;
  /** Edited by its sender (within 15 minutes): "แก้ไขแล้ว". */
  edited_at?: string | null;
  /** Sent by the away auto-reply. */
  auto_reply?: boolean | null;
};

export type ChatPersonRow = {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  sc_categories: string[] | null;
  /** Last time the app was open (bumped every few minutes while it is on screen): the green "online" dot. */
  last_active_at?: string | null;
};

export const otherOf = (room: Pick<RoomRow, "client_id" | "freelancer_id">, me: string) =>
  room.client_id === me ? room.freelancer_id : room.client_id;

/** My rooms (1:1 and plain groups), newest first, without the ones I hid (Ignore / Report / Block / Leave hide a room). */
export async function getMyRooms(me: string): Promise<RoomRow[]> {
  const [rooms, hides, mem] = await Promise.all([
    supabase
      .from("conversations")
      .select(ROOM_COLS)
      .or(`client_id.eq.${me},freelancer_id.eq.${me}`)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(ROOM_LIMIT),
    supabase.from("conversation_hides").select("conversation_id").eq("user_id", me),
    supabase.from("conversation_members").select("conversation_id").eq("user_id", me).limit(ROOM_LIMIT),
  ]);
  if (rooms.error) throw rooms.error;
  const hidden = new Set(((hides.data ?? []) as Array<{ conversation_id: string }>).map((h) => h.conversation_id));
  const have = new Set(((rooms.data ?? []) as Array<{ id: string }>).map((r) => r.id));
  const groupIds = ((mem.data ?? []) as Array<{ conversation_id: string }>).map((m) => m.conversation_id).filter((id) => !have.has(id));
  let more: RoomRow[] = [];
  if (groupIds.length) {
    const g = await supabase.from("conversations").select(ROOM_COLS).in("id", groupIds);
    if (!g.error) more = (g.data ?? []) as unknown as RoomRow[];
  }
  const all = [...((rooms.data ?? []) as unknown as RoomRow[]), ...more].sort((a, b) =>
    (b.last_message_at ?? b.created_at).localeCompare(a.last_message_at ?? a.created_at),
  );
  return all
    .filter((r) => (isGroupRow(r) ? !r.group_tag : r.kind !== "studio"))
    .filter((r) => !hidden.has(r.id) && (isGroupRow(r) || !!otherOf(r, me)));
}

/** Members of group rooms (RLS lets members read each other). */
export async function getGroupMembers(ids: string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  if (!ids.length) return out;
  const { data, error } = await supabase.from("conversation_members").select("conversation_id, user_id").in("conversation_id", ids);
  if (error) throw error;
  for (const r of (data ?? []) as Array<{ conversation_id: string; user_id: string }>) (out[r.conversation_id] ??= []).push(r.user_id);
  return out;
}

/** An old hire room whose request was declined with "lock the chat" refuses new messages (HIRE_CHAT_LOCKED). */
export async function getHireRoomLocked(requestId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("hiring_requests")
    .select("id")
    .eq("id", requestId)
    .eq("post_reject_chat", "locked")
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

/** Same, for reusing a room when greeting: an error counts as locked (a new chat is opened instead). */
export const isHireRoomLocked = (requestId: string): Promise<boolean> => getHireRoomLocked(requestId).catch(() => true);

/** People I blocked (the chat says why I cannot write; blocks the other way get the plain reason). */
export async function getMyBlockedIds(me: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("user_blocks").select("blocked_id").eq("blocker_id", me);
  if (error) throw error;
  return new Set(((data ?? []) as Array<{ blocked_id: string }>).map((r) => r.blocked_id));
}

/** Mute / accepted / seen / unread per room (one RPC); before the step-12 SQL: unread + "I wrote here" from messages. */
export async function getRoomMeta(me: string, ids: string[]): Promise<Record<string, RoomMeta>> {
  const out: Record<string, RoomMeta> = {};
  if (!ids.length) return out;
  const { data, error } = await rpc("chat_room_meta", { conv_ids: ids });
  if (!error) {
    for (const r of (data ?? []) as Array<{ conversation_id: string; muted: boolean | null; accepted_at: string | null; seen_at: string | null; i_sent: boolean | null; unread: number | null }>) {
      out[r.conversation_id] = { muted: !!r.muted, acceptedAt: r.accepted_at, seenAt: r.seen_at, iSent: !!r.i_sent, unread: r.unread ?? 0 };
    }
    return out;
  }
  if (!isBenignQueryError(error)) throw error;
  const [unread, mine] = await Promise.all([
    supabase
      .from("messages")
      .select("conversation_id")
      .in("conversation_id", ids)
      .neq("sender_id", me)
      .is("read_at", null)
      .is("deleted_at", null)
      .neq("message_type", "system")
      .limit(2000),
    supabase.from("messages").select("conversation_id").in("conversation_id", ids).eq("sender_id", me).limit(2000),
  ]);
  if (unread.error) throw unread.error;
  if (mine.error) throw mine.error;
  for (const id of ids) out[id] = { muted: false, acceptedAt: null, seenAt: null, iSent: false, unread: 0 };
  for (const r of (unread.data ?? []) as Array<{ conversation_id: string }>) out[r.conversation_id].unread++;
  for (const r of (mine.data ?? []) as Array<{ conversation_id: string }>) out[r.conversation_id].iSent = true;
  return out;
}

export async function getLastMessages(ids: string[]): Promise<Record<string, LastMessageRow>> {
  if (!ids.length) return {};
  const { data, error } = await rpc("chat_last_messages", { conv_ids: ids });
  if (error) throw error;
  const out: Record<string, LastMessageRow> = {};
  for (const r of (data ?? []) as LastMessageRow[]) out[r.conversation_id] = r;
  return out;
}

export async function getChatPeople(ids: string[]): Promise<Record<string, ChatPersonRow>> {
  if (!ids.length) return {};
  const cols = "user_id, username, display_name, avatar_url, sc_categories";
  let { data, error } = await profilesPublicFrom()
    .select(`${cols}, last_active_at` as "*")
    .in("user_id", ids);
  // Without the column (older view) the list still loads, only with no online dots.
  if (error && isBenignQueryError(error)) ({ data, error } = await profilesPublicFrom().select(cols as "*").in("user_id", ids));
  if (error) throw error;
  const out: Record<string, ChatPersonRow> = {};
  for (const p of (data ?? []) as unknown as ChatPersonRow[]) out[p.user_id] = p;
  return out;
}

/** Red number on the chat buttons: rooms with something unread that are not muted (old count before the SQL). */
export async function getUnreadRooms(): Promise<number> {
  const { data, error } = await rpc("chat_unread_rooms");
  if (!error) return Number(data ?? 0);
  if (!isBenignQueryError(error)) throw error;
  const old = await rpc("chat_unread_count");
  if (old.error) throw old.error;
  return Number(old.data ?? 0);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One room by id (`/chat/:id` from a notification, older than the newest 100). `null` when it is not there,
 * not mine, or a hire / collab / studio group (those stay in the old chat).
 */
export async function getRoom(id: string, me: string): Promise<RoomRow | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await supabase.from("conversations").select(ROOM_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  const r = data as unknown as RoomRow | null;
  if (!r || r.kind === "studio") return null;
  if (isGroupRow(r)) {
    if (r.group_tag) return null;
    const m = await supabase.from("conversation_members").select("user_id").eq("conversation_id", id).eq("user_id", me).maybeSingle();
    return m.data ? r : null;
  }
  if (r.client_id !== me && r.freelancer_id !== me) return null;
  return otherOf(r, me) ? r : null;
}

export type ChatEventRow = {
  id: string;
  title: string | null;
  cover_url: string | null;
  starts_on: string | null;
  ends_on: string | null;
  location_name: string | null;
};

/** Events linked in chat texts (`/exhibition/<id>`): the card under the bubble. */
export async function getChatEvents(ids: string[]): Promise<Record<string, ChatEventRow>> {
  if (!ids.length) return {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.from("events" as never) as any).select("id, title, cover_url, starts_on, ends_on, location_name").in("id", ids);
  if (error) throw error;
  const out: Record<string, ChatEventRow> = {};
  for (const e of (data ?? []) as unknown as ChatEventRow[]) out[e.id] = e;
  return out;
}

const MESSAGE_SELECT =
  "id, conversation_id, sender_id, content, attachment_url, message_type, project_id, profile_user_id, reply_to_id, created_at, deleted_at, read_at, edited_at, auto_reply";

/** Newest 150 messages of a room, oldest first. */
export async function getRoomMessages(id: string): Promise<MessageRow[]> {
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_SELECT)
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(MESSAGE_LIMIT);
  if (error) throw error;
  return ((data ?? []) as unknown as MessageRow[]).reverse();
}

/** Messages a reply quotes that are older than the loaded 150. */
export async function getMessagesByIds(ids: string[]): Promise<MessageRow[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("messages").select(MESSAGE_SELECT).in("id", ids);
  if (error) throw error;
  return (data ?? []) as unknown as MessageRow[];
}

let channelSeq = 0;

/** Realtime for a room list: any new message or room change I can see. Each caller gets its own channel. */
export function subscribeRooms(uid: string, onChange: () => void): () => void {
  const ch = supabase
    .channel(`sc-chat-rooms-${uid}-${++channelSeq}`)
    .on("postgres_changes", { event: "INSERT", schema: "shared", table: "messages" }, onChange)
    .on("postgres_changes", { event: "*", schema: "shared", table: "conversations" }, onChange)
    .subscribe();
  return () => void supabase.removeChannel(ch);
}

/** Realtime for one open room (new, unsent or read messages). */
export function subscribeRoom(roomId: string, onChange: () => void): () => void {
  const ch = supabase
    .channel(`sc-chat-msgs-${roomId}-${++channelSeq}`)
    .on("postgres_changes", { event: "*", schema: "shared", table: "messages", filter: `conversation_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => void supabase.removeChannel(ch);
}

/** Rooms I pinned to the top of the chat list (newest pin first). Empty before the table exists. */
export async function getMyRoomPins(me: string): Promise<Record<string, string>> {
  const { data, error } = await supabase
    .from("conversation_pins")
    .select("conversation_id, pinned_at")
    .eq("user_id", me)
    .order("pinned_at", { ascending: false });
  if (error) {
    if (isBenignQueryError(error)) return {};
    throw error;
  }
  const out: Record<string, string> = {};
  for (const p of (data ?? []) as { conversation_id: string; pinned_at: string }[]) out[p.conversation_id] = p.pinned_at;
  return out;
}

export type MessageHit = LastMessageRow & { id: string };

/** Chat list search inside message text, only in the given rooms (mine). Newest first. */
export async function searchMyMessages(roomIds: string[], q: string, limit = 30): Promise<MessageHit[]> {
  const term = q.trim().replace(/[%_\\,()]/g, " ").trim();
  if (term.length < 2 || !roomIds.length) return [];
  const { data, error } = await supabase
    .from("messages")
    .select("id, conversation_id, content, attachment_url, sender_id, created_at, message_type, deleted_at")
    .in("conversation_id", roomIds.slice(0, 100))
    .is("deleted_at", null)
    .ilike("content", `%${term}%`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    if (isBenignQueryError(error)) return [];
    throw error;
  }
  return ((data ?? []) as unknown as MessageHit[]).filter((m) => !!m.content);
}
