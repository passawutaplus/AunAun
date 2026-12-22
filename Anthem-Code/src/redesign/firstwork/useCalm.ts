import { useEffect, useState } from "react";
import { COOKIE_CONSENT_CHANGED_EVENT, hasConsentBannerPending } from "@/lib/cookieConsent";

/** The cookie question is still waiting for an answer (shell/CookieBanner). */
export function useCookiePending(): boolean {
  const [pending, setPending] = useState(hasConsentBannerPending);
  useEffect(() => {
    const sync = () => setPending(hasConsentBannerPending());
    window.addEventListener(COOKIE_CONSENT_CHANGED_EVENT, sync);
    return () => window.removeEventListener(COOKIE_CONSENT_CHANGED_EVENT, sync);
  }, []);
  return pending;
}

/** Long enough to see the home page between one popup and the next (owner 2026-12-22: one at a time, never a pile). */
export const CALM_MS = 1200;

/** True once `quiet` has held for a moment: nothing else is over the page and it has been seen. */
export function useCalm(quiet: boolean, ms = CALM_MS): boolean {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    if (!quiet) return;
    const t = window.setTimeout(() => setCalm(true), ms);
    return () => {
      window.clearTimeout(t);
      setCalm(false);
    };
  }, [quiet, ms]);
  return quiet && calm;
}
