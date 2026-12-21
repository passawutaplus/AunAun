// Pure formatting for the LINE admin-group alerts (no Deno / network imports, so it is unit-testable).
// Text messages on purpose: plain, reliable, readable in the LINE notification preview.

export const ADMIN_SITE = "https://samecor.com";

/** Accounts we never alert on (automated tests, the shared tester login, our own mailbox). */
export function isIgnoredEmail(
  email: string | null | undefined,
  extraIgnore: string[] = [],
): boolean {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return false;
  if (/@example\.(com|test)$/.test(e)) return true;
  if (e === "tester@samecor.com") return true;
  return extraIgnore
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .includes(e);
}

export type MemberInfo = {
  id: string;
  email: string | null;
  provider: string | null;
  joined_at: string;
  username: string | null;
  display_name: string | null;
  works: number;
};

export type FeedbackInfo = {
  ticket_number: string | null;
  kind: string | null;
  rating: number | null;
  message: string | null;
  route: string | null;
  created_at: string;
  username: string | null;
  from_app: boolean;
};

export type ReportInfo = {
  target_type: string | null;
  target_id: string | null;
  reason: string | null;
  details: string | null;
  created_at: string;
  reporter: string | null;
  target_owner: string | null;
};

export type EventInfo = {
  title: string;
  category: string | null;
  starts_on: string | null;
  ends_on: string | null;
  location_name: string | null;
  organizer_name: string | null;
  owner: string | null;
  submitted_at: string | null;
  resubmitted: boolean;
};

export type TrendInfo = {
  title: string;
  week_of: string;
  summary: string[];
  doc_url: string;
};

export type CreatorInviteInfo = {
  display_name: string;
  discipline: string | null;
  country: string | null;
  submit_mode: string | null;
  submitted_at: string | null;
  project_count: number;
};

export type DigestInfo = {
  total_members: number;
  new_members: number;
  new_works: number;
  new_works_list: { title: string; owner: string | null }[];
  feedback_24h: number;
  feedback_open: number;
  reports_open: number;
  sessions_24h: number;
  android_sessions_24h: number;
  sessions_prev?: number;
  views_24h?: number;
  views_prev?: number;
  devices?: Record<string, number>;
  top_works?: { title: string; owner: string | null; views: number }[];
  sources?: { label: string; n: number }[];
};

const KIND_LABEL: Record<string, string> = {
  bug: "แจ้งบั๊ก",
  idea: "ไอเดีย",
  praise: "ชม",
  question: "คำถาม",
  complaint: "ติติง",
  other: "อื่นๆ",
};

const REASON_LABEL: Record<string, string> = {
  spam: "สแปม",
  harassment: "คุกคาม/ก่อกวน",
  nsfw: "เนื้อหาไม่เหมาะสม (NSFW)",
  copyright: "ละเมิดลิขสิทธิ์",
  scam: "หลอกลวง",
  impersonation: "ปลอมตัว",
  other: "อื่นๆ",
  job_spam: "สแปมประกาศงาน",
};

const TARGET_LABEL: Record<string, string> = {
  user: "ผู้ใช้",
  project: "ผลงาน",
  comment: "คอมเมนต์",
  studio: "สตูดิโอ",
  message: "ข้อความแชต",
  job: "ประกาศงาน",
  community_post: "โพสต์ชุมชน",
  community_comment: "คอมเมนต์ชุมชน",
  forum_topic: "กระทู้",
  forum_reply: "ตอบกระทู้",
  work_review: "รีวิวผลงาน",
  event: "Exhibition",
};

const EVENT_CATEGORY_LABEL: Record<string, string> = {
  exhibition: "Exhibition",
  workshop: "Workshop",
  art_fair: "Art Fair",
  talk_forum: "Talk",
  open_call: "Open Call",
  meetup: "Meetup",
  other: "Other",
};

function eventDates(e: EventInfo): string {
  if (!e.starts_on) return "";
  return e.ends_on && e.ends_on !== e.starts_on ? `${e.starts_on} – ${e.ends_on}` : e.starts_on;
}

const PROVIDER_LABEL: Record<string, string> = {
  google: "Google",
  apple: "Apple",
  line: "LINE",
  "custom:line": "LINE",
  facebook: "Facebook",
  email: "อีเมล",
};

/** How an account signed in, in words: Google, Apple, LINE, Facebook or อีเมล. */
export function providerLabel(provider: string | null | undefined): string {
  return PROVIDER_LABEL[provider ?? "email"] ?? clip(provider, 16);
}

