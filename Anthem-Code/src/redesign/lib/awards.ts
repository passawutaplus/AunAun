/**
 * Awards on a work (owner 2026-12-11): "+ Award" in the upload form, listed on the work page and gathered on the
 * profile. Stored in anthem.projects.awards (migration 20261212100000) as a list of { award, name, year,
 * category, result }. The marks are plain monograms in the app's flat black-and-white style: the award
 * organisers' own logos are trademarks that come with a winner's badge licence, so they are not drawn here.
 */

export { awt } from "../text/awards";

export type AwardItem = {
  /** A key of AWARDS, or "other" with `name`. */
  award: string;
  name?: string;
  year: number | null;
  /** Field / category, e.g. "Brand Design". */
  category: string;
  /** Winner, Gold, Best of the Best … */
  result: string;
};

export const AWARDS_MAX = 10;
const TEXT_MAX = 80;

/** [key, name, monogram] — the best-known design, advertising and digital awards, international and Thai. */
export const AWARDS: ReadonlyArray<readonly [string, string, string]> = [
  ["reddot", "Red Dot Award", "rd"],
  ["if", "iF Design Award", "iF"],
  ["demark", "DEmark Award", "DE"],
  ["goldenpin", "Golden Pin Design Award", "GP"],
  ["gmark", "Good Design Award (Japan)", "G"],
  ["adesign", "A' Design Award", "A'"],
  ["dandad", "D&AD Awards", "D&"],
  ["cannes", "Cannes Lions", "CL"],
  ["oneshow", "The One Show", "1S"],
  ["adc", "ADC Awards", "ADC"],
  ["tdc", "Type Directors Club", "TDC"],
  ["clio", "Clio Awards", "C"],
  ["spikes", "Spikes Asia", "SA"],
  ["adfest", "ADFEST", "AF"],
  ["adman", "Adman Awards", "AM"],
  ["bad", "B.A.D Awards", "BAD"],
  ["webby", "The Webby Awards", "W"],
  ["awwwards", "Awwwards", "Aw"],
  ["cssda", "CSS Design Awards", "CSS"],
  ["core77", "Core77 Design Awards", "77"],
  ["gooddesignau", "Good Design Award (Australia)", "GD"],
  ["eda", "European Design Awards", "ED"],
  ["commarts", "Communication Arts", "CA"],
];

export const AWARD_RESULTS = ["Winner", "Best of the Best", "Grand Prix", "Gold", "Silver", "Bronze", "Merit", "Honorable Mention", "Finalist", "Shortlist"];

const byKey = new Map(AWARDS.map((a) => [a[0], a]));


/** The award's display name. */
export function awardName(a: AwardItem): string {
  if (a.award === "other") return (a.name ?? "").trim();
  return byKey.get(a.award)?.[1] ?? (a.name ?? "").trim();
}

export function awardMark(a: AwardItem): string {
  if (a.award !== "other" && byKey.has(a.award)) return byKey.get(a.award)![2];
  const words = awardName(a).split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

/** "Gold · Brand Design · 2026" */
export function awardLine(a: AwardItem): string {
  return [a.result, a.category, a.year ? String(a.year) : ""].map((s) => s.trim()).filter(Boolean).join(" · ");
}

const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, TEXT_MAX) : "");

/** Stored JSON → clean list (drops broken items). */
export function parseAwards(raw: unknown): AwardItem[] {
  if (!Array.isArray(raw)) return [];
  const out: AwardItem[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const award = str(o.award) || "other";
    const item: AwardItem = {
      award: byKey.has(award) ? award : "other",
      name: str(o.name) || (byKey.has(award) ? undefined : award !== "other" ? award : undefined),
      year: typeof o.year === "number" && o.year >= 1900 && o.year <= 2100 ? Math.round(o.year) : null,
      category: str(o.category),
      result: str(o.result),
    };
    if (!awardName(item)) continue;
    out.push(item);
    if (out.length >= AWARDS_MAX) break;
  }
  return out;
}

/** For saving: complete items only, trimmed. */
export function cleanAwards(list: readonly AwardItem[]): AwardItem[] {
  return parseAwards(list.map((a) => ({ ...a, name: a.award === "other" ? a.name : undefined })));
}
