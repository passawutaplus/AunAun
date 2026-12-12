import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "@/lib/i18n";
import { collabOf, dayWord, docOf, eventOf, listTime, msgKind, msgLabel, newDay, objectOf, offerOf, quoteText, textOf } from "../chatFormat";
import { encodeChatOffer, offerInstallmentAmounts, planFromPreset } from "@/lib/chatOffer";
import { buildCollabInviteChatMessage } from "@/lib/collabBrief";

beforeEach(() => setLang("th"));

const now = new Date(2026, 10, 29, 10, 0);
const at = (d: number, h = 9, mo = 10, y = 2026) => new Date(y, mo, d, h, 5).toISOString();
const msg = (over: Partial<Parameters<typeof msgKind>[0]>) => ({ sender_id: "a", content: "hi", message_type: "text", created_at: at(29), ...over });

describe("chat message kinds", () => {
  it("shows text, pictures, work cards and files", () => {
    expect(msgKind(msg({}), now)).toBe("text");
    expect(msgKind(msg({ message_type: "image", content: "", created_at: at(20) }), now)).toBe("img");
    expect(msgKind(msg({ message_type: "project", project_id: "p1" }), now)).toBe("work");
    expect(msgKind(msg({ message_type: "file" }), now)).toBe("file");
  });

  it("pictures older than 30 days are gone", () => {
    expect(msgKind(msg({ message_type: "image", created_at: at(20, 9, 9) }), now)).toBe("exp");
    expect(msgLabel(msg({ message_type: "image", created_at: at(20, 9, 9) }), now)).toBe("รูปหมดอายุแล้ว");
  });

  it("leaves out system lines, hiring blobs and empty messages", () => {
    expect(msgKind(msg({ message_type: "system" }), now)).toBeNull();
    expect(msgKind(msg({ content: '__APLUS1_OFFER__:{"v":4}' }), now)).toBeNull();
    expect(msgKind(msg({ content: "  " }), now)).toBeNull();
    expect(msgLabel(msg({ message_type: "system" }), now)).toBe("");
  });

  it("an unsent message keeps its place (old chat), a hidden one stays hidden", () => {
    expect(msgKind(msg({ deleted_at: at(29) }), now)).toBe("gone");
    expect(msgLabel(msg({ deleted_at: at(29) }), now)).toBe("ข้อความถูกยกเลิก");
    expect(msgKind(msg({ content: '__APLUS1_OFFER__:{"v":4}', deleted_at: at(29) }), now)).toBeNull();
  });

  it("quotes of replies are short words", () => {
    expect(quoteText(msg({ content: "สวัสดี" }), now)).toBe("สวัสดี");
    expect(quoteText(msg({ message_type: "image" }), now)).toBe("รูป");
    expect(quoteText(msg({ deleted_at: at(29) }), now)).toBe("ข้อความถูกยกเลิก");
    expect(quoteText(msg({ message_type: "system" }), now)).toBe("ข้อความ");
  });

  it("labels like the mock", () => {
    expect(msgLabel(msg({ message_type: "image" }), now)).toBe("ส่งรูป");
    expect(msgLabel(msg({ message_type: "project", project_id: "p", content: "Soft Machine" }), now)).toBe("แชร์ผลงาน Soft Machine");
  });

  it("old system lines written as text are left out", () => {
    expect(msgKind(msg({ content: "[context] คุยโอกาสจากผลงาน" }), now)).toBeNull();
  });

  it("document cards never show their JSON", () => {
    const doc = `__SAMECOR_DOC__:${JSON.stringify({ id: "d1", kind: "invoice", number: "INV-0001", title: "Poster", net: 1500 })}\nส่งใบแจ้งหนี้ INV-0001`;
    expect(msgKind(msg({ content: doc }), now)).toBe("doc");
    expect(msgLabel(msg({ content: doc }), now)).toBe("ใบแจ้งหนี้ INV-0001");
    const d = docOf(doc);
    expect([d.kind, d.number, d.title, d.net, d.card?.id]).toEqual(["ใบแจ้งหนี้", "INV-0001", "Poster", 1500, "d1"]);
    const part = `__SAMECOR_DOC__:${JSON.stringify({ id: "d2", kind: "invoice", number: "INV-0002", title: "", net: 750, installmentNo: 1, installmentTotal: 2 })}`;
    expect(docOf(part).kind).toBe("ใบแจ้งหนี้ · งวด 1/2");
    const broken = "__SAMECOR_DOC__:{not json";
    expect(msgKind(msg({ content: broken }), now)).toBe("doc");
    expect(msgLabel(msg({ content: broken }), now)).toBe("เอกสาร");
    expect(docOf(broken).card).toBeNull();
  });

  it("product cards never show their JSON", () => {
    const obj = `[[object]]${JSON.stringify({ id: "o1", title: "Mug", price_thb: 350, cover_url: null, qty: 2 })}`;
    expect(msgKind(msg({ content: obj }), now)).toBe("object");
    expect(msgLabel(msg({ content: obj }), now)).toBe("สินค้า Mug");
    expect(objectOf(obj)).toEqual({ id: "o1", title: "Mug", price: 350, cover: null, note: "2 ชิ้น" });
    expect(msgLabel(msg({ content: "[[object]]{oops" }), now)).toBe("สินค้า");
  });

  it("shared profiles and event links get cards", () => {
    expect(msgKind(msg({ message_type: "profile", content: "โปรไฟล์" }), now)).toBe("profile");
    expect(msgLabel(msg({ message_type: "profile", content: "โปรไฟล์" }), now)).toBe("แชร์โปรไฟล์");
    const id = "0a1b2c3d-0000-4000-8000-00000000abcd";
    const linked = msg({ content: `ไปงานนี้กัน\nhttps://samecor.com/exhibition/${id}` });
    expect(eventOf(linked)).toBe(id);
    expect(textOf(linked)).toBe("ไปงานนี้กัน");
    expect(msgLabel(linked, now)).toBe("ไปงานนี้กัน");
    expect(msgLabel(msg({ content: `/exhibition/${id}` }), now)).toBe("แชร์อีเวนต์");
    expect(eventOf(msg({ message_type: "project", project_id: "p", content: `/exhibition/${id}` }))).toBeNull();
  });
});

