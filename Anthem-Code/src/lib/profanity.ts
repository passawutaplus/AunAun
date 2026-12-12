import {
  PROFANITY_CATEGORIES,
  PROFANITY_WORDS,
  PROFANITY_ALLOWLIST,
  THAI_SAFE_WORDS,
  LATIN_WHOLE_WORD_ONLY,
  type ProfanityCategory,
} from "@/data/profanityWords";
import {
  COMMUNITY_GUIDELINES_PATH,
  COMMUNITY_PROFANITY_WARNING,
} from "@/data/communityModerationPolicy";

const MASK = "***";

export { COMMUNITY_GUIDELINES_PATH, COMMUNITY_PROFANITY_WARNING };

export const PROFANITY_WARNING =
  "ไม่ควรใช้คำหยาบ — ระบบจะบันทึกและอาจจำกัดการโพสต์ชั่วคราว";

function collapseRepeats(text: string): string {
  return text.replace(/(.)\1{2,}/gu, "$1$1");
}

export function normalizeForMatch(text: string): string {
  let s = text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[@$]/g, "a")
    .replace(/0/g, "o")
    .replace(/1|!/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/[*_.\-]/g, "");

  s = s.replace(/(?<=[\u0E00-\u0E7F])\s+(?=[\u0E00-\u0E7F])/g, "");
  s = collapseRepeats(s);
  s = s.replace(/\bfck\b/g, "fuck");
  return s;
}

const wordToCategory = new Map<string, ProfanityCategory>();
for (const [cat, words] of Object.entries(PROFANITY_CATEGORIES) as [ProfanityCategory, string[]][]) {
  for (const w of words) {
    wordToCategory.set(w.toLowerCase(), cat);
  }
}

const patterns = PROFANITY_WORDS.map((word) => {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const spaced = escaped.split("").join("[\\s*._\\-]*");
  return { word, re: new RegExp(`(?:^|[^\\p{L}\\p{N}])${spaced}(?:[^\\p{L}\\p{N}]|$)`, "iu") };
});

const latinCache = new Map<string, RegExp>();
function latinWord(w: string): RegExp {
  let re = latinCache.get(w);
  if (!re) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
    latinCache.set(w, re);
  }
  return re;
}

export interface ProfanityMatch {
  term: string;
  category: ProfanityCategory | "unknown";
}

export interface ProfanityResult {
  hasProfanity: boolean;
  matches: string[];
  detailed: ProfanityMatch[];
}

function categorize(term: string): ProfanityCategory | "unknown" {
  return wordToCategory.get(term.toLowerCase()) ?? "unknown";
}

const THAI = /[\u0E00-\u0E7F]/;
const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SAFE_THAI_RE = new RegExp(
  `(${[...THAI_SAFE_WORDS].sort((a, b) => b.length - a.length).map(escapeRe).join("|")})`,
  "gu",
);
const WHOLE_WORD_ONLY = new Set(LATIN_WHOLE_WORD_ONLY);

/**
 * Blanks out everyday Thai words that contain a banned term (กูเกิล, หีบห่อ, สัสดี…).
 * Done on the text as typed, before the spaces between Thai words are removed,
 * so "ไอ้ห่า งาน" is not mistaken for "ห่าง".
 */
function withoutSafeThai(text: string): string {
  return text.normalize("NFKC").replace(SAFE_THAI_RE, " | ");
}

export function detectProfanity(text: string): ProfanityResult {
  const trimmed = text.trim();
  if (!trimmed) return { hasProfanity: false, matches: [], detailed: [] };

  const normalized = normalizeForMatch(trimmed);
  const thaiText = normalizeForMatch(withoutSafeThai(trimmed));
  const matchSet = new Set<string>();

  // Thai has no spaces between words, so Thai terms match inside the text (after the safe words are blanked).
  // Latin terms match only as whole words ("cock" is not in "cocktail"), also after the leetspeak clean-up.
  for (const word of PROFANITY_WORDS) {
    if (PROFANITY_ALLOWLIST.includes(word)) continue;
    const w = normalizeForMatch(word);
    if (w.length < 2) continue;
    if (THAI.test(w)) {
      // "ไอ้…" insults are never part of an everyday word, so they also count before the safe words are blanked.
      if (thaiText.includes(w) || (w.startsWith("ไอ้") && normalized.includes(w))) matchSet.add(word);
    } else if (WHOLE_WORD_ONLY.has(w) ? latinWord(w).test(normalized) : normalized.includes(w)) {
      matchSet.add(word);
    }
  }

  for (const { word, re } of patterns) {
    if (PROFANITY_ALLOWLIST.includes(word) || THAI.test(word)) continue;
    const m = trimmed.match(re);
    if (m) {
      const hit = m[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").trim();
      if (hit) matchSet.add(word);
    }
  }

  const matches = Array.from(matchSet);
  return {
    hasProfanity: matches.length > 0,
    matches,
    detailed: matches.map((term) => ({ term, category: categorize(term) })),
  };
}

export function detectProfanityInFields(
  fields: Record<string, string>,
): ProfanityResult & { byField: Record<string, ProfanityResult> } {
  const byField: Record<string, ProfanityResult> = {};
  const allMatches = new Set<string>();
  const detailedMap = new Map<string, ProfanityMatch>();

  for (const [key, value] of Object.entries(fields)) {
    const r = detectProfanity(value);
    byField[key] = r;
    for (const m of r.matches) allMatches.add(m);
    for (const d of r.detailed) detailedMap.set(d.term, d);
  }

  const matches = Array.from(allMatches);
  return {
    hasProfanity: matches.length > 0,
    matches,
    detailed: Array.from(detailedMap.values()),
    byField,
  };
}

/** Masks banned terms; everyday Thai words (กูเกิล…) and longer Latin words (cocktail) stay as written. */
export function maskProfanity(text: string): string {
  const sorted = [...PROFANITY_WORDS].sort((a, b) => b.length - a.length);
  const maskPart = (part: string) => {
    let result = part;
    for (const word of sorted) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = WHOLE_WORD_ONLY.has(word)
        ? new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "gi")
        : new RegExp(escaped, "giu");
      result = result.replace(re, MASK);
    }
    return result;
  };
  // Odd pieces of the split are the safe words themselves.
  return text
    .split(SAFE_THAI_RE)
    .map((part, i) => (i % 2 === 1 ? part : maskPart(part)))
    .join("");
}

const SPAM_PATTERNS = [
  /(?:https?:\/\/)?(?:t\.me|telegram\.me|line\.me)\/\S+/i,
  /(?:bit\.ly|tinyurl\.com|goo\.gl)\/\S+/i,
  /(?:รับงาน|หาเงิน).{0,20}(?:ง่าย|วันละ|รายได้)/iu,
  /(?:สนใจ|ทัก).{0,12}(?:dm|inbox|ไลน์)/iu,
];

export function detectCommunitySpam(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if ((t.match(/https?:\/\/\S+/gi) ?? []).length >= 4) return true;
  return SPAM_PATTERNS.some((re) => re.test(t));
}
