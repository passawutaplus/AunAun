import { describe, expect, it } from "vitest";
import { SHELL } from "../text/shell";
import { SET } from "../text/settings";
import { AUTH } from "../text/auth";
import { UI } from "../text/ui";
import { WORK } from "../text/work";
import { PROF } from "../text/profile";
import { STUDIO } from "../text/studio";
import { UP } from "../text/upload";
import { PAGES } from "../text/pages";

const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe.each([
  ["SHELL", SHELL],
  ["SET", SET],
  ["AUTH", AUTH],
  ["UI", UI],
  ["WORK", WORK],
  ["PROF", PROF],
  ["STUDIO", STUDIO],
  ["UP", UP],
  ["PAGES", PAGES],
] as const)("redesign text: %s", (_name, dict) => {
  it("has Thai, English and Chinese for every entry", () => {
    for (const [key, entry] of Object.entries(dict)) {
      for (const lang of ["th", "en", "zh"] as const) {
        expect((entry as Record<string, string>)[lang]?.trim(), `${key}.${lang}`).toBeTruthy();
      }
    }
  });

  it("has no Thai left in the English and Chinese text", () => {
    for (const [key, entry] of Object.entries(dict)) {
      const e = entry as { en: string; zh: string; one?: string };
      for (const text of [e.en, e.zh, e.one ?? ""]) expect(/[\u0E00-\u0E7F]/.test(text), `${key}: ${text}`).toBe(false);
    }
  });

  it("uses the same {placeholders} in every language", () => {
    for (const [key, entry] of Object.entries(dict)) {
      const e = entry as { th: string; en: string; zh: string };
      expect(names(e.en), key).toBe(names(e.th));
      expect(names(e.zh), key).toBe(names(e.th));
    }
  });
});
