import { parseTags, TAGS_MAX } from "./model";

/**
 * SAMECOR Creative First Step · Open Call 2027 (owner 2026-12-21).
 * A work is an entry when it carries the #Firststep tag, whether the switch on the upload page added it or the
 * person typed it. One person can enter as many works as they like; votes are counted per work.
 *
 * Hidden until the owner turns it on: VITE_FIRST_STEP_ENABLED=true (Vercel env, then redeploy).
 * Until then the upload page looks exactly as before, and a typed #Firststep is just a tag.
 */
export const FIRST_STEP_TAG = "Firststep";

/** Entries close at the end of 25 Feb 2027, Bangkok time. After that the switch can't be changed. */
export const FIRST_STEP_CLOSES_AT = Date.parse("2027-02-26T00:00:00+07:00");

export type FirstStepPhase = "hidden" | "open" | "closed";

export function isFirstStepEnabled(): boolean {
  return import.meta.env.VITE_FIRST_STEP_ENABLED === "true";
}

export function firstStepPhase(now: number = Date.now(), enabled: boolean = isFirstStepEnabled()): FirstStepPhase {
  if (!enabled) return "hidden";
  return now < FIRST_STEP_CLOSES_AT ? "open" : "closed";
}

/** Whole days left until entries close (the last day counts as 1). */
export function firstStepDaysLeft(now: number = Date.now()): number {
  return Math.max(0, Math.ceil((FIRST_STEP_CLOSES_AT - now) / 86_400_000));
}

const KEY = FIRST_STEP_TAG.toLocaleLowerCase("th");
export const isFirstStepTag = (tag: string) => tag.replace(/^#+/, "").trim().toLocaleLowerCase("th") === KEY;

/** The draft keeps tags as "a, b" text. True when #Firststep is one of them, in any case. */
export function hasFirstStepTag(raw: string): boolean {
  return parseTags(raw).some(isFirstStepTag);
}

/** False when the work already has the most tags it can take, so #Firststep would not fit. */
export function firstStepTagFits(raw: string): boolean {
  return hasFirstStepTag(raw) || parseTags(raw).length < TAGS_MAX;
}

/** Adds #Firststep at the end, or takes it out (any case), keeping the other tags as they are. */
export function withFirstStepTag(raw: string, on: boolean): string {
  const rest = parseTags(raw).filter((t) => !isFirstStepTag(t));
  return (on ? [...rest, FIRST_STEP_TAG] : rest).join(", ");
}
