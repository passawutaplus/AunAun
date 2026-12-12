import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ selects: [] as string[], missing: ["awards"] as string[], badId: false }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: (cols: string) => ({
        eq: () => ({
          maybeSingle: async () => {
            h.selects.push(cols);
            if (h.badId) return { data: null, error: { code: "22P02", message: 'invalid input syntax for type uuid: "abc"' } };
            const gone = h.missing.find((c) => cols.split(", ").includes(c));
            if (gone) return { data: null, error: { code: "42703", message: `column projects.${gone} does not exist` } };
            return { data: { id: "w1", owner_id: "u1" }, error: null };
          },
        }),
      }),
    }),
  },
}));

import { getWork } from "../work";
import { isColumnMissing, noteMissingColumns, resetMissingColumnsForTests } from "../../missingColumns";

describe("getWork column fallback", () => {
  beforeEach(() => {
    h.selects = [];
    h.missing = ["awards"];
    h.badId = false;
    resetMissingColumnsForTests();
  });

  it("asks twice the first time a column is missing, then once for the rest of the session", async () => {
    expect(await getWork("w1")).toMatchObject({ id: "w1" });
    expect(h.selects).toHaveLength(2);
    expect(h.selects[0]).toContain("awards");
    expect(h.selects[1]).not.toContain("awards");
    expect(h.selects[1]).toContain("made_year");
    expect(isColumnMissing("projects", "awards")).toBe(true);

    h.selects = [];
    await getWork("w2");
    expect(h.selects).toHaveLength(1);
    expect(h.selects[0]).not.toContain("awards");
    expect(h.selects[0]).toContain("ask_viewers");
  });

  it("drops only the groups whose columns are missing", async () => {
    h.missing = ["awards", "made_year"];
    await getWork("w1");
    expect(h.selects).toHaveLength(3);
    expect(h.selects[2]).not.toMatch(/awards|made_year|ask_viewers/);
    expect(h.selects[2]).toContain("collab_user_ids");
  });

  it("a non-uuid id is a 404 at once and teaches nothing about columns", async () => {
    h.badId = true;
    expect(await getWork("abc")).toBeNull();
    expect(h.selects).toHaveLength(1);
    expect(isColumnMissing("projects", "awards")).toBe(false);
  });

  it("remembers only a column the error names", () => {
    expect(noteMissingColumns("projects", { code: "PGRST204", message: "Could not find the 'awards' column of 'projects' in the schema cache" }, ["awards", "made_year"])).toEqual(["awards"]);
    expect(noteMissingColumns("projects", { code: "42703", message: "column projects.something_else does not exist" }, ["made_year"])).toEqual([]);
    expect(isColumnMissing("projects", "made_year")).toBe(false);
  });
});
