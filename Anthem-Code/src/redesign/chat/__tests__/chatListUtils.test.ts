import { describe, expect, it } from "vitest";
import { isOnline, noReplyDays, ONLINE_MS, pinnedFirst, snippetAround } from "../chatListUtils";

const NOW = Date.parse("2026-12-16T12:00:00Z");
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000 - 60_000).toISOString();
const room = (over: Partial<Parameters<typeof noReplyDays>[0]> = {}) => ({
  group: null,
  request: false,
  lastMine: false,
  last: "Hi",
  lastAt: daysAgo(3),
  ...over,
});

describe("isOnline", () => {
  it("is on within the window and off after it or without a time", () => {
    expect(isOnline(new Date(NOW - 60_000).toISOString(), NOW)).toBe(true);
    expect(isOnline(new Date(NOW - ONLINE_MS - 1).toISOString(), NOW)).toBe(false);
    expect(isOnline(null, NOW)).toBe(false);
    expect(isOnline("not a date", NOW)).toBe(false);
  });
});

describe("noReplyDays", () => {
  it("counts days when they wrote last 2 to 14 days ago", () => {
    expect(noReplyDays(room(), NOW)).toBe(3);
    expect(noReplyDays(room({ lastAt: daysAgo(2) }), NOW)).toBe(2);
    expect(noReplyDays(room({ lastAt: daysAgo(14) }), NOW)).toBe(14);
  });

  it("no tag when I wrote last, it is recent or old, a request, a group, or empty", () => {
    expect(noReplyDays(room({ lastMine: true }), NOW)).toBe(0);
    expect(noReplyDays(room({ lastAt: daysAgo(1) }), NOW)).toBe(0);
    expect(noReplyDays(room({ lastAt: daysAgo(15) }), NOW)).toBe(0);
    expect(noReplyDays(room({ request: true }), NOW)).toBe(0);
    expect(noReplyDays(room({ group: { title: "G", members: [] } }), NOW)).toBe(0);
    expect(noReplyDays(room({ last: "" }), NOW)).toBe(0);
    expect(noReplyDays(room({ lastAt: null }), NOW)).toBe(0);
  });
});

describe("pinnedFirst", () => {
  it("moves pinned rooms up and keeps the order inside each part", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(pinnedFirst(rows, { c: "x", a: "y" }).map((r) => r.id)).toEqual(["a", "c", "b", "d"]);
    expect(pinnedFirst(rows, {})).toBe(rows);
  });
});

describe("snippetAround", () => {
  it("splits out the match, any case, and cuts a long start", () => {
    expect(snippetAround("Send the LOGO file", "logo")).toEqual(["Send the ", "LOGO", " file"]);
    const [head, match] = snippetAround(`${"x".repeat(60)} โลโก้ ใหม่`, "โลโก้", 10);
    expect(head.startsWith("…")).toBe(true);
    expect(head.length).toBe(11);
    expect(match).toBe("โลโก้");
    expect(snippetAround("nothing", "zzz")).toEqual(["nothing", "", ""]);
  });
});
