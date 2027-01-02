import { L, LANG } from "./i18n";

/**
 * Small looping pictures on the two future-feature cards (owner 2026-12-31: "กราฟิกวนลูปให้เห็นภาพฟีเจอร์").
 * Plain SVG with CSS keyframes in survey.css (.dm-*). With reduced motion each shows its end state, still.
 * Names, prices and pictures are made up for the demo.
 */
const INK = "#2a2a2a";
const RED = "#e8432f";
const SOFT = "#fde3df";
const RED_D = "#c62f1d";
const GREY = "#8a8d8f";

const heart = (x: number, y: number, s: number, fill: string, cls = "") =>
  `<path class="${cls}" transform="translate(${x} ${y}) scale(${s})" d="M0 9C-6-.5-13-3-13-9.5A6.6 6.6 0 010-12a6.6 6.6 0 0113 2.5C13-3 6-.5 0 9z" fill="${fill}"/>`;
const lock = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})" fill="none" stroke="${GREY}" stroke-width="1.6"><rect x="-4.5" y="-1" width="9" height="7" rx="1.5" fill="${GREY}" stroke="none"/><path d="M-2.8-1v-2a2.8 2.8 0 015.6 0v2"/></g>`;
const person = (cx: number, cy: number, r: number, skin: string, hair: string, id: string) =>
  `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><circle cx="${cx}" cy="${cy}" r="${r}" fill="${SOFT}"/><g clip-path="url(#${id})"><circle cx="${cx}" cy="${cy + r * 1.05}" r="${r * 0.72}" fill="${INK}"/><circle cx="${cx}" cy="${cy - r * 0.08}" r="${r * 0.42}" fill="${skin}"/><path d="M${cx - r * 0.44} ${cy - r * 0.08}a${r * 0.44} ${r * 0.44} 0 01${r * 0.88} 0z" fill="${hair}"/></g>`;

const PERKS = () => (LANG === "en" ? ["New first", "Behind", "Discount"] : ["งานใหม่ก่อน", "เบื้องหลัง", "ส่วนลดร้าน"]);

export const FAN_DEMO = () => `<svg class="dm dm-fan" viewBox="0 0 320 200" role="img" aria-label="${L("ภาพตัวอย่าง: กดสมัครแฟนคลับศิลปินเดือนละ 20 บาท แล้วได้สิทธิ์พิเศษ", "Example: join an artist's fan club for ฿20 a month and unlock perks")}"><defs><clipPath id="dmf-c"><rect x="0" y="0" width="320" height="200" rx="16"/></clipPath></defs><g clip-path="url(#dmf-c)"><rect width="320" height="200" fill="#f6efe6"/><rect x="12" y="12" width="296" height="176" rx="14" fill="#fff"/>${person(44, 46, 20, "#e0a983", "#3a2a22", "dmf-av")}<text x="74" y="43" class="dm-name">Mali Studio</text><text x="74" y="62" class="dm-sub dm-c1">${L("128 คนเป็นแฟนคลับ", "128 fans")}</text><text x="74" y="62" class="dm-sub dm-c2">${L("129 คนเป็นแฟนคลับ", "129 fans")}</text>${PERKS().map((p, i) => {
  const x = 24 + i * 92;
  return `<g><rect x="${x}" y="82" width="84" height="34" rx="10" fill="#f3f3f3"/>${lock(x + 13, 98)}<text x="${x + 50}" y="104" class="dm-perk" fill="${GREY}">${p}</text></g><g class="dm-un dm-u${i + 1}"><rect x="${x}" y="82" width="84" height="34" rx="10" fill="${SOFT}"/>${heart(x + 13, 99, 0.42, RED)}<text x="${x + 50}" y="104" class="dm-perk" fill="#c62f1d">${p}</text></g>`;
}).join("")}<g><rect x="24" y="132" width="272" height="40" rx="20" fill="${RED}"/><text x="160" y="157" class="dm-btn">${L("สมัครแฟนคลับ ฿20 / เดือน", "Join fan club ฿20 / month")}</text></g><g class="dm-on"><rect x="24" y="132" width="272" height="40" rx="20" fill="${INK}"/><text x="160" y="157" class="dm-btn">${L("เป็นแฟนคลับแล้ว", "You're a fan")}</text>${heart(232, 151, 0.55, RED)}</g>${heart(250, 132, 0.7, RED, "dm-f dm-f1")}${heart(266, 132, 0.5, RED, "dm-f dm-f2")}${heart(238, 132, 0.45, RED, "dm-f dm-f3")}<circle cx="160" cy="152" r="16" class="dm-tap dm-tapf"/></g></svg>`;

