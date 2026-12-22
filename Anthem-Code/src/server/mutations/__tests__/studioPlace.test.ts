import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { placePatch } from "../studio";

describe("city in My Studio", () => {
  it("never sends null for profile_address (NOT NULL column: the whole profile save failed)", () => {
    expect(placePatch(" เชียงใหม่ ")).toEqual({ location: "เชียงใหม่", profile_address: {} });
    expect(placePatch("  ")).toEqual({ location: null, profile_address: {} });
  });
});