/** Single line, trimmed, with an ellipsis; strips control characters and collapses whitespace. */
export function clip(text: string | null | undefined, max: number): string {
  const flat = (text ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** Bangkok wall-clock, "30 ต.ค. 14:28". */
export function bkkTime(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("hour")}:${get("minute")}`;
}

export function formatMember(m: MemberInfo): string {
  const name = m.display_name || m.username || "(ไม่มีชื่อ)";
  const handle = m.username ? ` (@${m.username})` : "";
  const via = providerLabel(m.provider);
  const lines = [
    "🆕 สมาชิกใหม่",
    `${name}${handle}`,
    `อีเมล: ${m.email ?? "-"}`,
    `สมัครด้วย: ${via} · ${bkkTime(m.joined_at)}`,
  ];
  if (m.works > 0) lines.push(`ลงผลงานแล้ว ${m.works} ชิ้น`);
  if (m.username) lines.push(`${ADMIN_SITE}/${m.username}`);
  return lines.join("\n");
}

/** A burst of sign-ups becomes one message so a spike cannot flood the group or the LINE quota. */
export function formatMembersBurst(members: MemberInfo[]): string {
  const lines = [`🆕 สมาชิกใหม่ ${members.length} คน`];
  for (const m of members.slice(0, 10)) {
    lines.push(
      `• ${m.display_name || m.username || "(ไม่มีชื่อ)"} — ${m.email ?? "-"} (${providerLabel(m.provider)})`,
    );
  }
  if (members.length > 10) lines.push(`…และอีก ${members.length - 10} คน`);
  return lines.join("\n");
}

/** One message for every sign-up of the last 2-hour window. */
export function formatMembersBatch(members: MemberInfo[], now: Date = new Date()): string {
  const lines = [`🆕 สมาชิกใหม่ ${members.length} คน (ช่วง ${batchWindow(now)})`];
  for (const m of members.slice(0, 15)) {
    lines.push(
      `• ${m.display_name || m.username || "(ไม่มีชื่อ)"} — ${m.email ?? "-"} (${providerLabel(m.provider)})`,
    );
  }
  if (members.length > 15) lines.push(`…และอีก ${members.length - 15} คน`);
  return lines.join("\n");
}

export function formatFeedback(f: FeedbackInfo): string {
  const kind = KIND_LABEL[f.kind ?? ""] ?? f.kind ?? "ฟีดแบ็ก";
  const stars = f.rating ? ` ${"★".repeat(Math.max(0, Math.min(5, f.rating)))}` : "";
  const lines = [
    `💬 ฟีดแบ็กใหม่ ${f.ticket_number ?? ""}`.trim(),
    `${kind}${stars}${f.from_app ? " · จากแอป" : ""}`,
  ];
  const msg = clip(f.message, 120);
  if (msg) lines.push(`"${msg}"`);
  const meta = [
    f.username ? `โดย @${f.username}` : "",
    f.route ? `หน้า ${f.route}` : "",
    bkkTime(f.created_at),
  ]
    .filter(Boolean)
    .join(" · ");
  lines.push(meta);
  lines.push(`${ADMIN_SITE}/admin/feedback`);
  return lines.join("\n");
}

export function formatReport(r: ReportInfo): string {
  const target = TARGET_LABEL[r.target_type ?? ""] ?? r.target_type ?? "เนื้อหา";
  const reason = REASON_LABEL[r.reason ?? ""] ?? r.reason ?? "-";
  const lines = [
    `🚩 มีรายงานใหม่ — ${reason}`,
    `เป้าหมาย: ${target}${r.target_owner ? ` ของ @${r.target_owner}` : ""}`,
  ];
  const details = clip(r.details, 120);
  if (details) lines.push(`"${details}"`);
  lines.push(
    [r.reporter ? `รายงานโดย @${r.reporter}` : "", bkkTime(r.created_at)]
      .filter(Boolean)
      .join(" · "),
  );
  lines.push(`${ADMIN_SITE}/admin/reports`);
  return lines.join("\n");
}

export function formatEvent(e: EventInfo): string {
  const lines = [
    `🖼 Exhibition ${e.resubmitted ? "ส่งตรวจใหม่" : "รอตรวจ"} — ${clip(e.title, 80)}`,
    [EVENT_CATEGORY_LABEL[e.category ?? ""] ?? e.category, eventDates(e), clip(e.location_name, 60)]
      .filter(Boolean)
      .join(" · "),
    [
      e.organizer_name ? `ผู้จัด ${clip(e.organizer_name, 60)}` : "",
      e.owner ? `@${e.owner}` : "",
      e.submitted_at ? bkkTime(e.submitted_at) : "",
    ]
      .filter(Boolean)
      .join(" · "),
    `${ADMIN_SITE}/admin/events`,
  ];
  return lines.filter(Boolean).join("\n");
}

export function formatDigest(d: DigestInfo, now: Date = new Date()): string {
  const date = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
  }).format(now);
  const lines = [
    `📊 สรุปประจำวัน ${date}`,
    `ผู้เข้าชม: ${d.sessions_24h} เซสชัน${d.views_24h !== undefined ? ` · ดู ${d.views_24h} หน้า` : ""}`,
    `สมาชิกใหม่: ${d.new_members} (รวม ${d.total_members})`,
    `ผลงานใหม่: ${d.new_works}`,
  ];
  for (const w of d.new_works_list.slice(0, 6)) {
    lines.push(`  • ${clip(w.title, 40)}${w.owner ? ` — @${w.owner}` : ""}`);
  }
  if (d.new_works > 6) lines.push(`  …และอีก ${d.new_works - 6} ชิ้น`);
  lines.push(`ฟีดแบ็กใหม่: ${d.feedback_24h} · ค้างตอบ ${d.feedback_open}`);
  lines.push(`รายงานค้าง: ${d.reports_open}`);
  lines.push(`เซสชัน 24 ชม.: ${d.sessions_24h} (จากแอป Android ${d.android_sessions_24h})`);
  lines.push(`${ADMIN_SITE}/admin`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Flex Message versions (what the group actually receives): flat black icons, one block per category.
// The plain-text formatters above stay as the notification preview (altText) and as a fallback.
// ---------------------------------------------------------------------------

export type LineMessage =
  | { type: "text"; text: string }
  | { type: "flex"; altText: string; contents: Record<string, unknown> };

const ICON_BASE = `${ADMIN_SITE}/line-icons`;
const INK = "#111111";
const MUTED = "#8A8A8A";
const RULE = "#E6E4DE";

type Box = Record<string, unknown>;

const text = (t: string, o: Box = {}): Box => ({
  type: "text",
  text: t,
  color: INK,
  wrap: true,
  ...o,
});
const icon = (name: string): Box => ({ type: "icon", url: `${ICON_BASE}/${name}.png`, size: "md" });
const rule = (): Box => ({ type: "separator", margin: "lg", color: RULE });

/** One category block: icon + small label on top, the value big underneath, optional detail lines. */
function section(iconName: string, label: string, value: string, details: string[] = []): Box {
  const contents: Box[] = [
    {
      type: "box",
      layout: "baseline",
      spacing: "sm",
      contents: [icon(iconName), text(label, { size: "sm", color: MUTED, flex: 0 })],
    },
    text(value, { size: "xl", weight: "bold", margin: "xs" }),
  ];
  for (const d of details) contents.push(text(d, { size: "sm", color: "#444444", margin: "xs" }));
  return { type: "box", layout: "vertical", margin: "lg", contents };
}

function bubble(
  title: string,
  subtitle: string | null,
  blocks: Box[],
  link: { label: string; uri: string },
): Box {
  const head: Box[] = [text(title, { size: "lg", weight: "bold" })];
  if (subtitle) head.push(text(subtitle, { size: "xs", color: MUTED, margin: "xs" }));
  return {
    type: "bubble",
    size: "kilo",
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "20px",
      contents: [...head, rule(), ...blocks],
    },
    footer: {
      type: "box",
      layout: "vertical",
      paddingAll: "12px",
      contents: [
        {
          type: "button",
          style: "link",
          height: "sm",
          color: INK,
          action: { type: "uri", label: link.label, uri: link.uri },
        },
      ],
    },
  };
}

const flex = (altText: string, contents: Box): LineMessage => ({
  type: "flex",
  altText: clip(altText, 400),
  contents,
});

const BRAND = "#EE3D29";
const CREAM = "#F8F7F2";
const UP = "#1A7F4B";

const DEVICE_LABEL: [string, string][] = [
  ["mobile", "มือถือ (เว็บ)"],
  ["desktop", "คอมพิวเตอร์"],
  ["tablet", "แท็บเล็ต"],
  ["android", "แอป Android"],
  ["unknown", "ไม่ระบุ"],
];

/** "▲ 12%" / "▼ 8%" against the previous 24 h; null when there is nothing to compare with. */
export function deltaText(
  now: number,
  prev: number | undefined,
  same = "เท่าเมื่อวาน",
): { text: string; color: string } | null {
  if (prev === undefined || prev <= 0) return null;
  const pct = Math.round(((now - prev) / prev) * 100);
  if (pct === 0) return { text: same, color: MUTED };
  return pct > 0 ? { text: `▲ ${pct}%`, color: UP } : { text: `▼ ${Math.abs(pct)}%`, color: BRAND };
}

const tile = (
  label: string,
  value: string,
  delta: { text: string; color: string } | null,
  hint?: string,
): Box => ({
  type: "box",
  layout: "vertical",
  flex: 1,
  paddingAll: "12px",
  cornerRadius: "10px",
  backgroundColor: "#FFFFFF",
  contents: [
    text(label, { size: "xs", color: MUTED }),
    text(value, { size: "xxl", weight: "bold", margin: "xs" }),
    delta
      ? text(delta.text, { size: "xs", color: delta.color, weight: "bold" })
      : text(hint ?? " ", { size: "xs", color: MUTED }),
  ],
});

/** Horizontal share bar: label + value on one line, a thin track with a brand-red fill under it. */
function bar(label: string, n: number, total: number): Box {
  const pct = total > 0 ? Math.max(3, Math.round((n / total) * 100)) : 0;
  return {
    type: "box",
    layout: "vertical",
    margin: "md",
    contents: [
      {
        type: "box",
        layout: "horizontal",
        contents: [
          text(label, { size: "sm", flex: 5 }),
          text(`${n} · ${total > 0 ? Math.round((n / total) * 100) : 0}%`, {
            size: "sm",
            color: MUTED,
            align: "end",
            flex: 3,
          }),
        ],
      },
      {
        type: "box",
        layout: "vertical",
        margin: "xs",
        height: "6px",
        cornerRadius: "3px",
        backgroundColor: RULE,
        contents: [
          {
            type: "box",
            layout: "vertical",
            width: `${pct}%`,
            height: "6px",
            cornerRadius: "3px",
            backgroundColor: BRAND,
            contents: [{ type: "filler" }],
          },
        ],
      },
    ],
  };
}

/** A white card on the cream body: icon + label header, then free content. */
function card(iconName: string, label: string, contents: Box[]): Box {
  return {
    type: "box",
    layout: "vertical",
    margin: "md",
    paddingAll: "14px",
    cornerRadius: "12px",
    backgroundColor: "#FFFFFF",
    contents: [
      {
        type: "box",
        layout: "baseline",
        spacing: "sm",
        contents: [icon(iconName), text(label, { size: "sm", weight: "bold", flex: 0 })],
      },
      ...contents,
    ],
  };
}

const kv = (label: string, value: string): Box => ({
  type: "box",
  layout: "horizontal",
  margin: "sm",
  contents: [
    text(label, { size: "sm", color: "#444444", flex: 5 }),
    text(value, { size: "sm", weight: "bold", align: "end", flex: 3 }),
  ],
});

export function flexDigest(d: DigestInfo, now: Date = new Date()): LineMessage {
  const date = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const views = d.views_24h ?? 0;
  const devices = d.devices ?? {};
  const devTotal = Object.values(devices).reduce((a, b) => a + b, 0);
  const devRows = DEVICE_LABEL.filter(([k]) => (devices[k] ?? 0) > 0).map(([k, label]) =>
    bar(label, devices[k], devTotal),
  );
  const topWorks = (d.top_works ?? []).map((w, i) =>
    kv(`${i + 1}. ${clip(w.title, 22)}${w.owner ? ` @${w.owner}` : ""}`, `${w.views} ครั้ง`),
  );
  const sources = d.sources ?? [];
  const srcTotal = sources.reduce((a, b) => a + b.n, 0);
  const conv = d.sessions_24h > 0 ? Math.round((d.new_members / d.sessions_24h) * 100) : 0;
  const works = d.new_works_list
    .slice(0, 4)
    .map((w) => kv(`• ${clip(w.title, 24)}`, w.owner ? `@${w.owner}` : ""));
  if (d.new_works > 4)
    works.push(text(`…และอีก ${d.new_works - 4} ชิ้น`, { size: "xs", color: MUTED, margin: "sm" }));

  const blocks: Box[] = [
    {
      type: "box",
      layout: "horizontal",
      spacing: "md",
      contents: [
        tile("ผู้เข้าชม (เซสชัน)", `${d.sessions_24h}`, deltaText(d.sessions_24h, d.sessions_prev)),
        tile("ยอดดูหน้า", `${views}`, deltaText(views, d.views_prev)),
      ],
    },
    card(
      "users",
      "ผู้เข้าชมแยกตามอุปกรณ์",
      devRows.length > 0
        ? devRows
        : [text("ยังไม่มีข้อมูล", { size: "sm", color: MUTED, margin: "sm" })],
    ),
  ];
  if (sources.length > 0)
    blocks.push(
      card(
        "chart",
        "คนเข้ามาจากไหน",
        sources.map((s) => bar(s.label, s.n, srcTotal)),
      ),
    );
  if (topWorks.length > 0) blocks.push(card("image", "ผลงานที่คนดูมากสุด", topWorks));
  blocks.push(
    card("user-plus", "สมาชิกและผลงาน", [
      kv("สมาชิกใหม่", `${d.new_members} คน`),
      kv("สมาชิกทั้งหมด", `${d.total_members} คน`),
      kv("สมัครต่อผู้เข้าชม", `${conv}%`),
      kv("ผลงานใหม่", `${d.new_works} ชิ้น`),
      ...works,
    ]),
    card("message", "ฟีดแบ็กและรายงาน", [
      kv("ฟีดแบ็กใหม่", `${d.feedback_24h}`),
      kv("ฟีดแบ็กค้างตอบ", `${d.feedback_open}`),
      kv("รายงานที่ค้างอยู่", `${d.reports_open}`),
    ]),
  );

  return flex(formatDigest(d, now), {
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      paddingAll: "18px",
      backgroundColor: INK,
      contents: [
        text("SAMECOR", { size: "xs", color: BRAND, weight: "bold" }),
        text("สรุปประจำวัน", { size: "xl", weight: "bold", color: "#FFFFFF", margin: "xs" }),
        text(`${date} · 24 ชม.ที่ผ่านมา`, { size: "xs", color: "#BDBDBD", margin: "xs" }),
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "14px",
      backgroundColor: CREAM,
      contents: blocks,
    },
    footer: {
      type: "box",
      layout: "vertical",
      paddingAll: "12px",
      backgroundColor: CREAM,
      contents: [
        {
          type: "button",
          style: "primary",
          height: "sm",
          color: INK,
          action: { type: "uri", label: "เปิดหน้าแอดมิน", uri: `${ADMIN_SITE}/admin` },
        },
      ],
    },
  });
}

export function flexMember(m: MemberInfo): LineMessage {
  const name = m.display_name || m.username || "(ไม่มีชื่อ)";
  const via = providerLabel(m.provider);
  const details = [`อีเมล: ${m.email ?? "-"}`, `สมัครด้วย ${via} · ${bkkTime(m.joined_at)}`];
  if (m.works > 0) details.push(`ลงผลงานแล้ว ${m.works} ชิ้น`);
  return flex(
    formatMember(m),
    bubble(
      "สมาชิกใหม่",
      null,
      [section("user-plus", m.username ? `@${m.username}` : "สมาชิก", name, details)],
      {
        label: m.username ? "ดูโปรไฟล์" : "เปิดหน้าแอดมิน",
        uri: m.username ? `${ADMIN_SITE}/${m.username}` : `${ADMIN_SITE}/admin`,
      },
    ),
  );
}

export function flexMembersBurst(members: MemberInfo[]): LineMessage {
  const lines = members
    .slice(0, 10)
    .map((m) => `• ${m.display_name || m.username || "(ไม่มีชื่อ)"} — ${m.email ?? "-"}`);
  if (members.length > 10) lines.push(`…และอีก ${members.length - 10} คน`);
  return flex(
    formatMembersBurst(members),
    bubble("สมาชิกใหม่", null, [section("users", "สมัครพร้อมกัน", `${members.length} คน`, lines)], {
      label: "เปิดหน้าแอดมิน",
      uri: `${ADMIN_SITE}/admin`,
    }),
  );
}

/** Bangkok clock fields of a Date. */
function bkkParts(d: Date): { h: number; m: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0") % 24;
  return { h: get("hour"), m: get("minute") };
}

const hhmm = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, "0")}:00`;

/**
 * Window of the 2-hour batch that fires at `now` (slots 08:00, 10:00 ... 00:00 Bangkok).
 * The 08:00 batch also carries the night, so it reads 00:00-08:00.
 */
export function batchWindow(now: Date): string {
  const end = bkkParts(now).h - (bkkParts(now).h % 2); // floor to an even hour
  const start = end === 8 ? 0 : end - 2;
  return `${hhmm(start)}–${hhmm(end)} น.`;
}

export function flexMembersBatch(members: MemberInfo[], now: Date = new Date()): LineMessage {
  const shown = members.slice(0, 15);
  const rows: Box[] = [];
  shown.forEach((m, i) => {
    if (i > 0) rows.push({ type: "separator", margin: "md", color: RULE });
    const t = bkkParts(new Date(m.joined_at));
    rows.push({
      type: "box",
      layout: "vertical",
      margin: i > 0 ? "md" : "lg",
      contents: [
        {
          type: "box",
          layout: "baseline",
          spacing: "sm",
          contents: [
            text(m.display_name || m.username || "(ไม่มีชื่อ)", {
              size: "md",
              weight: "bold",
              flex: 0,
            }),
            ...(m.username ? [text(`@${m.username}`, { size: "sm", color: MUTED, flex: 0 })] : []),
          ],
        },
        text(m.email ?? "-", { size: "sm", color: "#444444", margin: "xs" }),
        text(
          `${providerLabel(m.provider)} · สมัคร ${String(t.h).padStart(2, "0")}:${String(t.m).padStart(2, "0")} น.`,
          { size: "xs", color: MUTED, margin: "xs" },
        ),
      ],
    });
  });
  if (members.length > 15)
    rows.push(
      text(`…และอีก ${members.length - 15} คน`, { size: "xs", color: MUTED, margin: "md" }),
    );
  return flex(formatMembersBatch(members), {
    type: "bubble",
    size: "kilo",
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "20px",
      contents: [
        text("สมาชิกใหม่", { size: "lg", weight: "bold" }),
        text(`ช่วง ${batchWindow(now)}`, { size: "xs", color: MUTED, margin: "xs" }),
        rule(),
        {
          type: "box",
          layout: "baseline",
          spacing: "sm",
          margin: "lg",
          contents: [
            icon("user-plus"),
            text(`${members.length} คน`, { size: "xl", weight: "bold", flex: 0 }),
          ],
        },
        ...rows,
      ],
    },
    footer: {
      type: "box",
      layout: "vertical",
      paddingAll: "12px",
      contents: [
        {
          type: "button",
          style: "link",
          height: "sm",
          color: INK,
          action: { type: "uri", label: "เปิดหน้าแอดมิน", uri: `${ADMIN_SITE}/admin` },
        },
      ],
    },
  });
}

export function flexFeedback(f: FeedbackInfo): LineMessage {
  const kind = KIND_LABEL[f.kind ?? ""] ?? f.kind ?? "ฟีดแบ็ก";
  const stars = f.rating ? ` ${"★".repeat(Math.max(0, Math.min(5, f.rating)))}` : "";
  const msg = clip(f.message, 120);
  const meta = [
    f.username ? `โดย @${f.username}` : "",
    f.route ? `หน้า ${f.route}` : "",
    bkkTime(f.created_at),
  ]
    .filter(Boolean)
    .join(" · ");
  return flex(
    formatFeedback(f),
    bubble(
      "ฟีดแบ็กใหม่",
      f.ticket_number,
      [
        section("message", f.from_app ? "จากแอป" : "จากเว็บ", `${kind}${stars}`, [
          ...(msg ? [`"${msg}"`] : []),
          meta,
        ]),
      ],
      { label: "เปิดหน้าฟีดแบ็ก", uri: `${ADMIN_SITE}/admin/feedback` },
    ),
  );
}

export function flexReport(r: ReportInfo): LineMessage {
  const target = TARGET_LABEL[r.target_type ?? ""] ?? r.target_type ?? "เนื้อหา";
  const reason = REASON_LABEL[r.reason ?? ""] ?? r.reason ?? "-";
  const details = clip(r.details, 120);
  const meta = [r.reporter ? `รายงานโดย @${r.reporter}` : "", bkkTime(r.created_at)]
    .filter(Boolean)
    .join(" · ");
  return flex(
    formatReport(r),
    bubble(
      "มีรายงานใหม่",
      null,
      [
        section("flag", `${target}${r.target_owner ? ` ของ @${r.target_owner}` : ""}`, reason, [
          ...(details ? [`"${details}"`] : []),
          meta,
        ]),
      ],
      { label: "เปิดหน้ารายงาน", uri: `${ADMIN_SITE}/admin/reports` },
    ),
  );
}

export function flexEvent(e: EventInfo): LineMessage {
  const what = [EVENT_CATEGORY_LABEL[e.category ?? ""] ?? e.category, eventDates(e)]
    .filter(Boolean)
    .join(" · ");
  const meta = [
    clip(e.location_name, 60),
    e.organizer_name ? `ผู้จัด ${clip(e.organizer_name, 60)}` : "",
    [e.owner ? `@${e.owner}` : "", e.submitted_at ? bkkTime(e.submitted_at) : ""]
      .filter(Boolean)
      .join(" · "),
  ].filter(Boolean);
  return flex(
    formatEvent(e),
    bubble(
      e.resubmitted ? "Exhibition ส่งตรวจใหม่" : "Exhibition รอตรวจ",
      null,
      [section("image", clip(e.title, 60), what || "Exhibition", meta)],
      { label: "เปิดคิวตรวจ", uri: `${ADMIN_SITE}/admin/events` },
    ),
  );
}

/** Weekly trend report: 3–7 short lines, button to the full Google Doc. */
export function flexTrend(t: TrendInfo): LineMessage {
  const day = new Date(`${t.week_of}T00:00:00+07:00`);
  const week = Number.isNaN(day.getTime())
    ? t.week_of
    : `สัปดาห์ของ ${new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }).format(day)}`;
  const shown = t.summary.slice(0, 7);
  const lines: Box[] = shown.map((line, i) => ({
    type: "box",
    layout: "baseline",
    spacing: "sm",
    margin: i === 0 ? "lg" : "md",
    contents: [
      text("•", { size: "sm", color: BRAND, flex: 0 }),
      text(clip(line, 160), { size: "sm", color: "#333333" }),
    ],
  }));
  return flex(
    [`Trend Report · ${week}`, ...shown.map((l) => `• ${l}`)].join("\n"),
    bubble(clip(t.title, 60), week, lines, {
      label: "อ่านรายงานเต็ม (Google Docs)",
      uri: t.doc_url,
    }),
  );
}

function creatorInviteMode(c: CreatorInviteInfo): string {
  return c.submit_mode === "quick"
    ? "Quick submit (ลิงก์ผลงาน)"
    : `ฟอร์มเต็ม · ${c.project_count} โปรเจกต์`;
}

export function formatCreatorInvite(c: CreatorInviteInfo): string {
  return [
    `✉️ ครีเอเตอร์ที่เชิญส่งข้อมูลแล้ว — ${clip(c.display_name, 60)}`,
    [c.discipline, c.country, creatorInviteMode(c)].filter(Boolean).join(" · "),
    c.submitted_at ? bkkTime(c.submitted_at) : "",
    `${ADMIN_SITE}/admin/creator-invitations`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function flexCreatorInvite(c: CreatorInviteInfo): LineMessage {
  const meta = [
    [c.discipline, c.country].filter(Boolean).join(" · "),
    c.submitted_at ? bkkTime(c.submitted_at) : "",
  ].filter(Boolean);
  return flex(
    formatCreatorInvite(c),
    bubble(
      "ครีเอเตอร์ส่งข้อมูลแล้ว",
      null,
      [section("user-plus", clip(c.display_name, 60), creatorInviteMode(c), meta)],
      { label: "เปิดคำเชิญ", uri: `${ADMIN_SITE}/admin/creator-invitations` },
    ),
  );
}

// ---------------------------------------------------------------------------
// Support Us: sponsor messages, shop orders, donation pledges
// ---------------------------------------------------------------------------
export type SponsorInfo = {
  ref: string;
  company: string;
  contact: string;
  email: string;
  line_id: string | null;
  interest: string;
  budget: string;
  message: string | null;
  is_test: boolean;
  created_at: string;
};

export type ShopOrderInfo = {
  ref: string;
  items: { name?: string; variant?: string; qty?: number; unit_thb?: number }[] | null;
  item_count: number;
  total_thb: number;
  shipping_thb: number;
  buyer_name: string;
  buyer_phone: string;
  is_test: boolean;
  created_at: string;
};

export type DonationInfo = {
  ref: string;
  amount_thb: number;
  show_name: boolean;
  display_name: string | null;
  is_test: boolean;
  created_at: string;
};

const SPONSOR_INTEREST_LABEL: Record<string, string> = {
  platform: "Sponsor SAMECOR",
  first_connect: "FIRST CONNECT",
  in_kind: "ของรางวัล / สิ่งของ",
  invite_us: "ชวน SAMECOR ไปร่วมงาน",
  event: "Workshop · Exhibition · Open Call",
  unsure: "ยังไม่แน่ใจ",
};

const SPONSOR_BUDGET_LABEL: Record<string, string> = {
  undecided: "ยังไม่กำหนดงบ",
  under_5k: "ต่ำกว่า ฿5,000",
  "5k_10k": "฿5,000 – ฿10,000",
  "10k_30k": "฿10,000 – ฿30,000",
  over_30k: "มากกว่า ฿30,000",
  in_kind: "สนับสนุนเป็นสิ่งของ",
};

export const baht = (n: number): string => `฿${Math.round(n).toLocaleString("en-US")}`;
/** Rows sent from the site's test mode say so in the card title. */
const testTag = (isTest: boolean, title: string): string => (isTest ? `[ทดสอบ] ${title}` : title);
const SUPPORT_LINK = { label: "เปิดหน้า Support", uri: `${ADMIN_SITE}/support` };

export function formatSponsor(s: SponsorInfo): string {
  return [
    `${testTag(s.is_test, "Sponsor ทักมา")} · ${clip(s.company, 60)}`,
    `${clip(s.contact, 40)} · ${s.email}${s.line_id ? ` · LINE ${clip(s.line_id, 30)}` : ""}`,
    `${SPONSOR_INTEREST_LABEL[s.interest] ?? s.interest} · ${SPONSOR_BUDGET_LABEL[s.budget] ?? s.budget}`,
    clip(s.message, 200),
    `${s.ref} · ${bkkTime(s.created_at)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function flexSponsor(s: SponsorInfo): LineMessage {
  const details = [
    `${clip(s.contact, 40)} · ${s.email}`,
    s.line_id ? `LINE ${clip(s.line_id, 30)}` : "",
    SPONSOR_BUDGET_LABEL[s.budget] ?? s.budget,
    clip(s.message, 240),
    `${s.ref} · ${bkkTime(s.created_at)}`,
  ].filter(Boolean);
  return flex(
    formatSponsor(s),
    bubble(
      testTag(s.is_test, "Sponsor ทักมา"),
      SPONSOR_INTEREST_LABEL[s.interest] ?? s.interest,
      [section("handshake", "แบรนด์ / บริษัท", clip(s.company, 60), details)],
      // LINE buttons only open http(s), line: and tel: links, so no mailto here.
      { label: "เปิดหน้า Sponsor", uri: `${ADMIN_SITE}/support/partners` },
    ),
  );
}

function orderLines(o: ShopOrderInfo): string[] {
  return (o.items ?? []).slice(0, 8).map((it) => {
    const name = [clip(it.name, 40), clip(it.variant, 24)].filter(Boolean).join(" · ");
    return `${name} × ${it.qty ?? 1} · ${baht((it.unit_thb ?? 0) * (it.qty ?? 1))}`;
  });
}

export function formatShopOrder(o: ShopOrderInfo): string {
  return [
    `${testTag(o.is_test, "ออเดอร์ใหม่")} · ${baht(o.total_thb)}`,
    ...orderLines(o),
    `ค่าส่ง ${baht(o.shipping_thb)}`,
    `${clip(o.buyer_name, 40)} · ${clip(o.buyer_phone, 20)}`,
    `${o.ref} · ${bkkTime(o.created_at)}`,
  ].join("\n");
}

export function flexShopOrder(o: ShopOrderInfo): LineMessage {
  return flex(
    formatShopOrder(o),
    bubble(
      testTag(o.is_test, "ออเดอร์ใหม่"),
      `${o.ref} · ${bkkTime(o.created_at)}`,
      [
        section("bag", `${o.item_count} ชิ้น`, baht(o.total_thb), [
          ...orderLines(o),
          `ค่าส่ง ${baht(o.shipping_thb)}`,
          `${clip(o.buyer_name, 40)} · ${clip(o.buyer_phone, 20)}`,
        ]),
      ],
      { label: "เปิดร้าน", uri: `${ADMIN_SITE}/shop` },
    ),
  );
}

export function formatDonation(d: DonationInfo): string {
  const who = d.show_name && d.display_name ? clip(d.display_name, 40) : "ไม่ระบุชื่อ";
  return [
    `${testTag(d.is_test, "มีคนโดเนท")} · ${baht(d.amount_thb)}`,
    who,
    `${d.ref} · ${bkkTime(d.created_at)}`,
  ].join("\n");
}

export function flexDonation(d: DonationInfo): LineMessage {
  const who = d.show_name && d.display_name ? clip(d.display_name, 40) : "ไม่ระบุชื่อ";
  return flex(
    formatDonation(d),
    bubble(
      testTag(d.is_test, "มีคนโดเนท"),
      `${d.ref} · ${bkkTime(d.created_at)}`,
      [section("coffee", who, baht(d.amount_thb), ["รอยืนยันยอดโอน"])],
      SUPPORT_LINK,
    ),
  );
}

// ---------------------------------------------------------------------------
// Founding Projects: waitlist sign-ups
// ---------------------------------------------------------------------------
export type WaitlistInfo = {
  campaign: string;
  email: string;
  is_test: boolean;
  created_at: string;
  /** Real (non-test) sign-ups for this campaign so far. */
  total: number;
};

const FOUNDING_CAMPAIGN_LABEL: Record<string, string> = { picker: "Picker · The First 30" };

export function formatWaitlist(w: WaitlistInfo): string {
  return [
    `${testTag(w.is_test, "ลงชื่อ Waitlist")} · ${FOUNDING_CAMPAIGN_LABEL[w.campaign] ?? w.campaign}`,
    w.email,
    `รวม ${w.total} คน · ${bkkTime(w.created_at)}`,
  ].join("\n");
}

export function flexWaitlist(w: WaitlistInfo): LineMessage {
  return flex(
    formatWaitlist(w),
    bubble(
      testTag(w.is_test, "ลงชื่อ Waitlist"),
      FOUNDING_CAMPAIGN_LABEL[w.campaign] ?? w.campaign,
      [section("user-plus", clip(w.email, 60), `รวม ${w.total} คน`, [bkkTime(w.created_at)])],
      { label: "เปิดหน้าโครงการ", uri: `${ADMIN_SITE}/founding/${encodeURIComponent(w.campaign)}` },
    ),
  );
}

// ---------------------------------------------------------------------------
// "Stat จากเพจ": one card a day (09:00 Bangkok) for every partner page link (samecor.com/go/<slug>),
// the day before in full. Data: public.admin_line_page_stats() over product_events (landing = smart_link)
// and sign-ups tagged with user_metadata.signup_source. Owner asked 2026-12-17.
// ---------------------------------------------------------------------------

export type PageStat = {
  source: string;
  label: string | null;
  taps: number;
  people: number;
  signups: number;
  taps_prev?: number;
  devices?: Record<string, number>;
  taps_total: number;
  signups_total: number;
};

export type PageStatsInfo = { day: string; pages: PageStat[] };

const PAGE_DEVICE_LABEL: [string, string][] = [
  ["ios", "iPhone / iPad"],
  ["android", "Android"],
  ["web", "คอมพิวเตอร์"],
];

const MAX_PAGE_CARDS = 6;

function thaiDay(day: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${day}T12:00:00+07:00`));
}

const pageName = (p: PageStat) => p.label?.trim() || p.source;

export function formatPageStats(s: PageStatsInfo): string {
  const taps = s.pages.reduce((a, p) => a + p.taps, 0);
  const people = s.pages.reduce((a, p) => a + p.people, 0);
  const signups = s.pages.reduce((a, p) => a + p.signups, 0);
  const lines = [
    `Stat จากเพจ ${thaiDay(s.day)}: กด ${taps} ครั้ง · ${people} คน · สมัคร ${signups} คน`,
    ...s.pages
      .filter((p) => p.taps > 0 || p.signups > 0)
      .map((p) => `${pageName(p)}: กด ${p.taps} · ${p.people} คน · สมัคร ${p.signups}`),
  ];
  return lines.join("\n");
}

const smallTile = (
  label: string,
  value: string,
  sub: { text: string; color: string } | null,
): Box => ({
  type: "box",
  layout: "vertical",
  flex: 1,
  paddingAll: "10px",
  cornerRadius: "10px",
  backgroundColor: "#FFFFFF",
  contents: [
    text(label, { size: "xxs", color: MUTED }),
    text(value, { size: "xl", weight: "bold", margin: "xs" }),
    sub
      ? text(sub.text, { size: "xxs", color: sub.color, weight: "bold" })
      : text(" ", { size: "xxs" }),
  ],
});

function pageCard(p: PageStat, rank: number): Box {
  const devices = p.devices ?? {};
  const devTotal = PAGE_DEVICE_LABEL.reduce((a, [k]) => a + (devices[k] ?? 0), 0);
  const delta = deltaText(p.taps, p.taps_prev);
  const head: Box = {
    type: "box",
    layout: "horizontal",
    contents: [
      text(`${rank}. ${clip(pageName(p), 26)}`, { size: "md", weight: "bold", flex: 5 }),
      text(delta ? delta.text : " ", {
        size: "xs",
        color: delta?.color ?? MUTED,
        weight: "bold",
        align: "end",
        flex: 2,
      }),
    ],
  };
  const stats: Box = {
    type: "box",
    layout: "horizontal",
    margin: "md",
    contents: [
      ["กด", `${p.taps}`],
      ["คนไม่ซ้ำ", `${p.people}`],
      ["สมัคร", `${p.signups}`],
    ].map(([l, v]) => ({
      type: "box",
      layout: "vertical",
      flex: 1,
      contents: [
        text(l, { size: "xxs", color: MUTED }),
        text(v, { size: "lg", weight: "bold", color: l === "สมัคร" && p.signups > 0 ? UP : INK }),
      ],
    })),
  };
  const bars =
    devTotal > 0
      ? PAGE_DEVICE_LABEL.filter(([k]) => (devices[k] ?? 0) > 0).map(([k, l]) =>
          bar(l, devices[k], devTotal),
        )
      : [];
  return {
    type: "box",
    layout: "vertical",
    margin: "md",
    paddingAll: "14px",
    cornerRadius: "12px",
    backgroundColor: "#FFFFFF",
    contents: [
      head,
      stats,
      ...bars,
      text(`รวมตั้งแต่เริ่ม กด ${p.taps_total} ครั้ง · สมัคร ${p.signups_total} คน`, {
        size: "xxs",
        color: MUTED,
        margin: "md",
      }),
    ],
  };
}

export function flexPageStats(s: PageStatsInfo): LineMessage {
  const pages = [...s.pages].sort(
    (a, b) => b.taps - a.taps || b.signups - a.signups || b.taps_total - a.taps_total,
  );
  const active = pages.filter((p) => p.taps > 0 || p.signups > 0);
  const quiet = pages.filter((p) => p.taps === 0 && p.signups === 0);
  const taps = pages.reduce((a, p) => a + p.taps, 0);
  const tapsPrev = pages.reduce((a, p) => a + (p.taps_prev ?? 0), 0);
  const people = pages.reduce((a, p) => a + p.people, 0);
  const signups = pages.reduce((a, p) => a + p.signups, 0);
  const conv = people > 0 ? Math.round((signups / people) * 100) : 0;

  const blocks: Box[] = [
    {
      type: "box",
      layout: "horizontal",
      spacing: "sm",
      contents: [
        smallTile("กดทั้งหมด", `${taps}`, deltaText(taps, tapsPrev)),
        smallTile("คนไม่ซ้ำ", `${people}`, null),
        smallTile(
          "สมัครใหม่",
          `${signups}`,
          people > 0 ? { text: `${conv}% ของคนกด`, color: MUTED } : null,
        ),
      ],
    },
  ];
  active.slice(0, MAX_PAGE_CARDS).forEach((p, i) => blocks.push(pageCard(p, i + 1)));
  const rest = [...active.slice(MAX_PAGE_CARDS), ...quiet];
  if (active.length === 0)
    blocks.push(
      text("เมื่อวานยังไม่มีคนกดลิงก์จากเพจไหนเลย", {
        size: "sm",
        color: MUTED,
        margin: "lg",
        align: "center",
      }),
    );
  if (rest.length > 0)
    blocks.push(
      text(
        `${active.length > MAX_PAGE_CARDS ? "เพจอื่น" : "ไม่มีคนกดเมื่อวาน"}: ${rest.map((p) => `${clip(pageName(p), 18)} (${p.taps})`).join(", ")}`,
        { size: "xxs", color: MUTED, margin: "lg" },
      ),
    );

  return flex(formatPageStats({ ...s, pages }), {
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      paddingAll: "18px",
      backgroundColor: INK,
      contents: [
        text("SAMECOR", { size: "xs", color: BRAND, weight: "bold" }),
        text("Stat จากเพจ", { size: "xl", weight: "bold", color: "#FFFFFF", margin: "xs" }),
        text(`${thaiDay(s.day)} · ทั้งวัน · ${pages.length} เพจ`, {
          size: "xs",
          color: "#BDBDBD",
          margin: "xs",
        }),
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "14px",
      backgroundColor: CREAM,
      contents: blocks,
    },
  });
}

// ---------------------------------------------------------------------------
// Admin reports (owner asked 2026-12-19; Picker left out):
//   "morning"  one card at 09:00 Bangkok, replaces "สรุปประจำวัน" + "Stat จากเพจ" (public.admin_line_morning)
//   "weekly"   Mondays 09:01, the 7 days before (public.admin_line_weekly)
//   "monthly"  the 1st at 09:02, the whole previous month (public.admin_line_monthly)
// ---------------------------------------------------------------------------

const GOOD = UP;
const WARN = "#B26A00";

export type LoginCounts = Record<string, number>;

export type MorningInfo = {
  digest: DigestInfo;
  pages: PageStatsInfo;
  logins: LoginCounts;
  pending: {
    feedback: number;
    reports: number;
    invites: number;
    orders: number;
    sponsors: number;
    donations: number;
  };
  uptime: { url: string; up: boolean; since: string | null }[];
  /** Only while First Step entries are open (15 Jan – 25 Feb 2027, and the 26 Feb card); null otherwise. */
  first_step?: FirstStepInfo | null;
};

/** SAMECOR Creative First Step · Open Call 2027 (public.admin_line_first_step, owner 2026-12-21). */
export type FirstStepInfo = {
  opens: string;
  closes: string;
  day: number;
  days: number;
  days_left: number;
  /** Entries the card had not seen before (a tag added to an older work counts too). */
  new_works: number;
  /** People whose first entry is among the new ones. */
  new_people: number;
  total_works: number;
  total_people: number;
  /** New members since entries opened. */
  signups: number;
  /** The newest of the new entries, at most 8; older = an older work that only now got the tag. */
  works: { id: string; title: string | null; owner: string | null; older: boolean }[];
};

/** The First Step tab on Showcase. */
export const FIRST_STEP_URL = `${ADMIN_SITE}/?cat=firststep`;
const FIRST_STEP_LIST_MAX = 5;

export type RangePage = {
  source: string;
  label: string | null;
  taps: number;
  people: number;
  signups: number;
};
export type TopWork = { title: string; owner: string | null; views: number };
export type TopCreator = {
  name: string | null;
  username: string | null;
  views: number;
  works: number;
};

export type WeeklyInfo = {
  from: string;
  to: string;
  total_members: number;
  new_members: number;
  new_members_prev: number;
  logins: LoginCounts;
  active: number;
  active_prev: number;
  cohort: number;
  cohort_posted: number;
  new_works: number;
  pages: RangePage[];
  top_works: TopWork[];
  top_creators: TopCreator[];
};

export type MonthlyInfo = {
  month: string;
  total_members: number;
  total_members_prev: number;
  new_members: number;
  new_members_prev: number;
  logins: LoginCounts;
  active: number;
  active_prev: number;
  cohort: number;
  retained: number;
  new_works: number;
  orders: number;
  orders_thb: number;
  donations: number;
  donations_thb: number;
  sponsors: number;
  top_creators: TopCreator[];
};

/** Dates the owner must act on, shown in the monthly card while they are coming up (owner's own items). */
export const ADMIN_DEADLINES: { date: string; label: string }[] = [
  { date: "2027-02-01", label: "ประกาศสถานะผู้ค้าใน Play Console" },
  { date: "2027-06-01", label: "สร้างรหัสลับ Apple ใหม่ (หมดราวกลาง มิ.ย.)" },
];

const LOGIN_ORDER = ["google", "apple", "line", "facebook", "email"];

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
const thb = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;

function thaiDate(day: string, month: "short" | "long" = "short", year = false): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month,
    ...(year ? { year: "numeric" } : {}),
  }).format(new Date(`${day}T12:00:00+07:00`));
}