describe("quotation and collab cards (back 2026-11-28)", () => {
  const offer = {
    v: 4 as const,
    title: "Poster",
    amount: 10000,
    currency: "THB" as const,
    deliverables: "",
    items: [{ id: "a", name: "Poster", quantity: 2, unitPrice: 5000 }],
    number: "QT-2026-0001",
    docId: "d9",
    party: { issuer: { type: "individual" as const, name: "Tum" }, client: { type: "corporate" as const, companyName: "ACME", name: "ACME" } },
    paymentPlan: planFromPreset("50-50"),
    whtEnabled: true,
    whtRate: 3,
  };

  it("a quotation is a card with what the client pays (one formula), never the JSON", () => {
    const content = encodeChatOffer(offer);
    expect(msgKind(msg({ content }), now)).toBe("offer");
    expect(msgLabel(msg({ content }), now)).toBe("ใบเสนอราคา Poster");
    const o = offerOf(content)!;
    const rows = offerInstallmentAmounts(o.offer);
    expect([o.title, o.number, o.docId, o.parts]).toEqual(["Poster", "QT-2026-0001", "d9", 2]);
    expect(o.net).toBe(rows.reduce((s, r) => s + r.net, 0));
    expect(o.net).toBe(9700);
  });

  it("the hiring blobs stay hidden", () => {
    expect(msgKind(msg({ content: '__APLUS1_HIRE_CANCEL__:{"v":1}' }), now)).toBeNull();
    expect(msgKind(msg({ content: '__APLUS1_COLLAB_END__:{"v":1}' }), now)).toBeNull();
  });

  it("a collab invite is a card with its words, not the labelled lines", () => {
    const content = buildCollabInviteChatMessage({ project_title: "Soft Machine", collab_types: ["joint-project"], message: "อยากทำซีนด้วยกัน", sender_username: "tum.3d" });
    expect(msgKind(msg({ content }), now)).toBe("collab");
    expect(msgLabel(msg({ content }), now)).toBe("ชวนคอลแลป");
    const c = collabOf(content);
    expect(c.type).toBe("ร่วมโปรเจกต์");
    expect(c.message).toBe("อยากทำซีนด้วยกัน");
    expect(c.work?.title).toBe("Soft Machine");
  });

  it("the collab plan line is a plan card; the welcome line stays text", () => {
    expect(msgKind(msg({ content: "🤝 แผนคอลแลป" }), now)).toBe("plan");
    expect(msgKind(msg({ content: "🎉 เริ่มคอลแลปแล้ว" }), now)).toBe("text");
  });
});

describe("chat time words", () => {
  it("day line words", () => {
    expect(dayWord(at(29, 8), now)).toBe("Today");
    expect(dayWord(at(28, 23), now)).toBe("Yesterday");
    expect(dayWord(at(24), now)).toBe("Tue");
    expect(dayWord(at(2), now)).toBe("2 Nov");
    expect(dayWord(at(12, 9, 9, 2025), now)).toBe("12 Oct 2025");
  });

  it("room list shows the clock today, the day word before", () => {
    expect(listTime(at(29, 8), now)).toBe("08:05");
    expect(listTime(at(28), now)).toBe("Yesterday");
    expect(listTime(null, now)).toBe("");
  });

  it("a new day starts a day line", () => {
    expect(newDay(null, at(29))).toBe(true);
    expect(newDay(at(29, 8), at(29, 9))).toBe(false);
    expect(newDay(at(28, 23), at(29, 1))).toBe(true);
  });
});

describe("chat words follow the app language", () => {
  it("labels in English and Chinese", () => {
    setLang("en");
    expect(msgLabel(msg({ message_type: "image" }), now)).toBe("Sent a photo");
    expect(msgLabel(msg({ deleted_at: at(29) }), now)).toBe("Message unsent");
    setLang("zh");
    expect(quoteText(msg({ message_type: "image" }), now)).toBe("图片");
  });
});
