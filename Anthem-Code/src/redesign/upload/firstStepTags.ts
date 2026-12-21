import { isFirstStepTag, FIRST_STEP_TAG } from "../firststep/firstStep";
import { parseTags, TAGS_MAX } from "./model";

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
