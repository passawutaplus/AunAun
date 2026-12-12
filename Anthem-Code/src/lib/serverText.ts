import { tr, type Dict } from "@/lib/i18n";

/**
 * The database and a few client checks answer in Thai. On English or 中文 pages these showed up in Thai
 * (QA 12 Dec 2026), so the messages people actually hit get their own wording here.
 * Keys are the Thai text exactly as the server raises it; anything unknown is shown as it came.
 */
const SERVER_TEXT = {
  "ต้องเข้าสู่ระบบก่อน": { th: "ต้องเข้าสู่ระบบก่อน", en: "Please log in first", zh: "请先登录" },
  "ไม่พบงานนี้": { th: "ไม่พบงานนี้", en: "This event wasn't found", zh: "找不到此活动" },
  "ไม่มีสิทธิ์": { th: "ไม่มีสิทธิ์", en: "You don't have permission for this", zh: "没有权限" },
  "ส่งงานนี้ซ้ำไม่ได้": { th: "ส่งงานนี้ซ้ำไม่ได้", en: "This event was already sent", zh: "此活动已提交" },
  "มีงานรอตรวจได้ไม่เกิน 5 งาน": { th: "มีงานรอตรวจได้ไม่เกิน 5 งาน", en: "You can have up to 5 events waiting for review", zh: "最多只能有 5 个活动待审核" },
  "มีร่างค้างได้ไม่เกิน 20 งาน": { th: "มีร่างค้างได้ไม่เกิน 20 งาน", en: "You can keep up to 20 drafts", zh: "最多保留 20 个草稿" },
  "กรอกชื่องาน วันที่ และสถานที่ให้ครบก่อนส่ง": {
    th: "กรอกชื่องาน วันที่ และสถานที่ให้ครบก่อนส่ง",
    en: "Add the title, dates and place before sending",
    zh: "提交前请填写名称、日期和地点",
  },
  "ต้องมีผลงานที่เผยแพร่แล้วอย่างน้อย 1 ชิ้นก่อนส่งอีเวนต์": {
    th: "ต้องมีผลงานที่เผยแพร่แล้วอย่างน้อย 1 ชิ้นก่อนส่งอีเวนต์",
    en: "Publish at least 1 work before sending an event",
    zh: "提交活动前请先发布至少 1 件作品",
  },
  "งานนี้จบไปแล้ว": { th: "งานนี้จบไปแล้ว", en: "This event has already ended", zh: "此活动已结束" },
  "งานนี้อยู่ระหว่างตรวจ — ถอนการส่งก่อนแก้ไข": {
    th: "งานนี้อยู่ระหว่างตรวจ — ถอนการส่งก่อนแก้ไข",
    en: "This event is being reviewed — withdraw it before editing",
    zh: "此活动正在审核中，请先撤回再编辑",
  },
  "ถอนได้เฉพาะงานที่รอตรวจ": { th: "ถอนได้เฉพาะงานที่รอตรวจ", en: "Only events waiting for review can be withdrawn", zh: "只能撤回待审核的活动" },
  "ประเภทงานไม่ถูกต้อง": { th: "ประเภทงานไม่ถูกต้อง", en: "Choose a valid event type", zh: "活动类型无效" },
  "ลิงก์ต้องขึ้นต้นด้วย https:// และห้ามใช้ลิงก์ย่อ": {
    th: "ลิงก์ต้องขึ้นต้นด้วย https:// และห้ามใช้ลิงก์ย่อ",
    en: "Links must start with https:// and can't be short links",
    zh: "链接须以 https:// 开头，且不能使用短链接",
  },
  "ใส่ผู้สนับสนุนได้ไม่เกิน 5 ราย": { th: "ใส่ผู้สนับสนุนได้ไม่เกิน 5 ราย", en: "Up to 5 sponsors", zh: "最多 5 个赞助方" },
  "ไฟล์ประกาศต้องเป็น PDF ที่อัปโหลดผ่านหน้านี้": {
    th: "ไฟล์ประกาศต้องเป็น PDF ที่อัปโหลดผ่านหน้านี้",
    en: "The announcement must be a PDF uploaded on this page",
    zh: "公告须为在此页面上传的 PDF",
  },
  "รูปต้องอัปโหลดผ่านหน้านี้ (JPG, PNG หรือ WebP)": {
    th: "รูปต้องอัปโหลดผ่านหน้านี้ (JPG, PNG หรือ WebP)",
    en: "Pictures must be uploaded on this page (JPG, PNG or WebP)",
    zh: "图片须在此页面上传（JPG、PNG 或 WebP）",
  },
  "รูปต้องอัปโหลดผ่านหน้านี้ (JPG, PNG, WebP หรือ GIF)": {
    th: "รูปต้องอัปโหลดผ่านหน้านี้ (JPG, PNG, WebP หรือ GIF)",
    en: "Pictures must be uploaded on this page (JPG, PNG, WebP or GIF)",
    zh: "图片须在此页面上传（JPG、PNG、WebP 或 GIF）",
  },
  // comments (hooks/useProjectComments, hooks/useModeration)
  "เนื้อหาน่าสงสัยว่าเป็น spam — กรุณาแก้ไขก่อนโพสต์": {
    th: "เนื้อหาน่าสงสัยว่าเป็น spam — กรุณาแก้ไขก่อนโพสต์",
    en: "This looks like spam — please edit it before posting",
    zh: "内容疑似垃圾信息，请修改后再发布",
  },
  "ไม่สามารถส่งคอมเมนต์ได้": { th: "ไม่สามารถส่งคอมเมนต์ได้", en: "Couldn't post the comment", zh: "评论发送失败" },
  "กรอกข้อความก่อนบันทึก": { th: "กรอกข้อความก่อนบันทึก", en: "Write something before saving", zh: "请先输入内容" },
  "ไม่ควรใช้คำหยาบ — ระบบจะบันทึกและอาจจำกัดการโพสต์ชั่วคราว": {
    th: "ไม่ควรใช้คำหยาบ — ระบบจะบันทึกและอาจจำกัดการโพสต์ชั่วคราว",
    en: "Please avoid rude words — repeated use may pause your posting for a while",
    zh: "请勿使用粗俗用语，屡次使用可能会被暂时限制发布",
  },
  "กฎชุมชน": { th: "กฎชุมชน", en: "Community rules", zh: "社区规则" },
} satisfies Dict;

/** The server's Thai message in the page's language (unknown messages pass through unchanged). */
export function localizeServerMessage(message: string): string {
  const entry = (SERVER_TEXT as Dict)[message.trim()];
  return entry ? tr(entry) : message;
}
