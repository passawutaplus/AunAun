import { describe, expect, it } from "vitest";
import {
  clip,
  deltaText,
  flexDigest,
  flexPageStats,
  formatPageStats,
  flexFeedback,
  flexMember,
  batchWindow,
  flexMembersBatch,
  formatDigest,
  formatFeedback,
  formatMember,
  formatMembersBurst,
  formatReport,
  formatEvent,
  flexEvent,
  flexTrend,
  isIgnoredEmail,
} from "../../../supabase/functions/_shared/line-admin-format";

describe("weekly trend report", () => {
  const t = {
    title: "SAMECOR Trend Report",
    week_of: "2026-11-02",
    summary: [
      "งานสาย Illustration มาแรง",
      "ลูกค้าหาคนทำ short video มากขึ้น",
      "คู่แข่งเปิดฟีเจอร์ AI ใหม่",
    ],
    doc_url: "https://docs.google.com/document/d/abc123/edit",
  };

  it("lists every summary line and links the button to the Doc", () => {
    const s = JSON.stringify(flexTrend(t));
    for (const line of t.summary) expect(s).toContain(line);
    expect(s).toContain('"uri":"https://docs.google.com/document/d/abc123/edit"');
    expect(s).toContain("อ่านรายงานเต็ม");
  });

  it("shows the week in Thai and keeps at most seven lines", () => {
    const many = { ...t, summary: Array.from({ length: 9 }, (_, i) => `ข้อ ${i + 1}`) };
    const s = JSON.stringify(flexTrend(many));
    expect(s).toContain("สัปดาห์ของ");
    expect(s).toContain("ข้อ 7");
    expect(s).not.toContain('"text":"ข้อ 8"');
  });
});

describe("exhibition event alerts", () => {
  const ev = {
    title: "Creative Visions 2026",
    category: "exhibition",
    starts_on: "2026-11-15",
    ends_on: "2026-12-28",
    location_name: "Riverside Art Space",
    organizer_name: "Riverside Art Collective",
    owner: "artist",
    submitted_at: "2026-11-02T08:00:00Z",
    resubmitted: false,
  };

  it("names the event, its dates and the review queue", () => {
    const t = formatEvent(ev);
    expect(t).toContain("Exhibition รอตรวจ — Creative Visions 2026");
    expect(t).toContain("Exhibition · 2026-11-15 – 2026-12-28 · Riverside Art Space");
    expect(t).toContain("@artist");
    expect(t).toContain("/admin/events");
  });

  it("says when an event comes back after a review", () => {
    expect(formatEvent({ ...ev, resubmitted: true })).toContain("ส่งตรวจใหม่");
    expect(JSON.stringify(flexEvent({ ...ev, resubmitted: true }))).toContain(
      "Exhibition ส่งตรวจใหม่",
    );
  });

  it("copes with a one-day event and missing details", () => {
    const t = formatEvent({
      ...ev,
      ends_on: ev.starts_on,
      location_name: null,
      organizer_name: null,
      owner: null,
    });
    expect(t).toContain("Exhibition · 2026-11-15");
    expect(t).not.toContain("–");
  });
});

const member = {
  id: "1",
  email: "new.user@gmail.com",
  provider: "google",
  joined_at: "2026-10-30T07:28:00Z",
  username: "newuser",
  display_name: "New User",
  works: 0,
};

describe("isIgnoredEmail", () => {
  it("ignores test accounts", () => {
    expect(isIgnoredEmail("a@example.com")).toBe(true);
    expect(isIgnoredEmail("x@example.test")).toBe(true);
    expect(isIgnoredEmail("Tester@Samecor.com")).toBe(true);
    expect(isIgnoredEmail("me@x.com", [" ME@x.com "])).toBe(true);
  });
  it("lets real users through", () => {
    expect(isIgnoredEmail("real@gmail.com")).toBe(false);
    expect(isIgnoredEmail(null)).toBe(false);
  });
});

describe("clip", () => {
  it("flattens whitespace and truncates", () => {
    expect(clip("a\n\nb   c", 10)).toBe("a b c");
    expect(clip("x".repeat(20), 5)).toBe("xxxx…");
    expect(clip(null, 5)).toBe("");
  });
});

