import { describe, expect, it } from "vitest";
import { publicPlace } from "@/lib/profileAddress";
import { locationDetailOf, locationPatch } from "@/lib/profileVisibility";

const profile_address = { line1: "99/9 ถนนตัวอย่าง", subdistrict: "สีลม", district: "บางรัก", province: "กรุงเทพมหานคร", postalCode: "10500" };
const place = (public_visibility: unknown, over = {}) => publicPlace({ profile_address, location: "บางรัก, กรุงเทพมหานคร", public_visibility, ...over });

describe("address on the profile", () => {
  it("shows province and country until something else is picked", () => {
    for (const v of [null, undefined, {}, { location: true }, { location_detail: "nonsense" }]) {
      expect(locationDetailOf(v)).toBe("province");
      expect(place(v)).toMatch(/^กรุงเทพมหานคร, /);
      expect(place(v)).not.toMatch(/99|บางรัก|สีลม|10500/);
    }
  });
  it("hides it, also when full was picked before", () => {
    expect(place({ location: false, location_detail: "full" })).toBe("");
  });
  it("shows the full address only when picked", () => {
    expect(place({ location: true, location_detail: "full" })).toContain("99/9");
  });
  it("reads the province from old text-only profiles and leaves other places as typed", () => {
    expect(place({}, { profile_address: null })).toMatch(/^กรุงเทพมหานคร, /);
    expect(place({}, { profile_address: {}, location: "Tokyo" })).toBe("Tokyo");
    expect(place({}, { profile_address: null, location: null })).toBe("");
  });
  it("saves a choice that reads back the same", () => {
    for (const d of ["hidden", "province", "full"] as const) expect(locationDetailOf(locationPatch(d))).toBe(d);
  });
});
