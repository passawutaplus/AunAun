/**
 * The community survey at /survey (owner 2026-12-31): sections, questions and choices.
 * Answers are stored under each question's id, so keep ids as they are once answers come in.
 */
export type Shot = { pc?: string; phones: string[]; note?: string };
export type Question = {
  id: string;
  q: string;
  hint?: string;
  /** Small "*" line under a text box (owner 2027-01-01: say who can read it). */
  note?: string;
  t: "one" | "many" | "text" | "email" | "img" | "info";
  o?: string[];
  req?: boolean;
  /** Most choices that can be ticked. */
  max?: number;
  /** A box to type a choice of one's own. */
  other?: boolean;
  /** A last choice where a number is typed. */
  num?: { unit: string; placeholder: string };
  /** Only for people who may sell. */
  seller?: boolean;
  /** Hidden when another answer is one of these. */
  hideIf?: { id: string; values: string[] };
  /** Not required when another answer is one of these. */
  optionalIf?: { id: string; values: string[] };
  /** A small label over the question: whose side it asks about. */
  side?: string;
  /** A looping picture on an info card (demo.ts). */
  demo?: "fan" | "gift" | "jobs";
  /** A big line under the heading of an info card (the job board slogan, owner 2027-01-02). */
  slogan?: string;
  /** A small line under an info card's picture, e.g. that it is a sample. */
  note2?: string;
  /** A gift picture beside a choice (key in demo.ts GIFT_ICON). */
  pics?: Record<string, string>;
  /** Choices that stand alone: ticking one clears the rest, ticking another clears it. */
  only?: string[];
};
export type Section = { name: string; icon: IconName; desc: string; shot?: Shot; qs: Question[] };
export type IconName = "you" | "showcase" | "creators" | "events" | "market" | "chat" | "future" | "idea";

/** Three plain answers for "would you use this" (owner 2027-01-01: "สนใจ ดูก่อน ไม่สนใจ ก็พอ"). */
/** Typed answers are read by the SAMECOR team only, never shown in the public results (owner 2027-01-01). */
export const PRIVATE_NOTE = "ข้อความนี้ส่งถึงทีม SAMECOR โดยตรง คนอื่นไม่เห็น";
export const INTEREST = ["สนใจ", "ขอดูก่อน", "ไม่สนใจ"];
export const NOT_SELLING = INTEREST[2];
export const BUYER = "คนชอบดูและซื้องานศิลปะ";
export const NOT_IN_FIELD = "ทั่วไป";
export const OWN_NUMBER = "อื่นๆ ใส่ตัวเลขเอง";

const SELL = [
  "งานต้นฉบับ 1 of 1",
  "ภาพพิมพ์ โปสเตอร์ การ์ด สติกเกอร์",
  "อาร์ตทอย เซรามิก งานปั้น",
  "เสื้อผ้า เครื่องประดับ",
  "หนังสือ ซีน",
  "งานจ้างตามสั่ง (คอมมิชชัน)",
  "ไฟล์ดิจิทัล 3D เทมเพลต",
  "คลาสหรือเวิร์กช็อป",
];
/** Price and budget ranges, kept short (owner 2027-01-01: fewer choices). */
export const PRICE_RANGES = ["ต่ำกว่า ฿500", "฿500–1,999", "฿2,000–9,999", "฿10,000 ขึ้นไป"];
/** One set of ranges for every fee question, so the answers line up (AI review 2026-12-31). */
export const FEE_OK = ["ไม่เกิน 5%", "6–10%", "11–15%", "16–20%", "21–30%", "ไม่แน่ใจ"];
export const FEE_MAX = ["เกิน 10%", "เกิน 15%", "เกิน 20%", "เกิน 30%", "กี่ % ก็ขาย ถ้าขายได้จริง", "ไม่แน่ใจ"];
/** Top of each FEE_OK range and the line of each FEE_MAX answer, to catch answers that disagree. */
export const FEE_OK_TOP: Record<string, number> = { "ไม่เกิน 5%": 5, "6–10%": 10, "11–15%": 15, "16–20%": 20, "21–30%": 30 };
export const FEE_MAX_LINE: Record<string, number> = { "เกิน 10%": 10, "เกิน 15%": 15, "เกิน 20%": 20, "เกิน 30%": 30 };
export const FAN_YES = INTEREST;
export const GIFT_YES = INTEREST;
export const NO_ART = "ไม่ได้ทำงานศิลปะเอง";
export const OPEN_YES = [...INTEREST, NO_ART];
/** Job board (owner 2027-01-02, asked 2 Jan): who it is for. Asked only of people who answered after that. */
export const JOB_IN = ["หางาน", "หาคนทำงาน", "ทั้งสองอย่าง", "ไม่สนใจ"];
const FAN_SIDE = "ฝั่งคนสนับสนุน";
const ART_SIDE = "ฝั่งศิลปิน";
const SELL_SIDE = "ฝั่งคนขาย";
const BUY_SIDE = "ฝั่งคนซื้อ";

