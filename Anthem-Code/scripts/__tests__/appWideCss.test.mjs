import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAppWideCss, OUT } from "../app-wide-css.mjs";

describe("app-wide.css (store app chrome on wide screens)", () => {
  it("is up to date with the phone blocks it copies — run `node scripts/app-wide-css.mjs`", () => {
    expect(readFileSync(OUT, "utf8")).toBe(buildAppWideCss());
  });

  it("only touches the app, never the website", () => {
    const css = buildAppWideCss().replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = css.match(/[^{}]+(?=\{)/g).map((s) => s.trim()).filter((s) => !s.startsWith("@media"));
    for (const list of selectors) {
      for (const s of list.split(",")) expect(s.trim().startsWith("html[data-native-app]"), s).toBe(true);
    }
  });
});
