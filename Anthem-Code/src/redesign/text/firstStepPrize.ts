/** Words of the First Step prize page (/firststep/prize), where a winner says where to send the prize. */
import { tr, type Dict } from "@/lib/i18n";

export const FSP = {
  title: { th: "ที่อยู่รับรางวัล First Step", en: "First Step prize delivery", zh: "First Step 奖品收货地址" },
  intro: {
    th: "ยินดีด้วย บอกเราว่าจะให้ส่งของรางวัลไปที่ไหน",
    en: "Congratulations! Tell us where to send your prize.",
    zh: "恭喜！请告诉我们奖品寄到哪里。",
  },
  loading: { th: "กำลังโหลด", en: "Loading", zh: "加载中" },
  none: {
    th: "บัญชีนี้ยังไม่มีรางวัล First Step ถ้าได้รับแจ้งว่าได้รางวัล ลองเข้าสู่ระบบด้วยบัญชีที่ใช้ลงผลงาน",
    en: "This account has no First Step prize. If you were told you won, sign in with the account you posted the work from.",
    zh: "此账号没有 First Step 奖项。如果您收到获奖通知，请用发布作品的账号登录。",
  },
  signIn: { th: "เข้าสู่ระบบ", en: "Sign in", zh: "登录" },
  ofWork: { th: "ผลงาน {title}", en: "Work: {title}", zh: "作品：{title}" },
  name: { th: "ชื่อผู้รับ", en: "Recipient name", zh: "收件人姓名" },
  phone: { th: "เบอร์โทร", en: "Phone", zh: "电话" },
  address: { th: "ที่อยู่ (บ้านเลขที่ ถนน แขวง เขต จังหวัด รหัสไปรษณีย์)", en: "Address (house no., street, district, province, postcode)", zh: "地址（门牌号、街道、区、府、邮编）" },
  save: { th: "บันทึกที่อยู่", en: "Save address", zh: "保存地址" },
  update: { th: "แก้ที่อยู่", en: "Update address", zh: "更新地址" },
  saved: { th: "ได้รับที่อยู่แล้ว ทีมจะแจ้งในแชทเมื่อส่งของ", en: "Address received. We'll tell you in chat when it ships.", zh: "已收到地址。寄出时会在聊天中通知您。" },
  shipped: { th: "ส่งของรางวัลแล้ว", en: "Prize shipped", zh: "奖品已寄出" },
  invalid: { th: "กรอกชื่อ เบอร์โทร และที่อยู่ให้ครบ", en: "Fill in the name, phone and address.", zh: "请填写姓名、电话和地址。" },
  failed: { th: "บันทึกไม่สำเร็จ ลองอีกครั้ง", en: "Couldn't save. Try again.", zh: "保存失败，请再试一次。" },
  privacy: {
    th: "ทีม SAMECOR ใช้ข้อมูลนี้ส่งของรางวัลเท่านั้น และลบทิ้ง 30 วันหลังส่งของ ถามอะไรเพิ่ม ทักทีม SAMECOR ในแชทได้เลย",
    en: "SAMECOR uses this only to send your prize and deletes it 30 days after shipping. Questions? Message the SAMECOR team in chat.",
    zh: "SAMECOR 仅用此信息寄送奖品，寄出 30 天后删除。如有疑问，请在聊天中联系 SAMECOR 团队。",
  },
} satisfies Dict;

export const fsp = (k: keyof typeof FSP, vars?: Record<string, string | number>) => tr(FSP[k], vars);
