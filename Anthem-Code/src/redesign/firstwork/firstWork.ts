import { create } from "zustand";
import { trackProductEvent } from "@/lib/productEvents";
import { cachedCloudPrefs, pullCloudPrefs, pushCloudPrefs } from "@/lib/settingsCloudPrefs";

/**
 * "First work" (owner 2026-12-22, A2): a member with no work out yet is asked for a first one after sign-up, again
 * each time the app is opened, and after saving the profile — until they post or tick "don't show again".
 * Asking, posting (picture, title, category) and "it is up" are one popup: the page behind it never changes.
 */
/** "Don't show again" was ticked: kept with the account (profiles.ui_prefs), so it holds on every device. */
export const isFirstWorkOff = (uid: string): boolean => cachedCloudPrefs(uid).firstWorkOff === true;

/** "Later" was pressed before: from the second time on, the question offers "don't show again" (owner 2026-12-22). */
export const saidLaterBefore = (uid: string): boolean => cachedCloudPrefs(uid).firstWorkLater === true;

/** Remembers the answer to the question: "later", or "later" with "don't show again" ticked. */
export async function putOffFirstWork(uid: string, never: boolean): Promise<void> {
  if (!never && saidLaterBefore(uid)) return;
  // The newest account copy first: the save writes the whole list of settings back.
  await pullCloudPrefs(uid);
  await pushCloudPrefs(uid, never ? { firstWorkLater: true, firstWorkOff: true } : { firstWorkLater: true });
}

const askedKey = (uid: string) => `sc-first-work-asked:${uid}`;

/**
 * Asked already? Store app: once each time the app is opened (its session storage ends with the app). Website: once a
 * day, because every new tab is a new session there.
 */
export function wasAsked(uid: string, native: boolean, now = new Date()): boolean {
  try {
    if (sessionStorage.getItem(askedKey(uid))) return true;
    return !native && localStorage.getItem(askedKey(uid)) === now.toDateString();
  } catch {
    return true; // storage blocked: it could not be remembered, so it would come back on every page
  }
}

export function markAsked(uid: string, now = new Date()): void {
  try {
    sessionStorage.setItem(askedKey(uid), "1");
    localStorage.setItem(askedKey(uid), now.toDateString());
  } catch {
    /* storage blocked */
  }
}

export type FirstWorkStart = { files: File[]; category: string | null };

/** Opens the popup straight on the short form, from anywhere (the card in My Studio); the shell shows it. */
export const useFirstWorkStart = create<{ start: FirstWorkStart | null; open: (start: FirstWorkStart) => void; close: () => void }>((set) => ({
  start: null,
  open: (start) => set({ start }),
  close: () => set({ start: null }),
}));

export type FirstWorkStep = "shown" | "pick" | "later" | "never" | "resume" | "more" | "published" | "explore" | "again" | "view";
export type FirstWorkFrom = "signup" | "open" | "profile" | "form";

/** Counts each step, so the owner can see where people stop (only with analytics consent, as every event). */
export const trackFirstWork = (step: FirstWorkStep, from: FirstWorkFrom): void => {
  void trackProductEvent("onboarding_step", { step: `first_work_${step}`, from }, { debounceMs: 0 });
};
