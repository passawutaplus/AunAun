/** Waitlist of the Future tab (redesign/future/FuturePage.tsx): one row per signed-in person per coming feature. */
import { supabase } from "@/integrations/supabase/client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = () => supabase.from("future_waitlist" as never) as any;

/** "jobs" is parked (owner 2026-12-16) but its rows stay. */
export type FutureFeature = "desk" | "shops" | "jobs";
export type FutureRole = "free" | "studio" | "sell" | "buy" | "seek" | "hire";
export type WaitlistRow = { feature: FutureFeature; roles: FutureRole[]; email_ok: boolean };

/** The signed-in person's own rows (RLS shows no one else's). */
export async function getMyWaitlist(userId: string): Promise<WaitlistRow[]> {
  const { data, error } = await table().select("feature, roles, email_ok").eq("user_id", userId);
  if (error) throw error;
  return (data ?? []) as WaitlistRow[];
}

/** Join, or change the roles of, one feature's waitlist. */
export async function joinWaitlist(userId: string, feature: FutureFeature, roles: FutureRole[], emailOk: boolean): Promise<void> {
  const { error } = await table().upsert(
    { user_id: userId, feature, roles, email_ok: emailOk, updated_at: new Date().toISOString() },
    { onConflict: "user_id,feature" },
  );
  if (error) throw error;
}

export async function leaveWaitlist(userId: string, feature: FutureFeature): Promise<void> {
  const { error } = await table().delete().eq("user_id", userId).eq("feature", feature);
  if (error) throw error;
}
