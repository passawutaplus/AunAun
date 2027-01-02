/**
 * Words of the "how SAMECOR looks after your work" popup on New Work (redesign/worksafety).
 * In the longer lines `[…]` stays on one line, `{flag}` and `{shield}` are the icons.
 * Each line says only what the site does today; change the words when the system changes.
 */
import { tr, type Dict, type Vars } from "@/lib/i18n";

export const WS = {
  about: { th: "SAMECOR ดูแลผลงานของคุณยังไง", en: "How SAMECOR looks after your work", zh: "SAMECOR 如何保护你的作品" },
  close: { th: "ปิด", en: "Close", zh: "关闭" },
  back: { th: "ก่อนหน้า", en: "Back", zh: "上一页" },
  next: { th: "Next", en: "Next", zh: "下一页" },
  gotIt: { th: "Got it", en: "Got it", zh: "知道了" },
  slideOf: { th: "{i} จาก {n}", en: "{i} of {n}", zh: "第 {i} 页，共 {n} 页" },
  you: { th: "ชื่อของคุณ", en: "your name", zh: "你的名字" },

  ownA: { th: "Your work", en: "Your work", zh: "作品始终" },
  ownB: { th: "stays yours.", en: "stays yours.", zh: "属于你。" },
  ownP: {
    th: "ลงแล้วผลงานยังเป็นของคุณ SAMECOR ขอสิทธิ์แค่เก็บ แสดง และแนะนำผลงานบนแพลตฟอร์ม",
    en: "It is still yours after you post it. SAMECOR only asks to store, show and recommend it on the platform.",
    zh: "发布后作品仍归你所有。SAMECOR 只在平台内保存、展示和推荐它。",
  },

  saveA: { th: "No save button", en: "No save button", zh: "作品上" },
  saveB: { th: "on your work.", en: "on your work.", zh: "没有保存按钮。" },
  saveP: {
    th: "คลิกขวา ลากภาพ หรือกดค้าง ก็ไม่มีเมนูเซฟภาพขึ้นมา",
    en: "Right-click, drag, or press and hold: no save menu comes up.",
    zh: "右键、拖动或长按，都不会出现保存图片的菜单。",
  },
  saveOpen: { th: "เปิดภาพ", en: "Open image", zh: "打开图片" },
  saveSave: { th: "เซฟภาพ", en: "Save image", zh: "保存图片" },

  copyA: { th: "We check for copies", en: "We check for copies", zh: "我们会检查抄袭" },
  copyB: { th: "on SAMECOR.", en: "on SAMECOR.", zh: "仅限 SAMECOR。" },
  copyP: {
    th: "ถ้ามีคนลงภาพที่คล้ายผลงานของคุณมากๆ [ระบบจะแจ้ง][ทีมงาน]ให้เข้าไปตรวจ",
    en: "If someone posts a picture very close to yours, the system alerts our team to check it.",
    zh: "如果有人发布与你的作品非常相似的图片，系统会通知团队检查。",
  },
  copyNote: { th: "เทียบกับผลงานบน SAMECOR เท่านั้น", en: "Compared with works on SAMECOR only", zh: "仅与 SAMECOR 上的作品比对" },
  copyYours: { th: "งานของคุณ", en: "Your work", zh: "你的作品" },
  copyNew: { th: "ภาพที่เพิ่งลง", en: "Just posted", zh: "刚发布的图片" },
  copySent: { th: "ส่งให้ทีมงานตรวจ", en: "Sent to our team", zh: "已交团队检查" },

  repA: { th: "Spot a copy?", en: "Spot a copy?", zh: "发现抄袭？" },
  repB: { th: "Tell us.", en: "Tell us.", zh: "告诉我们。" },
  repP: {
    th: "เปิดผลงานนั้น กด ⋯ แล้วเลือก [{flag} รายงานผลงาน] ทีมงานจะเข้าไปดู และคนที่ถูกรายงานไม่รู้ว่าใครส่ง",
    en: "Open that work, press ⋯ and choose [{flag} Report work.] Our team takes a look, and the person won't know who reported it.",
    zh: "打开该作品，点 ⋯，选择 [{flag} 举报作品]。团队会查看，对方不会知道是谁举报的。",
  },
  repFound: { th: "ผลงานที่เจอ", en: "The work you found", zh: "你发现的作品" },
  repSent: { th: "ส่งรายงานแล้ว", en: "Report sent", zh: "举报已提交" },

  aiA: { th: "AI bots,", en: "AI bots,", zh: "AI 爬虫，" },
  aiB: { th: "please stay out.", en: "please stay out.", zh: "请止步。" },
  aiP: {
    th: "เว็บเราแจ้งบอทที่เก็บภาพไปฝึก AI ว่าห้ามเข้ามาเก็บ[ผลงาน]ของคุณ",
    en: "We tell bots that collect pictures to train AI not to take your work.",
    zh: "我们已声明禁止收集图片训练 AI 的爬虫抓取你的作品。",
  },
  aiNote: { th: "เป็นการขอความร่วมมือ บางเจ้าอาจไม่ทำตาม", en: "This is a request. Some may not follow it.", zh: "这只是请求，部分爬虫可能不遵守。" },

  rightsA: { th: "All rights", en: "All rights", zh: "保留" },
  rightsB: { th: "reserved.", en: "reserved.", zh: "所有权利。" },
  rightsP: {
    th: "ทุกงานที่คุณลง [สงวนสิทธิ์ทั้งหมด]ให้อัตโนมัติ [คนอื่นจะเอาไปใช้] [ต้องขอคุณก่อน]",
    en: "Everything you post has all rights reserved automatically. Anyone who wants to use it has to ask you first.",
    zh: "你发布的作品都会自动保留所有权利，他人使用前须先征得你同意。",
  },
  rightsAsk: { th: "ต้องขอคุณก่อน", en: "Ask you first", zh: "须先征得你同意" },
  again: { th: "อยากดูอีกครั้ง กดไอคอนโล่ [{shield} มุมขวาบน]", en: "See it again: press [{shield} at the top right]", zh: "想再看一次，点右上角的盾牌 {shield}" },
} satisfies Dict;

export type WsKey = keyof typeof WS;
export const ts = (k: WsKey, vars?: Vars) => tr(WS[k], vars);
