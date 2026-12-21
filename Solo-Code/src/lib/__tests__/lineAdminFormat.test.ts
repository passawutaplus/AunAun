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

// ---------------------------------------------------------------------------
// Admin reports: morning card, weekly and monthly summaries (owner 2026-12-19)
// ---------------------------------------------------------------------------
import {
  flexMorning,
  flexWeekly,
  flexMonthly,
  formatMorning,
  formatWeekly,
  formatMonthly,
  providerLabel,
  upcomingDeadlines,
  type MorningInfo,
  type WeeklyInfo,
  type MonthlyInfo,
} from "../../../supabase/functions/_shared/line-admin-format";

const NOW = new Date("2026-12-19T02:00:00Z"); // 09:00 Bangkok

const allTexts = (node: unknown, out: string[] = []): string[] => {
  if (Array.isArray(node)) node.forEach((n) => allTexts(n, out));
  else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (o.type === "text") out.push(String(o.text));
    Object.values(o).forEach((v) => allTexts(v, out));
  }
  return out;
};

const morning: MorningInfo = {
  digest: {
    total_members: 30,
    new_members: 4,
    new_works: 2,
    new_works_list: [],
    feedback_24h: 1,
    feedback_open: 3,
    reports_open: 0,
    sessions_24h: 37,
    sessions_prev: 20,
    android_sessions_24h: 5,
    views_24h: 210,
    views_prev: 210,
    devices: { mobile: 20, desktop: 12, android: 5 },
    top_works: [{ title: "Kwanrapee - Branding Design", owner: "design", views: 13 }],
    sources: [
      { label: "Facebook", n: 18 },
      { label: "เข้าตรง", n: 9 },
    ],
  },
  pages: {
    day: "2026-12-18",
    pages: [
      {
        source: "kammakorngraphic",
        label: "กรรมกรกราฟิก",
        taps: 9,
        people: 9,
        signups: 0,
        taps_prev: 11,
        taps_total: 60,
        signups_total: 1,
      },
      {
        source: "changphlat",
        label: "ChangPhlat",
        taps: 4,
        people: 2,
        signups: 1,
        taps_prev: 3,
        taps_total: 8,
        signups_total: 1,
      },
    ],
  },
  logins: { google: 3, apple: 1 },
  pending: { feedback: 3, reports: 0, invites: 0, orders: 1, sponsors: 0, donations: 0 },
  uptime: [{ url: "https://samecor.com/", up: true, since: "2026-12-16T10:25:02Z" }],
};

describe("morning card", () => {
  it("puts the day's numbers in one card and the gist in the alt text", () => {
    const m = flexMorning(morning, NOW);
    expect(m.type).toBe("flex");
    if (m.type !== "flex") return;
    const t = allTexts(m.contents);
    expect(t).toContain("สรุปเช้า");
    expect(t).toContain("Apple");
    expect(t).toContain("กรรมกรกราฟิก");
    expect(t).toContain("ออเดอร์ร้านที่ยังไม่ตอบ");
    expect(t).not.toContain("รายงานเนื้อหาที่ค้างอยู่"); // zero counts are left out
    expect(t.some((x) => x.includes("samecor.com ปกติ"))).toBe(true);
    expect(t.every((x) => x.length > 0)).toBe(true); // LINE rejects empty text
    expect(formatMorning(morning, NOW)).toContain("สมาชิกใหม่ 4 คน");
    expect(JSON.stringify(m).length).toBeLessThan(30_000);
  });

  it("says there is nothing waiting, and warns when the site is down", () => {
    const quiet = {
      ...morning,
      pending: { feedback: 0, reports: 0, invites: 0, orders: 0, sponsors: 0, donations: 0 },
      uptime: [{ url: "https://samecor.com/", up: false, since: "2026-12-19T01:30:00Z" }],
      logins: {},
    };
    const m = flexMorning(quiet, NOW);
    if (m.type !== "flex") throw new Error("flex expected");
    const t = allTexts(m.contents);
    expect(t).toContain("ไม่มีเรื่องค้าง");
    expect(t.some((x) => x.includes("ล่มอยู่"))).toBe(true);
    expect(t).toContain("24 ชม.ที่ผ่านมายังไม่มีคนสมัครใหม่");
  });
});

