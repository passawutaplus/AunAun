/**
 * Creator gifts in baht (owner 2026-12-25; database: migration 20261225140000_money_gifts, payment: api/gift-checkout.js).
 * In test mode only admins get `allowed`; while the database part is missing everything stays hidden.
 */
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { publicDb, supabase } from "@/integrations/supabase/client";
import { isNativeApp } from "@/lib/appShell";
import { GIFTS_ON } from "./flag";

/** Names stay in English, as the design. Prices must match shared.money_gift_price (checked by a test). */
export const GIFTS = [
  { key: "pencil", name: "Pencil", satang: 2000 },
  { key: "coffee", name: "Coffee", satang: 5000 },
  { key: "marker", name: "Marker", satang: 10000 },
  { key: "palette", name: "Palette", satang: 30000 },
  { key: "tablet", name: "Tablet", satang: 50000 },
  { key: "studio", name: "Studio", satang: 100000 },
] as const;
export type GiftKey = (typeof GIFTS)[number]["key"];

export const giftName = (key: string) => GIFTS.find((g) => g.key === key)?.name ?? key;

/** The baht sign, written as a code so the "no Thai outside the dictionaries" check stays simple. */
export const BAHT = "\u0E3F";

/** Satang → "฿1,350", or "฿1,350.50" when there are satang. */
export function baht(satang: number): string {
  const digits = satang % 100 ? 2 : 0;
  return `${satang < 0 ? "-" : ""}${BAHT}${(Math.abs(satang) / 100).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** What someone typed as an amount ("1,350", "฿500.5") in satang; null when it is not an amount. */
export function parseBaht(text: string): number | null {
  const clean = text.replace(/[\u0E3F,\s]/g, "");
  return /^\d{1,7}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

/** Platform fee and what the artist gets; same rounding as the database. */
export function splitGift(satang: number, feeBps: number) {
  const fee = Math.round((satang * feeBps) / 10000);
  return { fee, net: satang - fee };
}

export type GiftAccess = { allowed: boolean; is_open: boolean; mode: "test" | "live"; fee_bps: number; min_withdraw_satang: number };
export type PayoutStatus = "requested" | "transferring" | "transferred" | "rejected" | "cancelled";
export type Wallet = {
  mode: "test" | "live";
  min_withdraw_satang: number;
  available_satang: number;
  pending_satang: number;
  withdrawn_satang: number;
  bank: { name: string; last4: string } | null;
  payouts: { id: string; amount_satang: number; status: PayoutStatus; bank_name: string; last4: string; transfer_ref: string | null; note: string; created_at: string }[];
  gifts: { id: string; gift_key: string; net_satang: number; message: string; status: "paid" | "refunded"; paid_at: string; sender: string }[];
};

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await publicDb.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

export function useGiftAccess() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["money-gift-access", user?.id],
    enabled: GIFTS_ON && !!user,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: () => rpc<GiftAccess>("money_gift_access"),
  });
}

/** Gifts are sold on the web only: Apple wants its own payment system when we keep a share. */
export function useCanSendGift(): GiftAccess | null {
  const access = useGiftAccess().data;
  return access?.allowed && !isNativeApp() ? access : null;
}

export function useWallet(userId: string | undefined) {
  return useQuery({ queryKey: ["money-wallet", userId], enabled: !!userId, retry: false, queryFn: () => rpc<Wallet>("money_wallet") });
}
export const requestWithdraw = (satang: number, requestId: string) =>
  rpc<string>("money_wallet_withdraw", { p_amount_satang: satang, p_request_id: requestId });
export const cancelWithdraw = (id: string) => rpc<null>("money_wallet_withdraw_cancel", { p_id: id });

export type Checkout = { giftId: string; status: string; amountSatang: number; test: boolean; qr: string | null; testUrl: string | null };

async function checkout<T>(body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/gift-checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? "gift_failed");
  return json;
}
export const startGift = (a: { recipientId: string; gift: GiftKey; message: string; requestId: string }) => checkout<Checkout>(a);
export const syncGift = (giftId: string) => checkout<{ status: string }>({ action: "sync", giftId });

export type AdminPayout = {
  id: string; user_id: string; display_name: string | null; username: string | null; amount_satang: number;
  bank_name: string; account_number: string; account_name: string; status: PayoutStatus; transfer_ref: string | null; note: string; created_at: string;
};
export type AdminGifts = {
  settings: { mode: "test" | "live"; is_open: boolean };
  owed_satang: number; cleared_satang: number; fees_satang: number; stripe_fees_satang: number;
  payouts: AdminPayout[];
  gifts: { id: string; gift_key: string; amount_satang: number; net_satang: number; status: string; created_at: string; stripe_payment_intent: string | null; sender: string | null; recipient: string | null }[];
};
export const getAdminGifts = () => rpc<AdminGifts>("money_gift_admin_overview");
export const actOnPayout = (id: string, action: "start" | "done" | "reject", ref?: string, note?: string) =>
  rpc<null>("money_gift_admin_payout", { p_id: id, p_action: action, p_ref: ref ?? null, p_note: note ?? "" });