describe("formatters", () => {
  it("member shows the full email", () => {
    const t = formatMember(member);
    expect(t).toContain("new.user@gmail.com");
    expect(t).toContain("Google");
    expect(t).toContain("@newuser");
  });
  it("burst lists members and caps at 10", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...member,
      id: String(i),
      email: `u${i}@gmail.com`,
    }));
    const t = formatMembersBurst(many);
    expect(t).toContain("12 คน");
    expect(t).toContain("u9@gmail.com");
    expect(t).not.toContain("u10@gmail.com");
    expect(t).toContain("อีก 2 คน");
  });
  it("feedback and report include admin links", () => {
    const f = formatFeedback({
      ticket_number: "FB-1",
      kind: "bug",
      rating: 4,
      message: "พัง",
      route: "/feed",
      created_at: "2026-10-30T07:28:00Z",
      username: "u",
      from_app: true,
    });
    expect(f).toContain("FB-1");
    expect(f).toContain("จากแอป");
    expect(f).toContain("/admin/feedback");
    const r = formatReport({
      target_type: "project",
      target_id: "1",
      reason: "spam",
      details: null,
      created_at: "2026-10-30T07:28:00Z",
      reporter: "a",
      target_owner: "b",
    });
    expect(r).toContain("สแปม");
    expect(r).toContain("/admin/reports");
  });
  it("digest lists works and Android sessions", () => {
    const t = formatDigest({
      total_members: 50,
      new_members: 3,
      new_works: 8,
      new_works_list: Array.from({ length: 8 }, (_, i) => ({ title: `w${i}`, owner: "o" })),
      feedback_24h: 1,
      feedback_open: 2,
      reports_open: 0,
      sessions_24h: 40,
      android_sessions_24h: 5,
    });
    expect(t).toContain("สมาชิกใหม่: 3 (รวม 50)");
    expect(t).toContain("อีก 2 ชิ้น");
    expect(t).toContain("Android 5");
  });
});

describe("flex messages", () => {
  const digest = {
    total_members: 19,
    new_members: 1,
    new_works: 1,
    new_works_list: [{ title: "To day", owner: "goodnight" }],
    feedback_24h: 1,
    feedback_open: 3,
    reports_open: 0,
    sessions_24h: 76,
    android_sessions_24h: 28,
  };
  it("digest is a bubble with icons, a text altText and an admin link", () => {
    const m = flexDigest(digest);
    expect(m.type).toBe("flex");
    if (m.type !== "flex") return;
    expect(m.altText).toContain("สรุปประจำวัน");
    const json = JSON.stringify(m.contents);
    for (const i of ["user-plus", "message", "users"])
      expect(json).toContain(`/line-icons/${i}.png`);
    expect(json).toContain("https://samecor.com/admin");
    expect(m.altText.length).toBeLessThanOrEqual(400);
  });
  it("dashboard shows device split, sources, top works and deltas", () => {
    const m = flexDigest({
      ...digest,
      sessions_prev: 50,
      views_24h: 269,
      views_prev: 72,
      devices: { mobile: 30, desktop: 10, android: 28, unknown: 8 },
      sources: [
        { label: "QR / NFC", n: 17 },
        { label: "Facebook", n: 4 },
      ],
      top_works: [{ title: "To day", owner: "goodnight", views: 7 }],
    });
    const json = JSON.stringify(m);
    expect(json).toContain("มือถือ (เว็บ)");
    expect(json).toContain("คอมพิวเตอร์");
    expect(json).toContain("QR / NFC");
    expect(json).toContain("To day");
    expect(json).toContain("▲ 52%");
    expect(json).toContain("▲ 274%");
  });
  it("deltaText handles empty / equal / down", () => {
    expect(deltaText(5, 0)).toBeNull();
    expect(deltaText(5, undefined)).toBeNull();
    expect(deltaText(5, 5)?.text).toBe("เท่าเมื่อวาน");
    expect(deltaText(5, 10)?.text).toBe("▼ 50%");
  });
  it("member keeps the full email", () => {
    const m = flexMember({
      id: "1",
      email: "full.addr@gmail.com",
      provider: "email",
      joined_at: "2026-10-30T07:28:00Z",
      username: "u",
      display_name: "U",
      works: 2,
    });
    expect(JSON.stringify(m)).toContain("full.addr@gmail.com");
  });
  it("feedback without message or ticket still builds", () => {
    const m = flexFeedback({
      ticket_number: null,
      kind: null,
      rating: null,
      message: null,
      route: null,
      created_at: "2026-10-30T07:28:00Z",
      username: null,
      from_app: false,
    });
    expect(m.type).toBe("flex");
  });
});

