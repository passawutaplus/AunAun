import { isAdultDateOfBirth, isValidThaiNationalId, isValidThaiPhone, formatThaiNationalId } from "@/lib/kycIdentity";
import type { KycResubmitPrefill } from "@/lib/kycPrefill";
import type { KycDocType } from "@/lib/kycUpload";
import type { KycQualityResult } from "@/lib/kycImageQuality";
import type { KycTextKey } from "../text/kyc";

export const STEPS = 5;
export type DocKey = Exclude<KycDocType, "id_back">;
/** A chosen file waits in the browser until the person sends the form; `path` = already in the private bucket. */
export type KycDoc = { file?: File; path?: string; url?: string; quality?: KycQualityResult };

export type KycForm = {
  consent: boolean;
  given: string; family: string; nid: string; dob: string; phone: string; email: string;
  line1: string; province: string; district: string; subdistrict: string; postal: string;
  bank: string; account: string; accountName: string;
  pep: "" | "none" | "yes"; pepPosition: string; pepOrg: string; pepRelation: string;
  sanctions: boolean; truth: boolean;
};
export type KycDocs = Partial<Record<DocKey, KycDoc>>;
export type KycField = keyof KycForm | DocKey;

export function emptyForm(email: string): KycForm {
  return {
    consent: false, given: "", family: "", nid: "", dob: "", phone: "", email,
    line1: "", province: "", district: "", subdistrict: "", postal: "",
    bank: "", account: "", accountName: "",
    pep: "", pepPosition: "", pepOrg: "", pepRelation: "", sanctions: false, truth: false,
  };
}

/** After a rejection: everything the team did not object to. Consent and declarations are always given again. */
export function fromPrefill(p: KycResubmitPrefill, email: string): { form: KycForm; docs: KycDocs } {
  const docs: KycDocs = {};
  for (const k of ["id_front", "selfie", "bank_book"] as const) if (p.docs[k]) docs[k] = { path: p.docs[k] };
  return {
    form: {
      ...emptyForm(p.contactEmail || email),
      given: p.givenName, family: p.familyName, nid: formatThaiNationalId(p.nationalId), dob: p.dateOfBirth, phone: p.phone,
      line1: p.address.line1, province: p.address.province, district: p.address.district, subdistrict: p.address.subdistrict, postal: p.address.postalCode,
      bank: p.bankName, account: p.accountNumber, accountName: p.accountName,
    },
    docs,
  };
}

/** What keeps a step from being finished, by field. The database checks the same things again. */
export function problemsOf(step: number, f: KycForm, d: KycDocs): Partial<Record<KycField, KycTextKey>> {
  const out: Partial<Record<KycField, KycTextKey>> = {};
  const need = (...keys: (keyof KycForm)[]) => {
    for (const k of keys) {
      const v = f[k];
      if (typeof v === "string" ? !v.trim() : !v) out[k] = "eNeed";
    }
  };
  const valid = (k: keyof KycForm, ok: boolean, error: KycTextKey) => {
    if (!out[k] && !ok) out[k] = error;
  };
  const doc = (k: DocKey) => {
    if (!d[k]?.file && !d[k]?.path) out[k] = "eFile";
  };
  if (step === 0) need("consent");
  if (step === 1) {
    need("given", "family", "nid", "dob", "phone", "email", "line1", "province", "district", "subdistrict", "postal");
    valid("nid", isValidThaiNationalId(f.nid), "eNid");
    valid("dob", isAdultDateOfBirth(f.dob), "eDob");
    valid("phone", isValidThaiPhone(f.phone), "ePhone");
    valid("email", /^\S+@\S+\.\S+$/.test(f.email.trim()), "eEmail");
    valid("postal", /^\d{5}$/.test(f.postal), "ePostal");
  }
  if (step === 2) {
    doc("id_front");
    doc("selfie");
  }
  if (step === 3) {
    need("bank", "account", "accountName");
    valid("account", /^\d{10,15}$/.test(f.account.replace(/[\s-]/g, "")), "eAccount");
    doc("bank_book");
  }
  if (step === 4) {
    need("pep", "sanctions", "truth");
    if (f.pep === "yes") need("pepPosition", "pepOrg", "pepRelation");
  }
  return out;
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** Titles in front ("Mr") are fine: one name holding the other counts as the same. */
export function sameName(a: string, b: string): boolean {
  const x = plain(a);
  const y = plain(b);
  return !!x && !!y && (x.includes(y) || y.includes(x));
}
