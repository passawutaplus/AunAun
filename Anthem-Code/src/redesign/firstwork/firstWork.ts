import { trackProductEvent } from "@/lib/productEvents";
import { cachedCloudPrefs, pullCloudPrefs, pushCloudPrefs } from "@/lib/settingsCloudPrefs";
import { SC_LINKS } from "../routes";

/**
 * "First work" (owner 2026-12-22, A2): a member with no work out yet is asked for a first one after sign-up, again
 * each time the app is opened, and after saving the profile — until they post or tick "don't show again".
 * The prompts open the short form of Upload (`/portfolio/new?first=1`).
 */
export const FIRST_WORK_PARAM = "first";
export const FIRST_WORK_HREF = `${SC_LINKS.upload}?${FIRST_WORK_PARAM}=1`;

/** "Don't show again" was ticked: kept with the account (profiles.ui_prefs), so it holds on every device. */
export const isFirstWorkOff = (uid: string): boolean => cachedCloudPrefs(uid).firstWorkOff === true;

export async function turnOffFirstWork(uid: string): Promise<void> {
  // The newest account copy first: the save writes the whole list of settings back.
  await pullCloudPrefs(uid);
  await pushCloudPrefs(uid, { firstWorkOff: true });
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

/** The pictures picked on the prompt, handed to the Upload page (a File can't travel in the URL). */
let waiting: FirstWorkStart | null = null;

export const handFirstWork = (start: FirstWorkStart): void => {
  waiting = start;
};
export const peekFirstWork = (): FirstWorkStart | null => waiting;
export const takeFirstWork = (): FirstWorkStart | null => {
  const s = waiting;
  waiting = null;
  return s;
};

export type FirstWorkStep = "shown" | "pick" | "later" | "never" | "resume" | "more" | "published" | "share";
export type FirstWorkFrom = "signup" | "open" | "profile" | "form";

/** Counts each step, so the owner can see where people stop (only with analytics consent, as every event). */
export const trackFirstWork = (step: FirstWorkStep, from: FirstWorkFrom): void => {
  void trackProductEvent("onboarding_step", { step: `first_work_${step}`, from }, { debounceMs: 0 });
};