describe("members batch (every 2 h)", () => {
  const mk = (i: number) => ({
    id: String(i),
    email: `u${i}@gmail.com`,
    provider: i % 2 ? "google" : "email",
    joined_at: "2026-10-30T07:28:00Z",
    username: `u${i}`,
    display_name: `User ${i}`,
    works: 0,
  });
  it("lists names and full emails in one card", () => {
    const m = flexMembersBatch([mk(1), mk(2)]);
    expect(m.type).toBe("flex");
    const json = JSON.stringify(m);
    expect(json).toContain("2 คน");
    expect(json).toContain("u1@gmail.com");
    expect(json).toContain("User 2");
  });
  it("caps the list at 15", () => {
    const json = JSON.stringify(flexMembersBatch(Array.from({ length: 20 }, (_, i) => mk(i))));
    expect(json).toContain("u14@gmail.com");
    expect(json).not.toContain("u15@gmail.com");
    expect(json).toContain("อีก 5 คน");
  });
});

describe("batchWindow", () => {
  it("2-hour slots in Bangkok time, 08:00 covers the night", () => {
    expect(batchWindow(new Date("2026-10-30T03:00:00Z"))).toBe("08:00–10:00 น.");
    expect(batchWindow(new Date("2026-10-30T01:00:00Z"))).toBe("00:00–08:00 น.");
    expect(batchWindow(new Date("2026-10-30T05:00:00Z"))).toBe("10:00–12:00 น.");
    expect(batchWindow(new Date("2026-10-30T17:00:00Z"))).toBe("22:00–00:00 น.");
  });
  it("member card shows the window and each sign-up time", () => {
    const json = JSON.stringify(
      flexMembersBatch(
        [
          {
            id: "1",
            email: "a@gmail.com",
            provider: "google",
            joined_at: "2026-10-30T09:05:00Z",
            username: "a",
            display_name: "A",
            works: 0,
          },
        ],
        new Date("2026-10-30T09:00:00Z"),
      ),
    );
    expect(json).toContain("ช่วง 14:00–16:00 น.");
    expect(json).toContain("สมัคร 16:05 น.");
    expect(json).toContain("separator");
  });
});

describe("Stat จากเพจ (daily partner page card)", () => {
  const page = (
    source: string,
    label: string | null,
    taps: number,
    people: number,
    signups: number,
  ) => ({
    source,
    label,
    taps,
    people,
    signups,
    taps_prev: 0,
    devices: { ios: Math.ceil(taps / 2), web: Math.floor(taps / 2) },
    taps_total: taps * 3,
    signups_total: signups,
  });

  it("puts every page in one card, busiest first, quiet pages on one line", () => {
    const m = flexPageStats({
      day: "2026-12-17",
      pages: [
        page("groundcontrol", "GroundControl", 42, 35, 2),
        page("kammakorngraphic", "กรรมกรกราฟิก", 128, 97, 9),
        page("quiet", null, 0, 0, 0),
      ],
    });
    expect(m.type).toBe("flex");
    if (m.type !== "flex") return;
    const json = JSON.stringify(m.contents);
    expect(json).toContain("Stat จากเพจ");
    expect(json.indexOf("กรรมกรกราฟิก")).toBeLessThan(json.indexOf("GroundControl"));
    expect(json).toContain("ไม่มีคนกดเมื่อวาน: quiet (0)");
    expect(json).toContain("iPhone / iPad");
    expect(json).toContain("170");
    expect(m.altText).toContain("กด 170 ครั้ง");
    expect(m.altText.length).toBeLessThanOrEqual(400);
  });

  it("says so when no page had a tap", () => {
    const m = flexPageStats({
      day: "2026-12-17",
      pages: [page("kammakorngraphic", null, 0, 0, 0)],
    });
    const json = JSON.stringify(m);
    expect(json).toContain("เมื่อวานยังไม่มีคนกดลิงก์จากเพจไหนเลย");
    expect(json).toContain("kammakorngraphic");
  });

  it("altText lists only pages with activity", () => {
    const t = formatPageStats({
      day: "2026-12-17",
      pages: [page("a", "เพจ A", 3, 2, 1), page("b", "เพจ B", 0, 0, 0)],
    });
    expect(t).toContain("เพจ A: กด 3");
    expect(t).not.toContain("เพจ B");
  });
});
