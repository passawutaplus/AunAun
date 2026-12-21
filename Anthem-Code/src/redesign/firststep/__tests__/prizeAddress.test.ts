import { describe, expect, it } from "vitest";
import { addressOk } from "../prizeAddress";

describe("addressOk (same limits as first_step_submit_address)", () => {
  const ok = { name: "สมชาย ใจดี", phone: "081-234-5678", address: "99/1 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพฯ 10110" };
  it("takes a full Thai address", () => expect(addressOk(ok)).toBe(true));
  it("takes +66 numbers", () => expect(addressOk({ ...ok, phone: "+66 81 234 5678" })).toBe(true));
  it("needs a name", () => expect(addressOk({ ...ok, name: " " })).toBe(false));
  it("refuses letters in the phone", () => expect(addressOk({ ...ok, phone: "call me 0812" })).toBe(false));
  it("needs a real address", () => expect(addressOk({ ...ok, address: "BKK" })).toBe(false));
});