describe("morning card during First Step (owner 2026-12-21)", () => {
  const fs = {
    opens: "2027-01-15",
    closes: "2027-02-25",
    day: 4,
    days: 42,
    days_left: 39,
    new_works: 7,
    new_people: 2,
    total_works: 31,
    total_people: 19,
    signups: 48,
    works: [
      { id: "w1", title: "โปสเตอร์ก้าวแรก", owner: "mint", older: false },
      { id: "w2", title: "", owner: null, older: false },
      { id: "w3", title: "Old sketch", owner: "boss", older: true },
      { id: "w4", title: "Four", owner: "a", older: false },
      { id: "w5", title: "Five", owner: "b", older: false },
      { id: "w6", title: "Six", owner: "c", older: false },
    ],
  };

  it("adds the First Step block, links each new work and the First Step tab", () => {
    const m = flexMorning({ ...morning, first_step: fs }, NOW);
    if (m.type !== "flex") throw new Error("flex expected");
    const t = allTexts(m.contents);
    expect(t).toContain("First Step · วันที่ 4/42 · เหลือ 39 วัน");
    expect(t).toContain("7 ชิ้น");
    expect(t).toContain("31 ชิ้น · 19 คน");
    expect(t).toContain("48 คน");
    expect(t).toContain("1. โปสเตอร์ก้าวแรก");
    expect(t).toContain("2. (ไม่มีชื่อ)");
    expect(t).toContain("@boss · งานเก่า เพิ่งติดแท็ก");
    expect(t).not.toContain("6. Six"); // five at most, the rest counted
    expect(t).toContain("และอีก 2 ชิ้น ดูได้ในแท็บ First Step");
    expect(t.every((x) => x.length > 0)).toBe(true);
    const json = JSON.stringify(m);
    expect(json).toContain("https://samecor.com/showcase/w1");
    expect(json).toContain("https://samecor.com/?cat=firststep");
    expect(json).toContain("https://samecor.com/admin"); // the admin button stays
    expect(formatMorning({ ...morning, first_step: fs }, NOW)).toContain(
      "First Step ใหม่ 7 รวม 31",
    );
    // the rest of the card is unchanged
    expect(t).toContain("กรรมกรกราฟิก");
    expect(t).toContain("ออเดอร์ร้านที่ยังไม่ตอบ");
  });

  it("says when nothing new came in, and that entries have closed on the last card", () => {
    const m = flexMorning(
      {
        ...morning,
        first_step: { ...fs, new_works: 0, new_people: 0, works: [], days_left: 0, day: 43 },
      },
      NOW,
    );
    if (m.type !== "flex") throw new Error("flex expected");
    const t = allTexts(m.contents);
    expect(t).toContain("First Step · ปิดรับแล้ว");
    expect(t).toContain("ไม่มีผลงานใหม่ตั้งแต่การ์ดเมื่อวาน");
    expect(t).not.toContain("คนส่งครั้งแรก");
  });

  it("leaves the card as it was outside the entry period", () => {
    const before = JSON.stringify(flexMorning(morning, NOW));
    expect(JSON.stringify(flexMorning({ ...morning, first_step: null }, NOW))).toBe(before);
    expect(before).not.toContain("First Step");
  });
});

const weekly: WeeklyInfo = {
  from: "2026-12-12",
  to: "2026-12-18",
  total_members: 30,
  new_members: 8,
  new_members_prev: 4,
  logins: { google: 8 },
  active: 8,
  active_prev: 2,
  cohort: 4,
  cohort_posted: 1,
  new_works: 9,
  pages: [
    { source: "changphlat", label: "ChangPhlat", taps: 7, people: 5, signups: 1 },
    { source: "kammakorngraphic", label: "กรรมกรกราฟิก", taps: 20, people: 20, signups: 0 },
  ],
  top_works: [{ title: "Kwanrapee - Branding Design", owner: "design", views: 13 }],
  top_creators: [{ name: "Blank Space", username: "design", views: 31, works: 3 }],
};

describe("weekly summary", () => {
  it("compares with the week before and names the page that brought sign-ups", () => {
    const m = flexWeekly(weekly);
    if (m.type !== "flex") throw new Error("flex expected");
    const t = allTexts(m.contents);
    expect(t).toContain("สรุปรายสัปดาห์");
    expect(t).toContain("▲ 100%");
    expect(t.some((x) => x.startsWith("ChangPhlat พาคนมาสมัครมากสุด 1 คน"))).toBe(true);
    expect(t).toContain("25%");
    expect(t.every((x) => x.length > 0)).toBe(true);
    expect(formatWeekly(weekly)).toContain("สมาชิกใหม่ 8 คน");
  });

  it("handles a week with no one new", () => {
    const m = flexWeekly({
      ...weekly,
      cohort: 0,
      cohort_posted: 0,
      pages: [],
      top_works: [],
      top_creators: [],
    });
    if (m.type !== "flex") throw new Error("flex expected");
    expect(allTexts(m.contents)).toContain("สัปดาห์ก่อนยังไม่มีคนสมัครใหม่ให้ติดตาม");
  });
});

