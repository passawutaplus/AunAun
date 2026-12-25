import { describe, expect, it } from "vitest";
import { buildKycResubmitPrefill } from "@/lib/kycPrefill";
import { emptyForm, fromPrefill, problemsOf, sameName, type KycForm } from "../kycForm";

const file = { file: new File(["x"], "a.jpg", { type: "image/jpeg" }) };
const full: KycForm = {
  ...emptyForm("a@b.co"), consent: true, given: "มีนา", family: "ใจดี", nid: "1-1017-00230-70-8", dob: "1995-04-02", phone: "081-234-5678",
  line1: "1/2", province: "กรุงเทพมหานคร", district: "บางรัก", subdistrict: "สีลม", postal: "10500",
  bank: "กสิกรไทย", account: "123-4-56482-1", accountName: "นางสาว มีนา ใจดี", pep: "none", sanctions: true, truth: true,
};

describe("identity check form", () => {
  it("a complete form passes every step", () => {
    const docs = { id_front: file, selfie: file, bank_book: { path: "u/bank_book/x.jpg" } };
    for (const step of [0, 1, 2, 3, 4]) expect(problemsOf(step, full, docs)).toEqual({});
  });
  it("names what is missing or wrong", () => {
    expect(Object.keys(problemsOf(1, emptyForm(""), {}))).toHaveLength(11);
    expect(problemsOf(1, { ...full, nid: "1-1017-00230-70-9", dob: "2015-01-01", phone: "123", email: "x", postal: "105" }, {})).toEqual({
      nid: "eNid", dob: "eDob", phone: "ePhone", email: "eEmail", postal: "ePostal",
    });
    expect(problemsOf(2, full, { selfie: file })).toEqual({ id_front: "eFile" });
    expect(problemsOf(3, { ...full, account: "12345" }, {})).toEqual({ account: "eAccount", bank_book: "eFile" });
    expect(problemsOf(4, { ...full, pep: "yes", truth: false }, {})).toEqual({ truth: "eNeed", pepPosition: "eNeed", pepOrg: "eNeed", pepRelation: "eNeed" });
  });
  it("compares names without titles and spaces", () => {
    expect(sameName("นางสาว มีนา  ใจดี", "มีนา ใจดี")).toBe(true);
    expect(sameName("บีม รักเรียน", "มีนา ใจดี")).toBe(false);
    expect(sameName("", "มีนา")).toBe(false);
  });
  it("after a rejection keeps what was fine and asks for consent again", () => {
    const { form, docs } = fromPrefill(
      buildKycResubmitPrefill({
        legal_name: "มีนา ใจดี", national_id_number: "1101700230708", date_of_birth: "1995-04-02", bank_name: "กสิกรไทย", account_number: "1234564821",
        account_name: "มีนา", address_json: { line1: "1/2", postal_code: "10500" }, reject_reason_codes: ["blurry_selfie"],
        documents: [{ doc_type: "id_front", storage_path: "u/id_front/a.jpg" }, { doc_type: "selfie", storage_path: "u/selfie/a.jpg" }],
      }),
      "a@b.co",
    );
    expect(form).toMatchObject({ given: "มีนา", family: "ใจดี", nid: "1-1017-00230-70-8", postal: "10500", email: "a@b.co", consent: false, truth: false, pep: "" });
    expect(docs).toEqual({ id_front: { path: "u/id_front/a.jpg" } });
  });
});
