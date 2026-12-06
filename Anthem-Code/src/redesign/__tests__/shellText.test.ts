import { describe, expect, it } from "vitest";
import { SHELL } from "../text/shell";

describe("redesign text dictionaries", () => {
  it("every SHELL entry has Thai, English and Chinese", () => {
    for (const [key, entry] of Object.entries(SHELL)) {
      for (const lang of ["th", "en", "zh"] as const) {
        expect(entry[lang]?.trim(), `${key}.${lang}`).toBeTruthy();
      }
    }
  });

  it("uses the same {placeholders} in every language", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    for (const [key, entry] of Object.entries(SHELL)) {
      expect(names(entry.en), key).toBe(names(entry.th));
      expect(names(entry.zh), key).toBe(names(entry.th));
    }
  });
});
