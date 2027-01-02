import { describe, expect, it } from "vitest";
import { STATIC_PATHS, buildSitemapUrls, isEndedEvent } from "../sitemap-lib.mjs";
import { isTestHandle, isTestProfile } from "../../src/data/testAccounts.js";
import { resolveTextPage } from "../../api/seo-preview.js";

describe("SEO: test accounts, ended events, text pages", () => {
  it("spots test accounts and leaves real people alone", () => {
    for (const h of ["test", "tester_app", "zzz", "sg-test-1782452421691_2a0425", "qa-upload-debug-1_87c252"]) {
      expect(isTestHandle(h), h).toBe(true);
    }
    for (const h of ["testino", "contest.bkk", "tertqt1150_162de3", "goodnight", "qdanuphon", null]) {
      expect(isTestHandle(h), String(h)).toBe(false);
    }
    expect(isTestProfile({ username: "tester_app", bio: " " })).toBe(true);
    expect(isTestProfile({ username: "sample.studio", bio: "สตูดิโอภาพถ่าย" })).toBe(false);
  });

  it("drops an event the day after its last day, Thai time", () => {
    const e = { id: "a", starts_on: "2026-12-01", ends_on: "2027-01-02" };
    expect(isEndedEvent(e, new Date("2027-01-02T16:59:00Z"))).toBe(false);
    expect(isEndedEvent(e, new Date("2027-01-02T17:00:00Z"))).toBe(true);
    expect(isEndedEvent({ id: "b" })).toBe(false);
    const locs = buildSitemapUrls({
      useSeedCatalog: false,
      events: [{ id: "old", starts_on: "2020-01-01" }, { id: "open", starts_on: "2020-01-01", ends_on: "2999-01-01" }],
    }).map((u) => u.loc);
    expect(locs).toContain("/exhibition/open");
    expect(locs).not.toContain("/exhibition/old");
  });

  it("gives every text page in the sitemap its own title and description", () => {
    const home = { title: "home", description: "home" };
    const paths = ["/learn", "/help", ...STATIC_PATHS.map((p) => p.loc).filter((p) => p.startsWith("/legal/"))];
    const metas = paths.map((p) => resolveTextPage(p, "https://samecor.com", home));
    expect(metas.every(Boolean)).toBe(true);
    expect(new Set(metas.map((m) => m.title)).size).toBe(paths.length);
    expect(new Set(metas.map((m) => m.description)).size).toBe(paths.length);
    expect(resolveTextPage("/nope", "", home)).toBeNull();
  });
});
