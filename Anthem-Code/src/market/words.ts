/** Codes the database raises → what people read. */
export const ERRORS: Record<string, string> = {
  stripe_failed: "Stripe ไม่ตอบ ลองอีกครั้งในอีกสักครู่",
  server_error: "ระบบไม่ตอบ ลองอีกครั้ง",
  not_found: "ไม่พบรายการนี้",
  sold_out: "มีคนจองหรือซื้อไปแล้ว",
  shop_on_vacation: "ร้านนี้พักร้อนอยู่ เอาออกจากตะกร้าก่อนนะ",
  address_needed: "ใส่ชื่อ เบอร์ 9–10 หลัก และที่อยู่ให้ครบ",
  not_for_sale: "ชิ้นนี้ไม่ได้เปิดขายแล้ว",
  own_work: "ซื้องานของตัวเองไม่ได้",
  sign_in: "ล็อกอินก่อนนะ",
  message_empty: "พิมพ์ข้อความก่อน",
  message_long: "ข้อความยาวเกิน 1,000 ตัวอักษร",
  slow_down: "ส่งถี่ไปนิด รอสักครู่แล้วลองใหม่",
  post_link: "ลิงก์ผลงานไม่ถูกต้อง วางลิงก์หน้าผลงานบน SAMECOR",
  profile_handle: "ชื่อโปรไฟล์ไม่ถูกต้อง ใส่เฉพาะ @ชื่อ",
  extra_too_high: "ค่าส่งชิ้นถัดไปต้องไม่เกินค่าส่งชิ้นแรก",
  weight_range: "น้ำหนักต้องอยู่ระหว่าง 1 กรัม ถึง 100 กิโลกรัม",
  cart_empty: "ตะกร้าว่าง",
  wrong_status: "สถานะเปลี่ยนไปแล้ว ลองเปิดใหม่อีกครั้ง",
  too_late_to_cancel: "ศิลปินเริ่มเตรียมของแล้ว ยกเลิกเองไม่ได้",
  too_late_to_report: "เลยเวลาที่แจ้งปัญหาได้แล้ว",
  reason_needed: "เขียนรายละเอียดสั้น ๆ ก่อน",
  tracking_needed: "ใส่ขนส่งและเลขพัสดุก่อน",
  proof_needed: "งานเกิน ฿1,000 ต้องแนบรูปแพ็กและซื้อประกัน",
  payout_minimum: "ถอนขั้นต่ำ ฿500",
  payout_too_much: "เกินยอดที่ถอนได้",
  bank_just_changed: "เพิ่งเปลี่ยนบัญชี ถอนได้หลังครบ 72 ชม.",
  bank_too_low: "เงินในบัญชีเราไม่พอ รอ Stripe โอนเข้าหรือเติมเงินสำรอง",
  shop_suspended: "ร้านนี้ถูกพักอยู่ โอนไม่ได้",
  reference_needed: "ใส่เลขอ้างอิงการโอนก่อน",
  vacation_notice: "ต้องแจ้งล่วงหน้า 24 ชม.",
  vacation_too_long: "พักได้ครั้งละไม่เกิน 30 วัน",
  vacation_year_limit: "พักรวมได้ไม่เกิน 60 วันต่อปี",
  vacation_exists: "ตั้งพักร้อนไว้แล้ว",
  missing_fields: "กรอกข้อมูลให้ครบก่อน",
  size_needed: "ใส่ขนาดงานจริงก่อน",
  file_needed: "ใส่ชื่อไฟล์ก่อน",
  price_missing: "ใส่ค่าส่งของชิ้นนี้ก่อน ถ้าส่งฟรีใส่ 0",
  tracking_short: "เลขพัสดุสั้นเกินไป ตรวจอีกครั้ง",
  post_wrong: "ลิงก์ผลงานไม่ถูกต้อง แก้หรือลบออกก่อนบันทึก",
  price_range: "ราคาต้องอยู่ระหว่าง ฿20 ถึง ฿1,000,000",
  tax_id_13: "เลขผู้เสียภาษีต้องมี 13 หลัก หรือเว้นว่างไว้ก่อน",
  edition_too_small: "จำนวนน้อยกว่าที่ขายไปแล้ว",
};

export const STATUS: Record<string, [string, string]> = {
  unpaid: ["Unpaid", "รอจ่ายเงิน"],
  paid: ["Paid", "จ่ายแล้ว รอศิลปินรับออเดอร์"],
  preparing: ["Preparing", "ศิลปินกำลังเตรียมของ"],
  shipped: ["Shipped", "ของอยู่ระหว่างทาง"],
  delivered: ["Delivered", "ของถึงแล้ว รอกดรับ"],
  received: ["Received", "รับแล้ว อยู่ในช่วงกันคืน"],
  disputed: ["Problem reported", "พักเงินไว้ รอสรุปผล"],
  completed: ["Completed", "เสร็จสมบูรณ์"],
  cancelled: ["Cancelled", "ยกเลิกแล้ว"],
  refunded: ["Refunded", "คืนเงินแล้ว"],
};
export const KIND: Record<string, string> = { original: "Original", print: "Print", digital: "Digital" };
export const AI: Record<string, string> = { none: "Made without AI", assisted: "AI-assisted", generated: "AI-generated" };
export const REASONS: Record<string, string> = {
  not_arrived: "ของยังไม่ถึง",
  damaged: "ของเสียหาย",
  not_as_described: "ไม่ตรงกับที่ลงไว้",
  changed_mind: "เปลี่ยนใจ",
  file_problem: "ไฟล์มีปัญหา",
};
export const CLOSED: Record<string, string> = {
  expired: "หมดเวลาจ่ายเงิน",
  cancelled: "ยกเลิกก่อนจ่าย",
  sold_out_after_late_payment: "จ่ายหลังหมดเวลาและของขายไปแล้ว จึงคืนเงินให้",
};
export const ACCOUNTS: [string, string, string][] = [
  ["psp", "At Stripe", "เงินที่ยังอยู่กับ Stripe"],
  ["bank", "In our bank", "เงินในบัญชีเรา รวมเงินสำรอง"],
  ["seller_held", "Held for artists", "รอออเดอร์เสร็จและ Stripe เคลียร์"],
  ["seller_available", "Artists can withdraw", "ในกระเป๋าศิลปิน"],
  ["payout_pending", "Payouts to send", "ศิลปินขอถอนแล้ว"],
  ["refund_payable", "Refunds to send", "ต้องคืนลูกค้า"],
  ["commission_pending", "Commission, pending", "ค่าคอมที่ยังไม่แน่นอน"],
  ["commission", "Commission, earned", "ค่าคอมที่เป็นของเราแล้ว"],
  ["psp_fee", "Stripe fees", "ค่าธรรมเนียมที่เราจ่าย"],
  ["owner_reserve", "Owner's reserve", "เงินที่คุณเติมไว้"],
];

export const DOCS: Record<string, [string, string]> = {
  receipt: ["Receipt", "ใบเสร็จรับเงิน"],
  fee: ["Commission receipt", "ใบเสร็จค่าคอม"],
  payout: ["Transfer note", "ใบแจ้งโอนเงิน"],
  refund: ["Refund note", "ใบคืนเงิน"],
  statement: ["Monthly statement", "สรุปเงินรายเดือน"],
};

export const baht = (satang: number) =>
  "฿" + ((satang || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const grams = (g: number) => (g < 1000 ? `${g} g` : `${+(g / 1000).toFixed(2)} kg`);
export const day = (d: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }) : "";
export const dayTime = (d: string | Date) =>
  new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
