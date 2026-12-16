/**
 * Chat of the new design (step 12): writes that are not "send a message" (that one reuses `useSendMessage`).
 * `conversation_prefs` comes with the step-12 SQL; before it runs, `setRoomPref` reports `false` and the caller
 * keeps the change on this device only.
 */
import { supabase } from "@/integrations/supabase/client";
import { normalizeImageForUpload } from "@/lib/normalizeImageUpload";
import { chatMediaPath } from "@/lib/privateMediaRef";
import { uploadPrivateMedia } from "@/server/mutations/privateMedia";
import { isBenignQueryError } from "@/lib/supabaseErrors";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

export type RoomPrefPatch = { muted?: boolean; accepted_at?: string | null; seen_at?: string | null };

/** Saves my mute / accept / seen for a room. `false` = the table is not there yet (SQL not run). */
export async function setRoomPref(me: string, roomId: string, patch: RoomPrefPatch): Promise<boolean> {
  const { error } = await supabase
    .from("conversation_prefs" as never)
    .upsert({ conversation_id: roomId, user_id: me, ...patch, updated_at: new Date().toISOString() } as never, {
      onConflict: "conversation_id,user_id",
    });
  if (!error) return true;
  if (isBenignQueryError(error)) return false;
  throw error;
}

/** Ignore / Report / Block take the room off my list (it comes back if the other person writes again). */
export async function hideRoom(me: string, roomId: string): Promise<void> {
  const { error } = await supabase
    .from("conversation_hides")
    .upsert({ user_id: me, conversation_id: roomId, hidden_at: new Date().toISOString() } as never);
  if (error) throw error;
}

/** Greeting someone again brings back a room I hid earlier (Ignore / Report / Block of a request). */
export async function unhideRoom(me: string, roomId: string): Promise<void> {
  const { error } = await supabase.from("conversation_hides").delete().eq("user_id", me).eq("conversation_id", roomId);
  if (error) throw error;
}

/** Pin a room to the top of my chat list, or take the pin off (only I see it). */
export async function setRoomPin(me: string, roomId: string, on: boolean): Promise<void> {
  const { error } = on
    ? await supabase
        .from("conversation_pins")
        .upsert({ user_id: me, conversation_id: roomId, pinned_at: new Date().toISOString() } as never)
    : await supabase.from("conversation_pins").delete().eq("user_id", me).eq("conversation_id", roomId);
  if (error) throw error;
}

/** Unsend one of my messages (old chat: within 24 hours; the server checks too). */
export const UNSEND_HOURS = 24;
export async function unsendMessage(messageId: string, createdAt: string): Promise<void> {
  if (Date.now() - new Date(createdAt).getTime() > UNSEND_HOURS * 3_600_000) throw new Error("ยกเลิกได้ภายใน 24 ชั่วโมงเท่านั้นนะ");
  const { error } = await rpc("unsend_message", { p_message_id: messageId });
  if (error) throw error;
}

export async function markRoomRead(roomId: string): Promise<void> {
  const { error } = await rpc("mark_conversation_read", { p_conversation_id: roomId });
  if (error) throw error;
}

export async function blockPerson(me: string, otherId: string): Promise<void> {
  const { error } = await supabase.from("user_blocks" as never).insert({ blocker_id: me, blocked_id: otherId } as never);
  if (error && String(error.code) !== "23505" && !String(error.message).includes("duplicate")) throw error;
}

/** Reasons a chat report can give (the `create_report` allow-list; same codes as the old ReportDialog). */
export const CHAT_REPORT_REASONS = ["spam", "harassment", "scam", "nsfw", "impersonation", "other"] as const;
export type ChatReportReason = (typeof CHAT_REPORT_REASONS)[number];

/** "Report" in a chat or on a chat request: the person, with the room in the details for the team. */
export async function reportPerson(otherId: string, roomId: string, reason: ChatReportReason = "other"): Promise<void> {
  const { error } = await rpc("create_report", {
    _target_type: "user",
    _target_id: otherId,
    _target_owner_id: otherId,
    _reason: CHAT_REPORT_REASONS.includes(reason) ? reason : "other",
    _details: `รายงานจากแชท (ห้อง ${roomId})`,
  });
  if (error && !String(error.message).startsWith("DUPLICATE:")) throw error;
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const HEIC_NAME = /\.(heic|heif)$/i;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

/**
 * Same size rules as the old chat: HEIC → JPEG, big photos down to 2560 px webp. Goes to the private bucket;
 * returns the ref to store in messages.attachment_url (`private-media/chat/<room>/<uuid>.<ext>`).
 */
export async function uploadChatImage(roomId: string, file: File): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type) && !HEIC_NAME.test(file.name)) throw new Error("ส่งได้เฉพาะรูป JPG, PNG, WebP หรือ HEIC");
  if (file.size > MAX_INPUT_BYTES) throw new Error("รูปใหญ่เกิน 25 MB");
  let ready = await normalizeImageForUpload(file);
  if (ready.size > 1.5 * 1024 * 1024) {
    const { default: imageCompression } = await import("browser-image-compression");
    ready = await imageCompression(ready, { maxSizeMB: 2, maxWidthOrHeight: 2560, useWebWorker: true, fileType: "image/webp", initialQuality: 0.88 });
  }
  const ext = ready.type === "image/png" ? "png" : ready.type === "image/webp" ? "webp" : "jpg";
  return uploadPrivateMedia(chatMediaPath(roomId, ext), ready, ready.type || "image/jpeg");
}

/** New group (you + up to 49 others): `create_group_conversation` adds the members and checks the limit. */
export async function createGroup(title: string, memberIds: string[]): Promise<string> {
  const { data, error } = await rpc("create_group_conversation", { p_title: title.trim(), p_member_ids: [...new Set(memberIds)], p_group_tag: null });
  if (error) throw new Error(String(error.message || "สร้างกลุ่มไม่สำเร็จ"));
  return data as string;
}

/**
 * Leave a group: `leave_group_conversation` removes my membership. Before that function exists on the server the
 * group is only hidden from my list (I stay a member), which is what the caller reports back.
 */
export async function leaveGroup(me: string, roomId: string): Promise<"left" | "hidden"> {
  const { error } = await rpc("leave_group_conversation", { p_conversation_id: roomId });
  if (!error) {
    await hideRoom(me, roomId).catch(() => undefined);
    return "left";
  }
  await hideRoom(me, roomId);
  return "hidden";
}