function thaiMonth(month: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-15T12:00:00+07:00`));
}

function reportHeader(title: string, sub: string): Box {
  return {
    type: "box",
    layout: "vertical",
    paddingAll: "18px",
    backgroundColor: INK,
    contents: [
      text("SAMECOR", { size: "xs", color: BRAND, weight: "bold" }),
      text(title, { size: "xl", weight: "bold", color: "#FFFFFF", margin: "xs" }),
      text(sub, { size: "xs", color: "#BDBDBD", margin: "xs" }),
    ],
  };
}

type Link = { label: string; uri: string };

function reportBubble(
  altText: string,
  header: Box,
  blocks: Box[],
  link?: Link | Link[],
): LineMessage {
  const links = link ? (Array.isArray(link) ? link : [link]) : [];
  const contents: Box = {
    type: "bubble",
    size: "mega",
    header,
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "14px",
      backgroundColor: CREAM,
      contents: blocks,
    },
  };
  if (links.length > 0)
    contents.footer = {
      type: "box",
      layout: "vertical",
      spacing: "sm",
      paddingAll: "12px",
      backgroundColor: CREAM,
      contents: links.map((l, i) => ({
        type: "button",
        style: i === 0 ? "primary" : "secondary",
        height: "sm",
        ...(i === 0 ? { color: INK } : {}),
        action: { type: "uri", ...l },
      })),
    };
  return flex(altText, contents);
}

const tiles = (items: Box[]): Box => ({
  type: "box",
  layout: "horizontal",
  spacing: "sm",
  contents: items,
});

const muted = (t: string, o: Box = {}): Box =>
  text(t, { size: "sm", color: MUTED, margin: "sm", ...o });

function loginBars(logins: LoginCounts, empty: string): Box[] {
  const keys = [...LOGIN_ORDER, ...Object.keys(logins).filter((k) => !LOGIN_ORDER.includes(k))];
  const total = keys.reduce((a, k) => a + (logins[k] ?? 0), 0);
  if (total === 0) return [muted(empty)];
  return keys
    .filter((k) => (logins[k] ?? 0) > 0)
    .map((k) => bar(providerLabel(k), logins[k], total));
}

/** Small table: name | กด | คน | สมัคร, one row per partner page. */
function pageTable(rows: { name: string; taps: number; people: number; signups: number }[]): Box[] {
  const cell = (t: string, o: Box = {}): Box =>
    text(t, { size: "xs", align: "end", flex: 2, ...o });
  const head: Box = {
    type: "box",
    layout: "horizontal",
    margin: "md",
    contents: [
      text("เพจ", { size: "xxs", color: MUTED, flex: 5 }),
      cell("กด", { size: "xxs", color: MUTED }),
      cell("คน", { size: "xxs", color: MUTED }),
      cell("สมัคร", { size: "xxs", color: MUTED }),
    ],
  };
  return [
    head,
    ...rows.map((r) => ({
      type: "box",
      layout: "horizontal",
      margin: "sm",
      contents: [
        text(clip(r.name, 20), { size: "sm", flex: 5 }),
        cell(`${r.taps}`, { size: "sm" }),
        cell(`${r.people}`, { size: "sm" }),
        cell(`${r.signups}`, { size: "sm", weight: "bold", color: r.signups > 0 ? GOOD : INK }),
      ],
    })),
  ];
}

const workRows = (works: TopWork[]): Box[] =>
  works.map((w, i) =>
    kv(
      `${i + 1}. ${clip(w.title, 22)}${w.owner ? ` @${clip(w.owner, 14)}` : ""}`,
      `${w.views} ครั้ง`,
    ),
  );

const creatorRows = (cs: TopCreator[]): Box[] =>
  cs.map((c, i) =>
    kv(
      `${i + 1}. ${clip(c.name || c.username || "(ไม่มีชื่อ)", 24)}`,
      `${c.views} ครั้ง · ${c.works} ชิ้น`,
    ),
  );

function siteStatus(uptime: MorningInfo["uptime"], now: Date): Box {
  if (uptime.length === 0) return muted("ยังไม่มีข้อมูลสถานะเว็บ", { size: "xs" });
  return {
    type: "box",
    layout: "vertical",
    contents: uptime.map((u) => {
      const host = u.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
      const recent = u.since ? now.getTime() - Date.parse(u.since) < 24 * 3600_000 : false;
      const when = u.since ? bkkTime(u.since) : "";
      const [color, words] = !u.up
        ? [BRAND, `${host} ล่มอยู่ ตั้งแต่ ${when}`]
        : recent
          ? [WARN, `${host} กลับมาใช้ได้เมื่อ ${when} (มีช่วงล่มใน 24 ชม.)`]
          : [GOOD, `${host} ปกติ ต่อเนื่องตั้งแต่ ${when}`];
      return {
        type: "box",
        layout: "baseline",
        spacing: "sm",
        margin: "sm",
        contents: [
          text("●", { size: "xs", color, flex: 0 }),
          text(words, { size: "xs", color: "#444444" }),
        ],
      };
    }),
  };
}

const PENDING_LABEL: [keyof MorningInfo["pending"], string][] = [
  ["orders", "ออเดอร์ร้านที่ยังไม่ตอบ"],
  ["invites", "ใบสมัครครีเอเตอร์รอตรวจ"],
  ["reports", "รายงานเนื้อหาที่ค้างอยู่"],
  ["sponsors", "สปอนเซอร์ที่ยังไม่ตอบ"],
  ["donations", "เงินสนับสนุนรอยืนยันว่าได้รับ"],
  ["feedback", "ฟีดแบ็กที่ยังไม่ได้อ่าน"],
];

/** One new entry: title and owner, tapping it opens the work. */
function firstStepRow(w: FirstStepInfo["works"][number], i: number): Box {
  const title = clip(w.title?.trim() || "(ไม่มีชื่อ)", 26);
  return {
    type: "box",
    layout: "vertical",
    margin: "sm",
    action: { type: "uri", label: "เปิดผลงาน", uri: `${ADMIN_SITE}/showcase/${w.id}` },
    contents: [
      text(`${i + 1}. ${title}`, { size: "sm", color: INK }),
      text(
        [
          w.owner ? `@${clip(w.owner, 18)}` : "ไม่มีชื่อผู้ใช้",
          w.older ? "งานเก่า เพิ่งติดแท็ก" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        { size: "xxs", color: w.older ? WARN : MUTED },
      ),
    ],
  };
}

/** First Step part of the morning card: what came in since the card before, totals, and the new works to look over. */
export function firstStepCard(f: FirstStepInfo): Box {
  const shown = f.works.slice(0, FIRST_STEP_LIST_MAX);
  const more = f.new_works - shown.length;
  const when =
    f.days_left > 0 ? `วันที่ ${f.day}/${f.days} · เหลือ ${f.days_left} วัน` : "ปิดรับแล้ว";
  return card("image", `First Step · ${when}`, [
    kv("ผลงานใหม่ตั้งแต่การ์ดเมื่อวาน", `${f.new_works} ชิ้น`),
    ...(f.new_people > 0 ? [kv("คนส่งครั้งแรก", `${f.new_people} คน`)] : []),
    kv(`รวมตั้งแต่ ${thaiDate(f.opens)}`, `${f.total_works} ชิ้น · ${f.total_people} คน`),
    kv("สมาชิกใหม่ช่วงเปิดรับ", `${f.signups} คน`),
    ...(shown.length > 0
      ? [
          muted("ผลงานใหม่ แตะเพื่อเปิดดูว่าผิดกติกาไหม", { size: "xxs", margin: "md" }),
          ...shown.map(firstStepRow),
          ...(more > 0
            ? [muted(`และอีก ${more} ชิ้น ดูได้ในแท็บ First Step`, { size: "xxs" })]
            : []),
        ]
      : [muted("ไม่มีผลงานใหม่ตั้งแต่การ์ดเมื่อวาน", { size: "xs" })]),
  ]);
}

export function formatMorning(m: MorningInfo, now: Date = new Date()): string {
  const d = m.digest;
  const taps = m.pages.pages.reduce((a, p) => a + p.taps, 0);
  const signups = m.pages.pages.reduce((a, p) => a + p.signups, 0);
  const date = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
  }).format(now);
  const fs = m.first_step
    ? ` · First Step ใหม่ ${m.first_step.new_works} รวม ${m.first_step.total_works}`
    : "";
  return `สรุปเช้า ${date}: สมาชิกใหม่ ${d.new_members} คน · ผู้เข้าชม ${d.sessions_24h} · ลิงก์เพจ กด ${taps} สมัคร ${signups}${fs}`;
}

export function flexMorning(m: MorningInfo, now: Date = new Date()): LineMessage {
  const d = m.digest;
  const views = d.views_24h ?? 0;
  const date = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);

  const blocks: Box[] = [
    tiles([
      smallTile("สมาชิกใหม่", `${d.new_members}`, {
        text: `รวม ${d.total_members} คน`,
        color: MUTED,
      }),
      smallTile("ผู้เข้าชม", `${d.sessions_24h}`, deltaText(d.sessions_24h, d.sessions_prev)),
      smallTile("ยอดดูหน้า", `${views}`, deltaText(views, d.views_prev)),
    ]),
    ...(m.first_step ? [firstStepCard(m.first_step)] : []),
    card(
      "user-plus",
      "คนใหม่เข้าทางไหน",
      loginBars(m.logins, "24 ชม.ที่ผ่านมายังไม่มีคนสมัครใหม่"),
    ),
  ];

  const pages = [...(m.pages.pages ?? [])].sort((a, b) => b.taps - a.taps || b.signups - a.signups);
  if (pages.length > 0) {
    const taps = pages.reduce((a, p) => a + p.taps, 0);
    const tapsPrev = pages.reduce((a, p) => a + (p.taps_prev ?? 0), 0);
    const delta = deltaText(taps, tapsPrev);
    blocks.push(
      card("flag", `ลิงก์โปรโมต · ${thaiDate(m.pages.day)}`, [
        ...pageTable(pages.slice(0, 6).map((p) => ({ name: pageName(p), ...p }))),
        muted(
          `รวม กด ${taps} ครั้ง${delta ? ` (${delta.text} จากวันก่อน)` : ""} · ตั้งแต่เริ่ม สมัคร ${pages.reduce((a, p) => a + p.signups_total, 0)} คน`,
          { size: "xxs", margin: "md" },
        ),
      ]),
    );
  }

  const sources = d.sources ?? [];
  const srcTotal = sources.reduce((a, s) => a + s.n, 0);
  const devices = d.devices ?? {};
  const devTotal = Object.values(devices).reduce((a, b) => a + b, 0);
  const devLine = DEVICE_LABEL.filter(([k]) => (devices[k] ?? 0) > 0)
    .map(([k, l]) => `${l} ${pct(devices[k], devTotal)}%`)
    .join(" · ");
  if (srcTotal > 0 || devTotal > 0)
    blocks.push(
      card("chart", "คนเข้ามาจากไหน", [
        ...sources.map((s) => bar(s.label, s.n, srcTotal)),
        ...(devLine ? [muted(devLine, { size: "xxs", margin: "md" })] : []),
      ]),
    );

  const top = (d.top_works ?? []).slice(0, 3);
  blocks.push(
    card("image", "ผลงาน", [
      kv("ผลงานใหม่ 24 ชม.", `${d.new_works} ชิ้น`),
      ...(top.length > 0
        ? [muted("คนดูมากสุด", { size: "xxs", margin: "md" }), ...workRows(top)]
        : []),
    ]),
  );

  const waiting = PENDING_LABEL.filter(([k]) => (m.pending?.[k] ?? 0) > 0);
  blocks.push(
    card(
      "message",
      "รอคุณจัดการ",
      waiting.length > 0
        ? waiting.map(([k, l]) => kv(l, `${m.pending[k]}`))
        : [text("ไม่มีเรื่องค้าง", { size: "sm", color: GOOD, weight: "bold", margin: "sm" })],
    ),
  );
  blocks.push({
    type: "box",
    layout: "vertical",
    margin: "lg",
    paddingStart: "4px",
    contents: [siteStatus(m.uptime ?? [], now)],
  });

  return reportBubble(
    formatMorning(m, now),
    reportHeader("สรุปเช้า", `${date} · 24 ชม.ที่ผ่านมา`),
    blocks,
    [
      { label: "เปิดหน้าแอดมิน", uri: `${ADMIN_SITE}/admin` },
      ...(m.first_step ? [{ label: "ดูผลงาน First Step ทั้งหมด", uri: FIRST_STEP_URL }] : []),
    ],
  );
}

export function formatWeekly(w: WeeklyInfo): string {
  return `สรุปสัปดาห์ ${thaiDate(w.from)} – ${thaiDate(w.to)}: สมาชิกใหม่ ${w.new_members} คน · คนใช้งาน ${w.active} คน · ผลงานใหม่ ${w.new_works} ชิ้น`;
}

export function flexWeekly(w: WeeklyInfo): LineMessage {
  const blocks: Box[] = [
    tiles([
      smallTile(
        "สมาชิกใหม่",
        `${w.new_members}`,
        deltaText(w.new_members, w.new_members_prev, "เท่าสัปดาห์ก่อน"),
      ),
      smallTile(
        "คนใช้งานจริง",
        `${w.active}`,
        deltaText(w.active, w.active_prev, "เท่าสัปดาห์ก่อน"),
      ),
      smallTile("ผลงานใหม่", `${w.new_works}`, null),
    ]),
    card("user-plus", "คนใหม่เข้าทางไหน", loginBars(w.logins, "สัปดาห์นี้ยังไม่มีคนสมัครใหม่")),
  ];

  const pages = (w.pages ?? []).filter((p) => p.taps > 0 || p.signups > 0);
  if (pages.length > 0) {
    const best = [...pages].sort((a, b) => b.signups - a.signups || b.taps - a.taps)[0];
    blocks.push(
      card("flag", "เพจไหนพาคนมาสมัครจริง", [
        ...pageTable(pages.slice(0, 6).map((p) => ({ name: p.label?.trim() || p.source, ...p }))),
        muted(
          best.signups > 0
            ? `${clip(best.label?.trim() || best.source, 20)} พาคนมาสมัครมากสุด ${best.signups} คน (${pct(best.signups, best.people)}% ของคนที่กด)`
            : "สัปดาห์นี้ยังไม่มีใครสมัครจากลิงก์เพจ",
          { size: "xxs", margin: "md" },
        ),
      ]),
    );
  }

  blocks.push(
    card("chart", "คนใหม่เริ่มใช้ไหม", [
      w.cohort > 0
        ? text(
            `คนที่สมัครสัปดาห์ก่อน ${w.cohort} คน ลงผลงานชิ้นแรกภายใน 7 วัน ${w.cohort_posted} คน`,
            { size: "sm", margin: "sm" },
          )
        : muted("สัปดาห์ก่อนยังไม่มีคนสมัครใหม่ให้ติดตาม"),
      ...(w.cohort > 0
        ? [
            text(`${pct(w.cohort_posted, w.cohort)}%`, {
              size: "xxl",
              weight: "bold",
              color: w.cohort_posted > 0 ? GOOD : INK,
            }),
          ]
        : []),
    ]),
  );
  if ((w.top_works ?? []).length > 0)
    blocks.push(card("image", "ผลงานที่คนดูมากสุด", workRows(w.top_works.slice(0, 5))));
  if ((w.top_creators ?? []).length > 0)
    blocks.push(card("users", "ครีเอเตอร์เด่น", creatorRows(w.top_creators.slice(0, 3))));
  blocks.push(
    muted(`สมาชิกทั้งหมด ${w.total_members} คน`, { size: "xs", margin: "lg", align: "center" }),
  );

  return reportBubble(
    formatWeekly(w),
    reportHeader("สรุปรายสัปดาห์", `${thaiDate(w.from)} – ${thaiDate(w.to, "short", true)}`),
    blocks,
    { label: "เปิดหน้าแอดมิน", uri: `${ADMIN_SITE}/admin` },
  );
}

export function upcomingDeadlines(
  now: Date,
  withinDays = 150,
): { label: string; date: string; days: number }[] {
  return ADMIN_DEADLINES.map((d) => ({
    ...d,
    days: Math.ceil((Date.parse(`${d.date}T00:00:00+07:00`) - now.getTime()) / 86_400_000),
  })).filter((d) => d.days >= 0 && d.days <= withinDays);
}

export function formatMonthly(m: MonthlyInfo): string {
  return `สรุปเดือน${thaiMonth(m.month)}: สมาชิกทั้งหมด ${m.total_members} คน (ใหม่ ${m.new_members}) · คนใช้งาน ${m.active} คน · รายได้ ${thb(m.orders_thb + m.donations_thb)}`;
}

export function flexMonthly(m: MonthlyInfo, now: Date = new Date()): LineMessage {
  const growth = deltaText(m.total_members, m.total_members_prev, "เท่าเดือนก่อน");
  const blocks: Box[] = [
    tiles([
      smallTile("สมาชิกทั้งหมด", `${m.total_members}`, growth),
      smallTile(
        "สมาชิกใหม่",
        `${m.new_members}`,
        deltaText(m.new_members, m.new_members_prev, "เท่าเดือนก่อน"),
      ),
      smallTile("คนใช้งาน", `${m.active}`, deltaText(m.active, m.active_prev, "เท่าเดือนก่อน")),
    ]),
    card("users", "คนยังอยู่ไหม", [
      m.cohort > 0
        ? text(`สมัครเดือนก่อน ${m.cohort} คน กลับมาใช้เดือนนี้ ${m.retained} คน`, {
            size: "sm",
            margin: "sm",
          })
        : muted("เดือนก่อนยังไม่มีคนสมัครใหม่ให้ติดตาม"),
      ...(m.cohort > 0
        ? [
            text(`${pct(m.retained, m.cohort)}%`, {
              size: "xxl",
              weight: "bold",
              color: m.retained > 0 ? GOOD : INK,
            }),
          ]
        : []),
    ]),
    card("user-plus", "คนใหม่เข้าทางไหน", loginBars(m.logins, "เดือนนี้ยังไม่มีคนสมัครใหม่")),
    card("bag", "รายได้", [
      kv(`ออเดอร์ร้าน ${m.orders} รายการ`, thb(m.orders_thb)),
      kv(`เงินสนับสนุน ${m.donations} ครั้ง`, thb(m.donations_thb)),
      kv("สปอนเซอร์ติดต่อมา", `${m.sponsors} ราย`),
      {
        type: "box",
        layout: "horizontal",
        margin: "md",
        contents: [
          text("รวม", { size: "sm", weight: "bold", flex: 5 }),
          text(thb(m.orders_thb + m.donations_thb), {
            size: "md",
            weight: "bold",
            align: "end",
            flex: 3,
          }),
        ],
      },
    ]),
    card("image", `ผลงานใหม่ ${m.new_works} ชิ้น`, [
      ...((m.top_creators ?? []).length > 0
        ? [
            muted("ครีเอเตอร์ที่คนดูมากสุด", { size: "xxs" }),
            ...creatorRows(m.top_creators.slice(0, 3)),
          ]
        : [muted("ยังไม่มีข้อมูลคนดูผลงาน")]),
    ]),
  ];
  const soon = upcomingDeadlines(now);
  if (soon.length > 0)
    blocks.push(
      card(
        "coffee",
        "วันสำคัญที่ใกล้ถึง",
        soon.map((d) => kv(clip(d.label, 44), `${thaiDate(d.date)} · อีก ${d.days} วัน`)),
      ),
    );

  return reportBubble(formatMonthly(m), reportHeader("สรุปรายเดือน", thaiMonth(m.month)), blocks, {
    label: "เปิดหน้าแอดมิน",
    uri: `${ADMIN_SITE}/admin`,
  });
}

// ---------------------------------------------------------------------------
// Sponsor e-mail replies (owner 2026-12-21): plain text, no card. Only the brand and the subject go to LINE,
// never the body of the e-mail. One message lists every reply that came in since the last one.
// ---------------------------------------------------------------------------
export type MailReplyInfo = {
  brand: string;
  subject: string;
  reply_kind: "reply" | "auto" | "bounce" | string;
  received_at: string | null;
};

const MAIL_REPLY_TAG: Record<string, string> = {
  auto: " (ตอบอัตโนมัติ)",
  bounce: " (ส่งไม่ถึง)",
};

export function formatMailReplies(input: MailReplyInfo[]): string {
  const rows = [...input].sort((a, b) => (a.received_at ?? "").localeCompare(b.received_at ?? ""));
  const real = rows.filter((r) => r.reply_kind !== "auto" && r.reply_kind !== "bounce").length;
  const head =
    rows.length === 1
      ? real === 1
        ? `📩 ${clip(rows[0].brand, 60)} ตอบเมลสปอนเซอร์ First Step แล้ว`
        : `📩 มีเมลกลับมาจาก ${clip(rows[0].brand, 60)}${MAIL_REPLY_TAG[rows[0].reply_kind] ?? ""}`
      : `📩 มีเมลกลับมาจากแบรนด์สปอนเซอร์ ${rows.length} ฉบับ`;
  const lines = rows.map((r) => {
    const when = r.received_at ? ` · ${bkkTime(r.received_at)}` : "";
    return `• ${clip(r.brand, 60)}${MAIL_REPLY_TAG[r.reply_kind] ?? ""}: ${clip(r.subject, 120)}${when}`;
  });
  return [head, ...lines, "เปิดอ่านใน Gmail info@samecor.com"].join("\n");
}

export function textMailReplies(rows: MailReplyInfo[]): LineMessage {
  return { type: "text", text: formatMailReplies(rows).slice(0, 4900) };
}
