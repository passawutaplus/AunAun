import { supabase } from "@/integrations/supabase/client";
import type { MomentMedia } from "@/server/queries/eventMoments";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

export async function createEventMoment(eventId: string, line: string, media: MomentMedia[], wouldGoAgain: boolean | null): Promise<string> {
  const { data, error } = await rpc("create_event_moment", { _event_id: eventId, _line: line, _media: media, _would_go_again: wouldGoAgain });
  if (error) throw error;
  return String(data);
}

export async function toggleMomentAppreciation(momentId: string): Promise<{ appreciated: boolean; count: number }> {
  const { data, error } = await rpc("toggle_moment_appreciation", { _moment_id: momentId });
  if (error) throw error;
  const r = (Array.isArray(data) ? data[0] : data) as { appreciated?: boolean; appreciate_count?: number } | null;
  return { appreciated: !!r?.appreciated, count: r?.appreciate_count ?? 0 };
}

export async function reportEventMoment(momentId: string, reason?: string): Promise<void> {
  const { error } = await rpc("report_event_moment", { _moment_id: momentId, _reason: reason ?? null });
  if (error) throw error;
}

export async function deleteEventMoment(momentId: string): Promise<void> {
  const { error } = await rpc("delete_event_moment", { _moment_id: momentId });
  if (error) throw error;
}

/** Friendly Thai text for the errors the RPCs raise. */
export function momentErrorText(err: unknown): string {
  const m = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : "";
  if (m.includes("moment_limit")) return "โพสต์ได้สูงสุด 3 โมเมนต์ต่องาน";
  if (m.includes("event_not_started")) return "งานยังไม่เริ่ม";
  if (m.includes("not_authenticated")) return "ต้องเข้าสู่ระบบก่อน";
  if (m.includes("too_many_videos")) return "ใส่วิดีโอได้ 1 คลิป";
  if (m.includes("moment_not_found")) return "โมเมนต์นี้ถูกลบหรือซ่อนแล้ว";
  if (m.includes("not_allowed")) return "ไม่มีสิทธิ์ลบโมเมนต์นี้";
  return m && !/^[a-z_]+$/.test(m) ? m : "ทำไม่สำเร็จ ลองอีกครั้ง";
}
