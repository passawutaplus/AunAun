/** Has this member posted anything yet, and is a draft waiting? (redesign/firstwork) */
import { supabase } from "@/integrations/supabase/client";

export type FirstWorkState = { posted: boolean; draftId: string | null };

export async function getFirstWorkState(userId: string): Promise<FirstWorkState> {
  const { data, error } = await supabase.from("projects").select("id, status").eq("owner_id", userId).order("updated_at", { ascending: false }).limit(50);
  if (error) throw error;
  const rows = (data ?? []) as { id: string; status: string | null }[];
  return { posted: rows.some((r) => r.status !== "Draft"), draftId: rows.find((r) => r.status === "Draft")?.id ?? null };
}

/** Had a work out (not a draft) that was made before `since`? */
export async function hasPostedBefore(userId: string, since: string): Promise<boolean> {
  const { data, error } = await supabase.from("projects").select("id").eq("owner_id", userId).neq("status", "Draft").lt("created_at", since).limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}
