import { useCallback, useEffect, useState } from "react";
import { cachedCloudPrefs, pullCloudPrefs, pushCloudPrefs } from "@/lib/settingsCloudPrefs";
import { hasPostedBefore } from "@/server/queries/firstWork";

/** The popup went live on this day: members who had a work out before it are not first-time posters (owner 2027-01-02). */
export const WORK_SAFETY_SINCE = "2027-01-02T00:00:00+07:00";

/** Closed in this tab: holds even before the account copy is written. */
const closedHere = new Set<string>();

/** Seen once: kept with the account (profiles.ui_prefs), so another phone or computer doesn't show it again. */
export const sawWorkSafety = (uid: string): boolean => closedHere.has(uid) || cachedCloudPrefs(uid).workSafetySeen === true;

export async function markWorkSafetySeen(uid: string): Promise<void> {
  if (sawWorkSafety(uid)) return;
  closedHere.add(uid);
  // The newest account copy first: the save writes the whole list of settings back.
  await pullCloudPrefs(uid);
  await pushCloudPrefs(uid, { workSafetySeen: true });
}

/** A first-time poster who has not seen it. A read that fails keeps it quiet. */
export async function isFirstLook(uid: string): Promise<boolean> {
  if (sawWorkSafety(uid)) return false;
  const [, posted] = await Promise.all([pullCloudPrefs(uid), hasPostedBefore(uid, WORK_SAFETY_SINCE)]);
  return !posted && !sawWorkSafety(uid);
}

/** Long enough to see the page before the popup comes up. */
const SEE_PAGE_MS = 700;

/**
 * Opens the popup by itself, once per account, on New Work. `on`: a new work of mine. `free`: nothing else is over
 * the page and nothing has been put in yet; otherwise it waits, or comes the next time.
 */
export function useFirstLook(uid: string, on: boolean, free: boolean) {
  const [due, setDue] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!on || sawWorkSafety(uid)) return;
    let here = true;
    isFirstLook(uid)
      .then((yes) => here && setDue(yes))
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [uid, on]);

  useEffect(() => {
    if (!on || !due || !free || open) return;
    const t = window.setInterval(() => {
      // The shell may have a popup of its own up (finishing sign-up): one at a time.
      if (document.querySelector('[aria-modal="true"]')) return;
      setDue(false);
      setOpen(true);
    }, SEE_PAGE_MS);
    return () => window.clearInterval(t);
  }, [on, due, free, open]);

  const close = useCallback(() => {
    setOpen(false);
    setDue(false);
    void markWorkSafetySeen(uid);
  }, [uid]);

  return { open, close };
}
