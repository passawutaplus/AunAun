import { describe, expect, it } from "vitest";
import { detectProfanity, detectProfanityInFields, maskProfanity, normalizeForMatch, detectCommunitySpam } from "@/lib/profanity";

describe("profanity", () => {
  it("detects english vulgar words", () => {
    expect(detectProfanity("what the fuck").hasProfanity).toBe(true);
  });

  it("detects thai vulgar words", () => {
    expect(detectProfanity("ไอ้สัส").hasProfanity).toBe(true);
  });

  it("detects spaced thai evasion", () => {
    expect(detectProfanity("ไ อ ้ ส ั ส").hasProfanity).toBe(true);
  });

  it("detects leetspeak evasion", () => {
    expect(detectProfanity("f*ck").hasProfanity).toBe(true);
  });

  it("allows clean text", () => {
    expect(detectProfanity("สวัสดีครับ รับงาน branding").hasProfanity).toBe(false);
  });

  it("masks profanity", () => {
    expect(maskProfanity("fuck you")).toBe("*** you");
  });

  it("scans multiple fields", () => {
    const r = detectProfanityInFields({ title: "ok", body: "ไอ้เหี้ย" });
    expect(r.hasProfanity).toBe(true);
    expect(r.byField.body.hasProfanity).toBe(true);
  });

  it("does not flag everyday words that contain a short banned term", () => {
    for (const t of ["ค้นหาใน กูเกิล", "หีบห่อสวยมาก", "อยู่ห่างกันนิดเดียว", "สัสดีอำเภอ", "แม่งานคนเก่ง", "cocktail party", "Dickens novel", "class assignment", "กู้ภัยมาไว", "ฝูงควายในทุ่ง"]) {
      expect(detectProfanity(t).hasProfanity, t).toBe(false);
    }
  });

  it("still flags the short terms on their own", () => {
    for (const t of ["กูไม่สน", "ไอ้ควาย", "what a cock", "ห่าเอ๊ย", "กูรู้แล้ว", "กูดูแล้ว", "ไอ้ห่า งานเยอะ", "ไอ้ควายป่า", "fuckers", "bitches", "shithead", "สวัสดีfuck", "ไอ้เวรbitchจริงๆ"]) {
      expect(detectProfanity(t).hasProfanity, t).toBe(true);
    }
  });

  it("masks only the banned term, not safe words around it", () => {
    expect(maskProfanity("กูเกิล บอกว่ากูถูก")).toBe("กูเกิล บอกว่า***ถูก");
    expect(maskProfanity("cocktail cock")).toBe("cocktail ***");
  });

  it("normalizes repeats", () => {
    expect(normalizeForMatch("เหี้ยยยย")).toContain("เหี้ย");
  });
});

describe("community spam", () => {
  it("flags telegram promo", () => {
    expect(detectCommunitySpam("ทัก t.me/scam123")).toBe(true);
  });

  it("allows normal design post", () => {
    expect(detectCommunitySpam("แชร์ workflow Figma สำหรับ UI kit")).toBe(false);
  });
});
