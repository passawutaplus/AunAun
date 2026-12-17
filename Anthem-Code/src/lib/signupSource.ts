import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Where a new account came from (owner, 2026-12-17: count sign-ups from partner posts such as
 * samecor.com/go/kk). A visit that lands with utm_source keeps only the campaign tags (never anything
 * about the person) on this device for 7 days. If an account is made after that landing, the tags go
 * once into that account's own auth user_metadata.signup_source. No table or column changes.
 */

const KEY = "samecor_signup_source";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const TAG = /^[a-z0-9._-]{1,64}$/i;

export type SignupSource = { source: string; medium?: string; campaign?: string; landed_at: string };

/** The campaign tags in this URL's query, or null when it has no usable utm_source. */
export function sourceFromSearch(search: string, now = new Date()): SignupSource | null {
  const q = new URLSearchParams(search);
  const source = q.get("utm_source")?.trim() ?? "";
  if (!TAG.test(source)) return null;
  const out: SignupSource = { source: source.toLowerCase(), landed_at: now.toISOString() };
  const medium = q.get("utm_medium")?.trim();
  const campaign = q.get("utm_campaign")?.trim();
  if (medium && TAG.test(medium)) out.medium = medium.toLowerCase();
  if (campaign && TAG.test(campaign)) out.campaign = campaign.toLowerCase();
  return out;
}

function readStored(now: number): SignupSource | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as SignupSource;
    const landed = Date.parse(v?.landed_at);
    if (!v || typeof v.source !== "string" || !Number.isFinite(landed) || now - landed > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

/** Whether this signed-in user is a new account made after the tagged visit, not yet tagged. */
export function shouldTag(user: Pick<User, "created_at" | "user_metadata">, stored: SignupSource | null): boolean {
  if (!stored) return false;
  if (user.user_metadata && "signup_source" in user.user_metadata) return false;
  const created = Date.parse(user.created_at);
  const landed = Date.parse(stored.landed_at);
  // A minute of slack for clock differences between the phone and the server.
  return Number.isFinite(created) && Number.isFinite(landed) && created >= landed - 60_000;
}

export function installSignupSource(): void {
  if (typeof window === "undefined") return;
  const landed = sourceFromSearch(window.location.search);
  if (landed) {
    try {
      // Latest tagged visit wins: the post that brought them back is the one that got the sign-up.
      localStorage.setItem(KEY, JSON.stringify(landed));
    } catch {
      /* private mode: nothing to keep */
    }
  }

  let done = false;
  supabase.auth.onAuthStateChange((event, session) => {
    const user = session?.user;
    if (done || !user || (event !== "INITIAL_SESSION" && event !== "SIGNED_IN")) return;
    const stored = readStored(Date.now());
    if (!stored) return;
    if (!shouldTag(user, stored)) {
      // An account that already existed: this visit is not a sign-up, so drop the tags.
      if (Date.parse(user.created_at) < Date.parse(stored.landed_at) - 60_000) {
        try {
          localStorage.removeItem(KEY);
        } catch {
          /* ignore */
        }
      }
      return;
    }
    done = true;
    // Supabase must not be called from inside its own auth callback; run it on the next tick.
    window.setTimeout(() => {
      void supabase.auth
        .updateUser({ data: { signup_source: stored } })
        .then(({ error }) => {
          if (!error) localStorage.removeItem(KEY);
          else done = false;
        })
        .catch(() => {
          done = false;
        });
    }, 0);
  });
}
