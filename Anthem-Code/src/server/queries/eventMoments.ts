/** Event Moments (design F): the wall of an event. Reads go through RPCs (see Solo-Code migration 20261206100000). */
import { supabase } from "@/integrations/supabase/client";

export type MomentMedia = {
  kind: "image" | "video";
  url: string;
  /** Video only: still frame (also fine to leave empty). */
  poster?: string | null;
  w?: number | null;
  h?: number | null;
};

export type EventMoment = {
  id: string;
  user_id: string;
  line: string;
  media: MomentMedia[];
  attended: boolean;
  appreciate_count: number;
  appreciated: boolean;
  created_at: string;
  /** Set when the moment was posted at a venue of this (multi-venue) event: which venue. */
  venue_id?: string | null;
  venue_title?: string | null;
};

export type MomentSort = "latest" | "appreciated" | "videos";

export type MomentStats = { moments: number; visitors: number; againYes: number; againTotal: number };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

export const MOMENT_PAGE = 24;

export async function listEventMoments(eventId: string, sort: MomentSort, offset = 0, limit = MOMENT_PAGE): Promise<EventMoment[]> {
  const { data, error } = await rpc("list_event_moments", { _event_id: eventId, _sort: sort, _limit: limit, _offset: offset });
  if (error) throw error;
  return ((data ?? []) as EventMoment[]).map((m) => ({ ...m, media: Array.isArray(m.media) ? m.media : [] }));
}

export async function getMomentStats(eventId: string): Promise<MomentStats> {
  const { data, error } = await rpc("event_moment_stats", { _event_id: eventId });
  if (error) throw error;
  const r = (Array.isArray(data) ? data[0] : data) as { moments?: number; visitors?: number; again_yes?: number; again_total?: number } | null;
  return { moments: r?.moments ?? 0, visitors: r?.visitors ?? 0, againYes: r?.again_yes ?? 0, againTotal: r?.again_total ?? 0 };
}