const monthly: MonthlyInfo = {
  month: "2026-11",
  total_members: 22,
  total_members_prev: 16,
  new_members: 6,
  new_members_prev: 2,
  logins: { email: 1, google: 4, facebook: 1 },
  active: 6,
  active_prev: 11,
  cohort: 2,
  retained: 1,
  new_works: 0,
  orders: 2,
  orders_thb: 1250,
  donations: 1,
  donations_thb: 100,
  sponsors: 0,
  top_creators: [{ name: "Goodnight", username: "goodnight", views: 36, works: 1 }],
};

describe("monthly summary", () => {
  it("shows growth, retention, income and coming deadlines", () => {
    const m = flexMonthly(monthly, new Date("2026-12-01T02:02:00Z"));
    if (m.type !== "flex") throw new Error("flex expected");
    const t = allTexts(m.contents);
    expect(t).toContain("สรุปรายเดือน");
    expect(t).toContain("▲ 38%");
    expect(t).toContain("50%");
    expect(t).toContain("฿1,350");
    expect(t).toContain("ประกาศสถานะผู้ค้าใน Play Console");
    expect(t.every((x) => x.length > 0)).toBe(true);
    expect(formatMonthly(monthly)).toContain("รายได้ ฿1,350");
  });

  it("lists only deadlines that are coming within the window", () => {
    expect(upcomingDeadlines(new Date("2026-12-01T00:00:00Z")).map((d) => d.date)).toEqual([
      "2027-02-01",
    ]);
    expect(upcomingDeadlines(new Date("2027-03-01T00:00:00Z")).map((d) => d.date)).toEqual([
      "2027-06-01",
    ]);
    expect(upcomingDeadlines(new Date("2027-07-01T00:00:00Z"))).toEqual([]);
  });
});

describe("sign-in method labels", () => {
  it("names every provider, LINE included", () => {
    expect(providerLabel("google")).toBe("Google");
    expect(providerLabel("apple")).toBe("Apple");
    expect(providerLabel("custom:line")).toBe("LINE");
    expect(providerLabel(null)).toBe("อีเมล");
  });
});

describe("sponsor e-mail replies (plain text)", () => {
  it("names one brand and the subject, and only that", async () => {
    const { formatMailReplies, textMailReplies } = await import(
      "../../../supabase/functions/_shared/line-admin-format"
    );
    const text = formatMailReplies([
      { brand: "XPPen", subject: "Re: Sponsorship invitation", reply_kind: "reply", received_at: "2026-12-22T03:15:00Z" },
    ]);
    expect(text.split("\n")[0]).toBe("📩 XPPen ตอบเมลสปอนเซอร์ First Step แล้ว");
    expect(text).toContain("• XPPen: Re: Sponsorship invitation · ");
    expect(text).toContain("10:15");
    expect(text.split("\n").at(-1)).toBe("เปิดอ่านใน Gmail info@samecor.com");
    expect(textMailReplies([{ brand: "A", subject: "s", reply_kind: "reply", received_at: null }]).type).toBe("text");
  });

  it("lists several replies oldest first and tags auto-replies and bounces", async () => {
    const { formatMailReplies } = await import("../../../supabase/functions/_shared/line-admin-format");
    const text = formatMailReplies([
      { brand: "Acer", subject: "Undeliverable: x", reply_kind: "bounce", received_at: "2026-12-22T05:00:00Z" },
      { brand: "Huion", subject: "Automatic reply:\nout", reply_kind: "auto", received_at: "2026-12-22T04:00:00Z" },
      { brand: "ASUS", subject: "Re: y", reply_kind: "reply", received_at: "2026-12-22T03:00:00Z" },
    ]);
    const lines = text.split("\n");
    expect(lines[0]).toBe("📩 มีเมลกลับมาจากแบรนด์สปอนเซอร์ 3 ฉบับ");
    expect(lines[1]).toMatch(/^• ASUS: Re: y/);
    expect(lines[2]).toMatch(/^• Huion \(ตอบอัตโนมัติ\): Automatic reply: out/);
    expect(lines[3]).toMatch(/^• Acer \(ส่งไม่ถึง\): Undeliverable: x/);
  });

  it("does not call a lone bounce a reply", async () => {
    const { formatMailReplies } = await import("../../../supabase/functions/_shared/line-admin-format");
    const text = formatMailReplies([
      { brand: "LG", subject: "Delivery Status Notification", reply_kind: "bounce", received_at: null },
    ]);
    expect(text.split("\n")[0]).toBe("📩 มีเมลกลับมาจาก LG (ส่งไม่ถึง)");
  });
});
