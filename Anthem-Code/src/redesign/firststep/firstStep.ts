/**
 * SAMECOR Creative First Step · Open Call 2027 (owner 2026-12-21).
 * A work is an entry when it carries the #Firststep tag, whether the switch on the upload page added it or the
 * person typed it. One person can enter as many works as they like; votes are counted per work.
 *
 * Hidden until the owner turns it on: VITE_FIRST_STEP_ENABLED=true (Vercel env, then redeploy).
 * Until then the upload page looks exactly as before, and a typed #Firststep is just a tag.
 */
export const FIRST_STEP_TAG = "Firststep";

/** Entries close at the end of 25 Feb 2027, Bangkok time. After that the switch is gone and nothing can join. */
export const FIRST_STEP_CLOSES_AT = Date.parse("2027-02-26T00:00:00+07:00");
/** From 1 Mar 2027 (after results day, 28 Feb) the upload page is back to how it was (owner 2026-12-21). */
export const FIRST_STEP_ENDS_AT = Date.parse("2027-03-01T00:00:00+07:00");

/** Badges on entered works and the Showcase tab stay until the end of 2027 (owner 2026-12-21), then all of it goes. */
export const FIRST_STEP_GONE_AT = Date.parse("2028-01-01T00:00:00+07:00");

/** The `?cat=` value of the First Step tab on Showcase. */
export const FIRST_STEP_CAT = "firststep";

/**
 * hidden: flag off. open: entries open (switch on the upload page). closed: 26–28 Feb, the upload page shows
 * the block without the switch. ended: from 1 Mar the upload page is as before; badges on entered works and the
 * Showcase tab stay until the end of 2027. From 2028 it is "hidden" again.
 */
export type FirstStepPhase = "hidden" | "open" | "closed" | "ended";

export function isFirstStepEnabled(): boolean {
  return import.meta.env.VITE_FIRST_STEP_ENABLED === "true";
}

export function firstStepPhase(now: number = Date.now(), enabled: boolean = isFirstStepEnabled()): FirstStepPhase {
  if (!enabled || now >= FIRST_STEP_GONE_AT) return "hidden";
  if (now < FIRST_STEP_CLOSES_AT) return "open";
  return now < FIRST_STEP_ENDS_AT ? "closed" : "ended";
}

/** Whole days left until entries close (the last day counts as 1). */
export function firstStepDaysLeft(now: number = Date.now()): number {
  return Math.max(0, Math.ceil((FIRST_STEP_CLOSES_AT - now) / 86_400_000));
}

const KEY = FIRST_STEP_TAG.toLocaleLowerCase("th");
/**
 * Spellings looked for in the database (tags is text[], matched exactly). The upload page saves the tag as
 * "Firststep" whatever the case it was typed in (upload/model.ts toWorkFields), so these cover older saves.
 */
export const FIRST_STEP_TAG_SPELLINGS = ["Firststep", "firststep", "FirstStep", "FIRSTSTEP", "firstStep"] as const;
export const isFirstStepTag = (tag: string) => tag.replace(/^#+/, "").trim().toLocaleLowerCase("th") === KEY;

/** A saved work's tags (text[]) carry #Firststep. */
export function rowHasFirstStep(tags: readonly string[] | null | undefined): boolean {
  return !!tags?.some((t) => typeof t === "string" && isFirstStepTag(t));
}

/** The three prizes (proposal deck). */
export type FirstStepPrize = "samecor-pick" | "popular-vote" | "sponsor-pick";
export const FIRST_STEP_PRIZE_LABEL: Record<FirstStepPrize, string> = {
  "samecor-pick": "SAMECOR Pick",
  "popular-vote": "Popular Vote",
  "sponsor-pick": "Sponsor Pick",
};

/**
 * Winning works, work id → prize. Filled in by a PR after results day (28 Feb 2027); empty until then.
 * Kept in code so only the team can set it. From 1 Mar only these works keep their badges, until the end of 2027
 * (owner 2026-12-21: works that didn't win lose the First Step badge).
 */
export const FIRST_STEP_WINNERS: Readonly<Record<string, FirstStepPrize>> = {};

export const firstStepWinnerIds = (): string[] => Object.keys(FIRST_STEP_WINNERS);

/**
 * Works the team disqualified (rule 9, owner 2026-12-21: copyright, sexual content, divisive politics and the
 * like, at the team's discretion, even a Popular Vote leader). Work ids; empty until the team decides.
 * They lose the First Step badge and label and drop out of the First Step tab. Leave them out of the like count.
 */
export const FIRST_STEP_DISQUALIFIED: readonly string[] = [];

export type FirstStepBadge = { entered: boolean; prize: FirstStepPrize | null };
const NO_BADGE: FirstStepBadge = { entered: false, prize: null };

/**
 * What a work shows: the First Step badge while it is entered (until 28 Feb), only for winners from 1 Mar, and
 * the prize's own badge beside it once it is in FIRST_STEP_WINNERS.
 */
export function firstStepBadge(
  phase: FirstStepPhase,
  work: { id: string; tags?: readonly string[] | null },
  winners: Readonly<Record<string, FirstStepPrize>> = FIRST_STEP_WINNERS,
  disqualified: readonly string[] = FIRST_STEP_DISQUALIFIED,
): FirstStepBadge {
  if (phase === "hidden" || disqualified.includes(work.id)) return NO_BADGE;
  const prize = winners[work.id] ?? null;
  if (phase === "ended") return prize ? { entered: true, prize } : NO_BADGE;
  return rowHasFirstStep(work.tags) ? { entered: true, prize } : NO_BADGE;
}