/** Gift pictures by price, also used on the "ส่งครั้งละประมาณเท่าไหร่" choices. */
export const GIFT_ICON: Record<string, string> = {
  coffee: `<circle r="13" fill="#f6efe6"/><path d="M-6-3h10v6a5 5 0 01-10 0z" fill="${RED}"/><path d="M4-1.5h1.5a2 2 0 010 4H4" fill="none" stroke="${RED}" stroke-width="1.8"/><path d="M-3-8c-1 1.5 1 2.5 0 4M1-8c-1 1.5 1 2.5 0 4" fill="none" stroke="${GREY}" stroke-width="1.3" stroke-linecap="round"/>`,
  snack: `<circle r="13" fill="#f6efe6"/><circle r="7.5" fill="#e9b26a"/><circle r="6.3" fill="#f39a8c"/><circle r="2.4" fill="#f6efe6"/><path d="M-3.5-3.2l1 .6M2.6-4l.8 1M4 1.5l-1 .6M-4.5 1.8l1-.2M-.5 4.4l.4-1" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`,
  flower: `<circle r="13" fill="#f6efe6"/><g fill="${RED}"><circle cx="0" cy="-4.6" r="3.4"/><circle cx="4.4" cy="-1.4" r="3.4"/><circle cx="2.7" cy="3.8" r="3.4"/><circle cx="-2.7" cy="3.8" r="3.4"/><circle cx="-4.4" cy="-1.4" r="3.4"/></g><circle r="2.6" fill="#f2b632"/>`,
  big: `<circle r="13" fill="#f6efe6"/><rect x="-6.5" y="-2.5" width="13" height="9" rx="1.5" fill="${RED}"/><rect x="-7.5" y="-5.5" width="15" height="4" rx="1" fill="${RED_D}"/><path d="M0-5.5v12" stroke="#f2b632" stroke-width="2"/><path d="M0-5.5c-2-4-6-3-4.5 0M0-5.5c2-4 6-3 4.5 0" fill="none" stroke="#f2b632" stroke-width="1.6"/>`,
};
const giftIcon = (k: string, x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${GIFT_ICON[k]}</g>`;

const CHIPS = [
  ["coffee", "฿20"],
  ["snack", "฿50"],
  ["flower", "฿100"],
  ["big", "฿200+"],
];

export const GIFT_DEMO = () => `<svg class="dm dm-gift" viewBox="0 0 320 200" role="img" aria-label="${L("ภาพตัวอย่าง: กดส่งของขวัญใต้ผลงาน เลือกได้ 4 แบบ กาแฟ 20 บาท ขนม 50 บาท ดอกไม้ 100 บาท ของขวัญใหญ่ 200 บาทขึ้นไป แล้วศิลปินได้รับ", "Example: send a gift under a work: coffee ฿20, snack ฿50, flowers ฿100 or a big gift ฿200 and up, and the artist gets it")}"><defs><clipPath id="dmg-c"><rect x="0" y="0" width="320" height="200" rx="16"/></clipPath></defs><g clip-path="url(#dmg-c)"><rect width="320" height="200" fill="#f6efe6"/><rect x="12" y="12" width="296" height="176" rx="14" fill="#fff"/><rect x="24" y="24" width="124" height="152" rx="10" fill="#efe3d3"/><circle cx="86" cy="86" r="30" fill="${RED}"/><rect x="58" y="122" width="56" height="10" rx="2" fill="${INK}"/><rect x="70" y="138" width="32" height="6" rx="2" fill="#d9c7b0"/>${person(178, 42, 15, "#c98b62", INK, "dmg-av")}<text x="200" y="40" class="dm-name">Kai Draws</text><text x="200" y="57" class="dm-sub">${L("ภาพชุดฤดูฝน", "Rainy season series")}</text><g class="dm-gift-ty"><rect x="164" y="70" width="132" height="30" rx="15" fill="${SOFT}"/><text x="230" y="90" class="dm-ty">${L("ขอบคุณที่ซัพพอร์ตนะ", "Thank you!")}</text></g><rect x="164" y="138" width="132" height="34" rx="17" fill="${INK}"/><g transform="translate(186 155)" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"><rect x="-7" y="-3" width="14" height="10" rx="1.5"/><path d="M-8-3h16v-3h-16zM0-6v13M0-6c-2-4-6-3-5 0M0-6c2-4 6-3 5 0"/></g><text x="238" y="160" class="dm-btn">${L("ส่งของขวัญ", "Send a gift")}</text><g class="dm-sheet"><rect x="12" y="104" width="296" height="96" rx="16" fill="#fff" stroke="#eee"/><text x="28" y="125" class="dm-sub" style="font-weight:600;fill:${INK}">${L("เลือกของขวัญให้ Kai Draws", "Pick a gift for Kai Draws")}</text>${CHIPS.map(([k, label], i) => {
  const x = 24 + i * 69;
  const pick = i === 0 ? `<rect x="${x}" y="134" width="64" height="50" rx="12" fill="${SOFT}" stroke="${RED}" stroke-width="2" class="dm-pick"/>` : "";
  return `<rect x="${x}" y="134" width="64" height="50" rx="12" fill="#f3f3f3"/>${pick}${giftIcon(k, x + 32, 151, 1)}<text x="${x + 32}" y="179" class="dm-chip">${label}</text>`;
}).join("")}</g><g class="dm-fly">${giftIcon("coffee", 56, 151, 1)}</g><circle cx="230" cy="155" r="16" class="dm-tap dm-tg1"/><circle cx="56" cy="155" r="16" class="dm-tap dm-tg2"/></g></svg>`;

/**
 * The job board idea (owner 2027-01-02): a still picture of the feed, after the Dec 15 mockup (job-feed).
 * Two columns of job cards with a cover, the kind of job, the pay and how long the post stays open.
 * Studios, jobs and pay are made up; "closes in N days" is relative, so the picture never looks out of date.
 */
type DemoJob = { x: number; y: number; h: number; cover: string; kind: [string, string]; title: string[]; pay: string; meta: string; hot?: string };
export const JOBS_DEMO = () => {
  const W = 142;
  const jobs: DemoJob[] = [
    {
      x: 12, y: 84, h: 92,
      cover: `<rect width="${W}" height="92" fill="${INK}"/><text x="12" y="44" class="dm-word" fill="#f2f2f0">Graphic</text><text x="12" y="66" class="dm-word" fill="#f2f2f0">Designer</text>`,
      kind: [L("งานประจำ", "Full-time"), "#2f6fdb"],
      title: [L("Graphic Designer", "Graphic Designer"), L("ประจำทีมแบรนด์", "for a brand team")],
      pay: L("฿25,000–32,000/เดือน", "฿25,000–32,000/mo"),
      meta: L("Baan Roast · อีก 12 วัน", "Baan Roast · 12 days left"),
    },
    {
      x: 166, y: 84, h: 74,
      cover: `<rect width="${W}" height="74" fill="#fff1c9"/><circle cx="48" cy="34" r="24" fill="#f29a1f"/><circle cx="92" cy="44" r="18" fill="${INK}"/>`,
      kind: [L("ฟรีแลนซ์", "Freelance"), "#f29a1f"],
      title: [L("วาดสติกเกอร์ LINE", "LINE stickers"), L("ตัวละครร้าน 8 ตัว", "8 shop characters")],
      pay: "฿4,000",
      meta: L("Nok Noi Toys · พรุ่งนี้", "Nok Noi Toys · closes tomorrow"),
      hot: L("ด่วน", "Urgent"),
    },
    {
      x: 166, y: 236, h: 84,
      cover: `<rect width="${W}" height="84" fill="#dde6f4"/><circle cx="71" cy="38" r="26" fill="#2f6fdb"/><rect x="43" y="70" width="56" height="5" rx="2.5" fill="${INK}"/>`,
      kind: [L("พาร์ทไทม์", "Part-time"), "#8a5cd6"],
      title: [L("Motion Designer", "Motion Designer"), L("คลิปโซเชียลสั้น", "short social clips")],
      pay: L("฿250/ชม.", "฿250/hr"),
      meta: L("Sanam Films · อีก 3 วัน", "Sanam Films · 3 days left"),
    },
    {
      x: 12, y: 254, h: 70,
      cover: `<rect width="${W}" height="70" fill="#e4ebe3"/><text x="12" y="44" class="dm-word" fill="#2e5b3c">UI/UX</text><text x="12" y="63" class="dm-word" fill="#2e5b3c">Intern</text>`,
      kind: [L("ฝึกงาน", "Internship"), "#3c9a5f"],
      title: [L("ฝึกงาน UI/UX 3 เดือน", "UI/UX internship"), ""],
      pay: L("฿9,000/เดือน", "฿9,000/mo"),
      meta: "",
    },
  ];
  const chips = [L("ทั้งหมด", "All"), L("งานประจำ", "Full-time"), L("พาร์ทไทม์", "Part-time"), L("ฟรีแลนซ์", "Freelance"), L("ฝึกงาน", "Intern")];
  let cx = 12;
  const chipRow = chips
    .map((c, i) => {
      const w = Math.max(44, c.length * (LANG === "en" ? 6.4 : 7.2) + 20);
      const g = `<rect x="${cx}" y="50" width="${w}" height="24" rx="12" fill="${i ? "#fff" : INK}"/><text x="${cx + w / 2}" y="66" class="dm-chip" style="fill:${i ? INK : "#fff"}">${c}</text>`;
      cx += w + 6;
      return g;
    })
    .join("");
  const card = (j: DemoJob, i: number) =>
    `<g transform="translate(${j.x} ${j.y})"><clipPath id="dmj-${i}"><rect width="${W}" height="${j.h}" rx="10"/></clipPath><g clip-path="url(#dmj-${i})">${j.cover}</g><rect x="8" y="8" width="${j.kind[0].length * (LANG === "en" ? 5.6 : 6.2) + 22}" height="18" rx="9" fill="#fff"/><circle cx="17" cy="17" r="3.5" fill="${j.kind[1]}"/><text x="25" y="21" class="dm-badge">${j.kind[0]}</text>${
      j.hot ? `<rect x="${W - 42}" y="8" width="34" height="18" rx="9" fill="${RED}"/><text x="${W - 25}" y="21" class="dm-badge" style="fill:#fff" text-anchor="middle">${j.hot}</text>` : ""
    }<text x="2" y="${j.h + 17}" class="dm-jt">${j.title[0]}</text>${j.title[1] ? `<text x="2" y="${j.h + 32}" class="dm-sub" style="font-size:10.5px">${j.title[1]}</text>` : ""}<text x="2" y="${j.h + (j.title[1] ? 50 : 34)}" class="dm-jp">${j.pay}</text>${j.meta ? `<text x="2" y="${j.h + (j.title[1] ? 65 : 49)}" class="dm-sub" style="font-size:10.5px">${j.meta}</text>` : ""}</g>`;
  return `<svg class="dm dm-jobs" viewBox="0 0 320 360" role="img" aria-label="${L(
    "ภาพตัวอย่าง: ฟีดบอร์ดหางาน การ์ดงานสองคอลัมน์ มีประเภทงาน ค่าจ้าง และเวลาที่ยังเปิดรับ",
    "Example: the job board feed, two columns of job cards with the kind of job, the pay and how long each stays open",
  )}"><defs><clipPath id="dmj-c"><rect width="320" height="360" rx="16"/></clipPath></defs><g clip-path="url(#dmj-c)"><rect width="320" height="360" fill="#f2f2f0"/><text x="14" y="34" class="dm-h">${L("หางาน", "Jobs")}</text><text x="306" y="34" class="dm-sub" text-anchor="end">${L("10 งานที่เปิดรับ", "10 open jobs")}</text>${chipRow}${jobs.map(card).join("")}</g></svg>`;
};
