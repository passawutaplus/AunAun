/**
 * A winner's First Step prizes (anthem.first_step_prize_claims, migration 20261221200000) and the address they
 * give for each. Rows are made by the edge function first-step-winners when the team sends the notices.
 */
import { supabase } from "@/integrations/supabase/client";
import type { AddressInput } from "./prizeAddress";

export { addressOk, type AddressInput } from "./prizeAddress";

export type PrizeClaim = {
  id: string;
  work_id: string;
  prize_label: string;
  recipient_name: string | null;
  phone: string | null;
  address: string | null;
  submitted_at: string | null;
  shipped_at: string | null;
  workTitle: string;
};

type ClaimRow = Omit<PrizeClaim, "workTitle">;

export async function getMyPrizeClaims(userId: string): Promise<PrizeClaim[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.from("first_step_prize_claims" as never) as any)
    .select("id, work_id, prize_label, recipient_name, phone, address, submitted_at, shipped_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  const rows = (data ?? []) as ClaimRow[];
  if (!rows.length) return [];
  const { data: works } = await supabase
    .from("projects")
    .select("id, title")
    .in("id", rows.map((r) => r.work_id));
  const titles = new Map(((works ?? []) as { id: string; title: string | null }[]).map((w) => [w.id, w.title?.trim() || ""]));
  return rows.map((r) => ({ ...r, workTitle: titles.get(r.work_id) ?? "" }));
}

export async function submitPrizeAddress(claimId: string, a: AddressInput): Promise<void> {
  const { error } = await supabase.rpc("first_step_submit_address" as never, {
    p_claim_id: claimId,
    p_recipient_name: a.name.trim(),
    p_phone: a.phone.trim(),
    p_address: a.address.trim(),
  } as never);
  if (error) throw error;
}
