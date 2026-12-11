import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Language switch guard (TH/EN/中文): what a reader sees comes from the dictionaries in text/*.ts, never a Thai literal in a component.
 * Fails on Thai text in code outside the dictionaries; comments don't count.
 * A line that must keep Thai (search keywords, SEO meta) says why with `// i18n-ok: <reason>` on that line.
 * Not checked: chat (later phase), the Thai search keyword tables, tests.
 */
const ROOT = resolve(__dirname, "..");
const SKIP = [
  /(^|\/)__tests__\//,
  /^text\/[^/]+\.ts$/, // the dictionaries themselves
  /^chat\//,
  /^pages\/Chat\.tsx$/,
  /^shell\/ChatDock\.tsx$/,
  /^main\/thaiProvinces\.ts$/, // matches Thai input
  /^main\/eventIntent\.ts$/, // matches Thai input
  /^lib\/categoryWords\.ts$/, // matches Thai input
];
const THAI = /[฀-๿]/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    return d.isDirectory() ? files(p) : /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

/** Thai lines of one file, comments removed (block, JSX and line comments; `://` in URLs is kept). */
function thaiLines(text: string): string[] {
  const src = text.replace(/\r\n?/g, "\n"); // files are CRLF on Windows checkouts; `.` stops at \r
  const raw = src.split("\n");
  const noBlocks = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  return noBlocks.split("\n").flatMap((line, i) => {
    if (/\/\/\s*i18n-ok:/.test(raw[i] ?? "")) return [];
    const code = line.replace(/(^|[^:])\/\/.*$/, "$1");
    return THAI.test(code) ? [`${i + 1}: ${code.trim().slice(0, 100)}`] : [];
  });
}

describe("redesign: no Thai typed outside the dictionaries", () => {
  it("strips comments but keeps strings", () => {
    expect(thaiLines('const a = 1; // ไทย\n/* ไทย\n ไทย */\nconst b = "https://x.th/ไทย";')).toEqual(['4: const b = "https://x.th/ไทย";']);
    expect(thaiLines('const s = "ไทย"; // i18n-ok: keyword')).toEqual([]);
    expect(thaiLines("const a = 1; // ไทย\r\nconst b = 2;\r\n")).toEqual([]);
  });

  const all = files(ROOT)
    .map((p) => relative(ROOT, p).replace(/\\/g, "/"))
    .filter((p) => !SKIP.some((re) => re.test(p)));

  it.each(all)("%s", (path) => {
    expect(thaiLines(readFileSync(join(ROOT, path), "utf8"))).toEqual([]);
  });
});