export const SECTIONS: Section[] = [
  {
    name: "About You",
    icon: "you",
    desc: "รู้จักคุณสักนิด",
    qs: [
      { id: "role", q: "ตอนนี้คุณเป็น", t: "one", req: true, o: ["นักเรียน นักศึกษา", "ฟรีแลนซ์", "ศิลปินอาชีพ", "ทำงานประจำสายออกแบบหรือศิลปะ", "เจ้าของสตูดิโอหรือแบรนด์", "ครู อาจารย์ศิลปะ", "ทำงานศิลปะเป็นงานอดิเรก", BUYER] },
      { id: "field", q: "สายงานของคุณ", hint: "เลือกได้สูงสุด 3 ข้อ", t: "many", max: 3, req: true, other: true, optionalIf: { id: "role", values: [BUYER] }, o: ["จิตรกรรม ภาพวาด ภาพประกอบ", "กราฟิกดีไซน์", "ภาพถ่าย", "ปั้น เซรามิก อาร์ตทอย", "งานผ้า เครื่องประดับ", "ออกแบบผลิตภัณฑ์", "สถาปนิก ออกแบบภายใน", "ดิจิทัล 3D โมชัน", "สอนศิลปะ เวิร์กช็อป", NOT_IN_FIELD], only: [NOT_IN_FIELD] },
      { id: "use", q: "คุณใช้ SAMECOR แค่ไหนแล้ว", t: "one", req: true, o: ["ยังไม่เคยเข้า", "เคยเข้าไปดู", "มีบัญชีแล้ว", "ลงผลงานแล้ว"] },
    ],
  },
  {
    name: "Marketplace",
    icon: "market",
    desc: "ซื้อขายงานตรงจากศิลปิน มาในปี 2027",
    shot: { phones: ["market1", "market2", "market3"], note: "ภาพตัวอย่างดีไซน์ ยังไม่เปิดใช้จริง" },
    qs: [
      { id: "mk_in", side: SELL_SIDE, q: "สนใจเปิดร้านขายงานบน SAMECOR ไหม", t: "one", req: true, hideIf: { id: "role", values: [BUYER] }, o: INTEREST },
      { id: "mk_sell", side: SELL_SIDE, q: "ประเภทงานที่คุณอยากลงขาย", hint: "เลือกได้หลายข้อ", t: "many", other: true, seller: true, o: SELL },
      { id: "mk_price", side: SELL_SIDE, q: "ช่วงราคางานของคุณ", hint: "เลือกได้หลายข้อ ถ้าขายหลายแบบ", t: "many", seller: true, o: [...PRICE_RANGES, "ยังไม่เคยตั้งราคา"], only: ["ยังไม่เคยตั้งราคา"] },
      { id: "mk_now", side: SELL_SIDE, q: "ตอนนี้คุณขายงานที่ไหนบ้าง", hint: "เลือกได้หลายข้อ", t: "many", other: true, seller: true, o: ["Instagram หรือ Facebook", "LINE", "Shopee Lazada หรือ Etsy", "ตลาดนัด อีเวนต์ แกลเลอรี", "เว็บของตัวเอง", "ยังไม่เคยขาย"], only: ["ยังไม่เคยขาย"] },
      { id: "mk_need", side: SELL_SIDE, q: "อะไรสำคัญที่สุดกับร้านของคุณ", hint: "เลือกได้สูงสุด 3 ข้อ", t: "many", other: true, max: 3, seller: true, o: ["ค่าธรรมเนียมต่ำ", "ได้เงินเร็วและปลอดภัย", "มีคนเห็นร้านเยอะ", "ระบบส่งของและประกันของเสียหาย", "ใบเสร็จและช่วยเรื่องภาษี", "ใบรับรองงานแท้", "ระบบรับงานจ้าง มัดจำ แก้งาน"] },
      { id: "mk_now_fee", side: SELL_SIDE, q: "ที่ที่ขายอยู่ตอนนี้ โดนหักค่าธรรมเนียมราวกี่ % ของราคาขาย", hint: "ถ้าขายหลายที่ ตอบที่ขายเยอะสุด", t: "one", seller: true, hideIf: { id: "mk_now", values: ["ยังไม่เคยขาย"] }, o: ["ไม่โดนหัก", "ไม่เกิน 10%", "11–20%", "21–30%", "มากกว่า 30%", "ไม่แน่ใจ"] },
      { id: "mk_fee_ok", side: SELL_SIDE, q: "ถ้า SAMECOR หัก % จากชิ้นที่ขายได้ หักได้ไม่เกินเท่าไหร่ที่คุณสบายใจ", hint: "รวมค่ารับเงินผ่านบัตรหรือ QR แล้ว", t: "one", req: true, seller: true, o: FEE_OK, num: { unit: "%", placeholder: "เช่น 12" } },
      { id: "mk_fee_max", side: SELL_SIDE, q: "ถ้าหักเกินกี่ % คุณจะไม่ขายบน SAMECOR", hint: "ข้อนี้ควรเท่ากับหรือสูงกว่าข้อก่อนหน้า", t: "one", seller: true, o: FEE_MAX },
      { id: "mk_buy", side: BUY_SIDE, q: "ประเภทงานที่คุณมองหาซื้อ", hint: "เลือกได้หลายข้อ ข้ามได้ถ้ายังไม่คิดจะซื้อ", t: "many", other: true, o: SELL },
      { id: "mk_budget", side: BUY_SIDE, q: "ถ้าซื้องานศิลปะ 1 ชิ้น คุณตั้งงบไว้ราวเท่าไร", t: "one", o: [...PRICE_RANGES, "ยังไม่คิดจะซื้อ"] },
      { id: "mk_buy_need", side: BUY_SIDE, q: "ตอนซื้องานศิลปะ อะไรสำคัญกับคุณ", hint: "เลือกได้สูงสุด 3 ข้อ", t: "many", other: true, max: 3, hideIf: { id: "mk_budget", values: ["ยังไม่คิดจะซื้อ"] }, o: ["ซื้อตรงจากศิลปิน", "ใบรับรองงานแท้", "แพ็กและส่งอย่างปลอดภัย", "คุยกับศิลปินก่อนซื้อ", "ผ่อนจ่ายหรือคืนได้", "รีวิวและประวัติศิลปิน"] },
    ],
  },
  {
    name: "Showcase",
    icon: "showcase",
    desc: "ลงผลงานให้คนเห็น",
    shot: { pc: "showcase-pc", phones: ["showcase"] },
    qs: [
      { id: "sc_want", q: "ถ้าลงผลงานบน SAMECOR อยากได้อะไรมากที่สุด", hint: "เลือกได้สูงสุด 3 ข้อ", t: "many", other: true, max: 3, hideIf: { id: "role", values: [BUYER] }, o: ["มีคนเห็นงานมากขึ้น", "ได้คอมเมนต์และฟีดแบ็ก", "ได้งานจ้างหรือลูกค้า", "ใช้เป็นพอร์ตสมัครงานหรือฝึกงาน", "ได้เพื่อนสายเดียวกัน"] },
      { id: "sc_add", q: "อยากให้ Showcase มีอะไรเพิ่ม", hint: "เลือกได้หลายข้อ", t: "many", other: true, o: ["จัดผลงานเป็นคอลเลกชัน", "ลงวิดีโอและขั้นตอนการทำงาน", "ค้นงานตามสายและสไตล์", "ใส่ขนาด เทคนิค ปีที่ทำ", "กันคนเอางานไปก๊อป"] },
    ],
  },
  {
    name: "Creators",
    icon: "creators",
    desc: "ค้นหาและติดตามครีเอเตอร์",
    shot: { pc: "creators-pc", phones: ["creators"] },
    qs: [
      { id: "cr_look", q: "ถ้าจะจ้างครีเอเตอร์ คุณดูอะไรก่อน", hint: "เลือกได้สูงสุด 3 ข้อ", t: "many", other: true, max: 3, o: ["ผลงานและสไตล์", "ราคา", "รีวิว", "ว่างรับงานและเวลาส่งงาน", "อยู่จังหวัดไหน"] },
      { id: "cr_add", q: "อยากให้หน้าโปรไฟล์ครีเอเตอร์มีอะไร", hint: "เลือกได้หลายข้อ", t: "many", other: true, o: ["ตารางราคาและปุ่มขอใบเสนอราคา", "สถานะรับงาน", "CV ออนไลน์", "ลิงก์โซเชียล", "รีวิวจากลูกค้า"] },
    ],
  },
  {
    name: "Events",
    icon: "events",
    desc: "ประกวด นิทรรศการ เวิร์กช็อป",
    shot: { pc: "events-pc", phones: ["events"] },
    qs: [
      { id: "ev_kind", q: "อีเวนต์แบบไหนที่อยากเห็น", hint: "เลือกได้หลายข้อ", t: "many", other: true, o: ["ประกวด Open Call", "เวิร์กช็อปและทอล์ก", "นิทรรศการ", "ตลาดนัดศิลปะ", "โจทย์จากแบรนด์", "งานนักศึกษาและติวพอร์ต"] },
      { id: "ev_news", q: "อยากรู้ข่าวอีเวนต์ทางไหน", hint: "เลือกได้หลายข้อ", t: "many", other: true, o: ["แจ้งเตือนในแอป", "LINE", "อีเมล", "Facebook หรือ Instagram", "TikTok"] },
    ],
  },
  {
    name: "Community",
    icon: "chat",
    desc: "แชตและคุยกันในคอมมูนิตี้",
    shot: { pc: "chat-pc", phones: ["chat"] },
    qs: [
      { id: "ch_use", q: "คุณอยากใช้แชตใน SAMECOR ทำอะไร", hint: "เลือกได้หลายข้อ", t: "many", other: true, o: ["คุยกับลูกค้า", "คุยกับเพื่อน", "ห้องกลุ่มตามสายงาน", "ถามตอบเรื่องงาน", "ใช้ LINE หรือ IG อยู่แล้ว ไม่ต้องมีก็ได้"], only: ["ใช้ LINE หรือ IG อยู่แล้ว ไม่ต้องมีก็ได้"] },
      { id: "ch_add", q: "อยากให้แชตมีอะไรเพิ่ม", hint: "เลือกได้หลายข้อ", t: "many", other: true, o: ["ส่งใบเสนอราคาในแชต", "ส่งไฟล์งาน", "ปักหมุดข้อความ", "แจ้งเตือนที่ไม่รบกวน", "ส่งรูปและสติกเกอร์"] },
    ],
  },
  {
    name: "Future Features",
    icon: "future",
    desc: "ไอเดียช่วยสนับสนุนศิลปิน คุณคิดยังไง",
    qs: [
      { id: "fan_info", q: "แฟนคลับรายเดือน", t: "info", demo: "fan", hint: "สมัครเป็นแฟนคลับของศิลปินที่ชอบ เริ่มเดือนละ ฿20 คล้ายเป็นสมาชิกช่อง YouTube ยกเลิกได้ทุกเมื่อ ศิลปินได้รายได้ต่อเนื่อง แฟนคลับได้สิทธิ์พิเศษตามที่ศิลปินกำหนด" },
      { id: "fan_like", side: FAN_SIDE, q: "ถ้ามีฟีเจอร์นี้ คุณอยากเป็นแฟนคลับศิลปินที่ชอบไหม", t: "one", req: true, o: FAN_YES },
      { id: "fan_price", side: FAN_SIDE, q: "ถ้าสมัคร จ่ายได้เดือนละเท่าไหร่ต่อศิลปิน 1 คน", t: "one", hideIf: { id: "fan_like", values: [INTEREST[2]] }, o: ["฿20", "฿39", "฿59", "฿99", "฿199 ขึ้นไป"], num: { unit: "บาท", placeholder: "เช่น 49" } },
      { id: "fan_perk", side: FAN_SIDE, q: "อยากได้อะไรตอบแทนจากการเป็นแฟนคลับ", hint: "เลือกได้สูงสุด 3 ข้อ", t: "many", max: 3, other: true, hideIf: { id: "fan_like", values: [INTEREST[2]] }, o: ["ดูงานใหม่ก่อนใคร", "สิทธิ์ซื้องานก่อนใคร", "เบื้องหลังและสอนวาด", "ไฟล์พิเศษ วอลเปเปอร์", "ป้ายแฟนคลับและชื่อในเครดิต", "ห้องแชตแฟนคลับ"] },
      { id: "gift_info", q: "ส่งของขวัญให้ศิลปิน", t: "info", demo: "gift", hint: "ส่งเงินเล็กๆ เป็นของขวัญให้ศิลปินเป็นครั้งๆ ใต้ผลงานที่ชอบ เช่น เลี้ยงกาแฟ ฿20 ภาพกาแฟ ขนม ดอกไม้ เป็นแค่ป้ายบอกราคา ไม่ต้องสมัครรายเดือน" },
      { id: "gift_like", side: FAN_SIDE, q: "ถ้ามีฟีเจอร์นี้ คุณอยากส่งของขวัญให้ศิลปินไหม", t: "one", req: true, o: GIFT_YES },
      { id: "gift_amt", side: FAN_SIDE, q: "ส่งครั้งละประมาณเท่าไหร่", t: "one", hideIf: { id: "gift_like", values: [INTEREST[2]] }, o: ["กาแฟ ฿20", "ขนม ฿50", "ดอกไม้ ฿100", "ของขวัญชิ้นใหญ่ ฿200 ขึ้นไป"], pics: { "กาแฟ ฿20": "coffee", "ขนม ฿50": "snack", "ดอกไม้ ฿100": "flower", "ของขวัญชิ้นใหญ่ ฿200 ขึ้นไป": "big" }, num: { unit: "บาท", placeholder: "เช่น 30" } },
      { id: "fan_open", side: ART_SIDE, q: "ถ้าคุณทำงานศิลปะ อยากเปิดรับแฟนคลับรายเดือนไหม", t: "one", req: true, hideIf: { id: "role", values: [BUYER] }, o: OPEN_YES },
      { id: "gift_open", side: ART_SIDE, q: "ถ้าคุณทำงานศิลปะ อยากเปิดรับของขวัญจากคนดูไหม", t: "one", req: true, hideIf: { id: "role", values: [BUYER] }, o: OPEN_YES },
      { id: "future_how", q: "ถ้ามีสองฟีเจอร์นี้ อยากให้เป็นยังไง", hint: "ไม่บังคับ", t: "text", note: PRIVATE_NOTE },
      { id: "jb_info", q: "บอร์ดหางานสายศิลปะและออกแบบ", t: "info", demo: "jobs", slogan: "งานที่ดี ดึงดูดคนที่ใช่", hint: "รวมงานประจำ พาร์ทไทม์ ฟรีแลนซ์ และฝึกงาน ของสายศิลปะและออกแบบไว้ในที่เดียว", note2: "ภาพตัวอย่างดีไซน์ ยังไม่เปิดใช้จริง" },
      { id: "jb_in", q: "ถ้า SAMECOR มีบอร์ดหางานสายศิลปะและออกแบบ คุณสนใจไหม", t: "one", req: true, o: JOB_IN },
      { id: "jb_type", q: "งานแบบไหนที่คุณสนใจ", hint: "เลือกได้หลายข้อ ถ้าหาคนทำงาน เลือกแบบที่อยากลงประกาศ", t: "many", hideIf: { id: "jb_in", values: [JOB_IN[3]] }, o: ["งานประจำ", "พาร์ทไทม์", "ฟรีแลนซ์หรือโปรเจกต์", "ฝึกงาน"] },
      { id: "jb_need", side: "ฝั่งคนหางาน", q: "อะไรสำคัญที่สุดในประกาศงาน", hint: "เลือกได้หลายข้อ", t: "many", other: true, hideIf: { id: "jb_in", values: [JOB_IN[1], JOB_IN[3]] }, o: ["บอกเงินชัดเจน", "ผู้จ้างยืนยันตัวตน", "งานผ่านการคัดแล้ว", "สมัครด้วยโปรไฟล์ที่มีผลงานและ CV", "คุยกับผู้จ้างก่อนสมัครได้", "งานตรงสาย"] },
      { id: "jb_pay", side: "ฝั่งคนจ้าง", q: "ถ้าลงประกาศฟรี คุณจะจ่ายเพิ่มให้คนเห็นประกาศมากขึ้นไหม", t: "one", hideIf: { id: "jb_in", values: [JOB_IN[0], JOB_IN[3]] }, o: ["จ่าย", "ขอดูก่อน", "ไม่จ่าย"] },
    ],
  },
  {
    name: "Feedback",
    icon: "idea",
    desc: "ไอเดียของคุณอาจเป็นฟีเจอร์ต่อไป",
    qs: [
      { id: "more", q: "ข้อเสนอแนะถึง SAMECOR", hint: "ไม่บังคับ", t: "text", note: PRIVATE_NOTE },
      { id: "pics", q: "แนบรูปประกอบ", hint: "ไม่บังคับ ได้สูงสุด 3 รูป ทีมงาน SAMECOR เท่านั้นที่เห็น อย่าใส่ข้อมูลส่วนตัวในรูป", t: "img" },
      { id: "mail", q: "อีเมล ถ้าอยากให้แจ้งตอน Marketplace เปิด", hint: "ไม่บังคับ ใช้แจ้งตอน Marketplace ของ SAMECOR เปิดเท่านั้น ขอลบได้ที่ info@samecor.com", t: "email" },
    ],
  },
];

export const GOAL = 500;
export const MINUTES = "ราว 4–5 นาที";
