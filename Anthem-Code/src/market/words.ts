import { getLang } from "@/lib/i18n";
import { SELLS_FILES } from "./sells.js";

/** Thai for Thai readers, English for everyone else (中文 reads English in here for now). */
export const tx = (th: string, en: string) => (getLang() === "th" ? th : en);

/** Codes the database raises → what people read. */
export const ERRORS: Record<string, [string, string]> = {
  stripe_failed: ["Stripe ไม่ตอบ ลองอีกครั้งในอีกสักครู่", "Stripe isn't answering. Try again in a moment"],
  stripe_busy: ["กำลังเช็กกับ Stripe ลองอีกครั้งในอีกสักครู่ อย่าเพิ่งจ่ายซ้ำ", "Still checking with Stripe. Try again in a moment, and don't pay again yet"],
  server_error: ["ระบบไม่ตอบ ลองอีกครั้ง", "No answer from us. Try again"],
  not_found: ["ไม่พบรายการนี้", "We can't find this"],
  need_link: ["เปิดจากลิงก์ทดลองที่ได้รับ", "Open it with the trial link you were given"],
  tester_name: ["ใช้ชื่อเล่น 2–30 ตัว ไม่มีคำว่า SAMECOR", "A nickname of 2 to 30 letters, without SAMECOR"],
  testers_full: ["ผู้ทดลองเต็มแล้ว ลองใหม่ภายหลัง", "The trial is full. Try again later"],
  sold_out: ["มีคนจองหรือซื้อไปแล้ว", "Somebody reserved or bought it"],
  shop_on_vacation: ["ร้านนี้พักร้อนอยู่ เอาออกจากตะกร้าก่อนนะ", "This shop is on vacation. Remove its works first"],
  video_wrong: ["เปิดวิดีโอนี้ไม่ได้ ลอง MP4", "This clip won't open. Try an MP4"],
  video_long: ["วิดีโอยาวเกิน 30 วินาที ตัดให้สั้นลงก่อน", "The clip is over 30 seconds. Trim it first"],
  video_big: ["วิดีโอใหญ่เกินไป ลองคลิปที่สั้นลง", "The clip is too big. Try a shorter one"],
  media_full: ["ใส่ได้ 5 รูป กับ 1 วิดีโอ", "5 photos and one clip at most"],
  address_full: ["เก็บครบ 3 ที่แล้ว ลบหนึ่งที่ก่อน", "You have 3 saved addresses. Delete one first"],
  address_twice: ["ที่อยู่นี้เซฟไว้แล้ว", "You already have this address"],
  address_needed: ["ใส่ชื่อ เบอร์โทร และที่อยู่ให้ครบ", "Add your name, phone and full address"],
  not_for_sale: ["ชิ้นนี้ไม่ได้เปิดขายแล้ว", "This work is no longer for sale"],
  own_like: ["กดถูกใจงานของตัวเองไม่ได้", "You can't like your own work"],
  own_follow: ["ติดตามร้านของตัวเองไม่ได้", "You can't follow your own shop"],
  own_work: ["ซื้องานของตัวเองไม่ได้", "You can't buy your own work"],
  sign_in: ["ล็อกอินก่อนนะ", "Log in first"],
  message_empty: ["พิมพ์ข้อความก่อน", "Write something first"],
  message_long: ["ข้อความยาวเกิน 1,000 ตัวอักษร", "Your message is over 1,000 characters"],
  slow_down: ["ส่งถี่ไปนิด รอสักครู่แล้วลองใหม่", "That's a bit fast. Wait a moment"],
  post_link: ["ลิงก์ผลงานไม่ถูกต้อง วางลิงก์หน้าผลงานบน SAMECOR", "That link doesn't work. Paste the link of a post on SAMECOR"],
  profile_handle: ["ชื่อโปรไฟล์ไม่ถูกต้อง ใส่เฉพาะ @ชื่อ", "That handle doesn't work. Use only your @name"],
  extra_too_high: ["ค่าส่งชิ้นถัดไปต้องไม่เกินค่าส่งชิ้นแรก", "An extra piece can't cost more than the first"],
  weight_range: ["น้ำหนักต้องอยู่ระหว่าง 1 กรัม ถึง 100 กิโลกรัม", "Weight must be between 1 g and 100 kg"],
  cart_empty: ["ตะกร้าว่าง", "Your cart is empty"],
  wrong_status: ["สถานะเปลี่ยนไปแล้ว ลองเปิดใหม่อีกครั้ง", "This has changed. Open it again"],
  too_late_to_cancel: ["ศิลปินเริ่มเตรียมของแล้ว ยกเลิกเองไม่ได้", "The artist has started. You can't cancel any more"],
  too_late_to_report: ["เลยเวลาที่แจ้งปัญหาได้แล้ว", "It is too late to report a problem"],
  reason_needed: ["เขียนรายละเอียดสั้น ๆ ก่อน", "Write a few words first"],
  tracking_needed: ["ใส่ขนส่งและเลขพัสดุก่อน", "Add the carrier and tracking number"],
  proof_needed: ["งานเกิน ฿1,000 ต้องแนบรูปแพ็กและซื้อประกัน", "Works over ฿1,000 need a packing photo and insurance"],
  payout_minimum: ["ถอนขั้นต่ำ ฿500", "The minimum is ฿500"],
  payout_too_much: ["เกินยอดที่ถอนได้", "That is more than you can withdraw"],
  bank_just_changed: ["เพิ่งเปลี่ยนบัญชี ถอนได้หลังครบ 72 ชม.", "You changed your account. You can withdraw 72 hours later"],
  bank_too_low: ["เงินในบัญชีเราไม่พอ รอ Stripe โอนเข้าหรือเติมเงินสำรอง", "Not enough in our bank. Wait for Stripe or add reserve"],
  shop_suspended: ["ร้านนี้ถูกพักอยู่ โอนไม่ได้", "This shop is paused"],
  reference_needed: ["ใส่เลขอ้างอิงการโอนก่อน", "Add the bank reference"],
  vacation_notice: ["ต้องแจ้งล่วงหน้า 24 ชม.", "Plan it at least 24 hours ahead"],
  vacation_too_long: ["พักได้ครั้งละไม่เกิน 30 วัน", "30 days at most"],
  vacation_year_limit: ["พักรวมได้ไม่เกิน 60 วันต่อปี", "60 days a year at most"],
  vacation_exists: ["ตั้งพักร้อนไว้แล้ว", "You already planned one"],
  bad_value: ["มีช่องที่กรอกไม่ถูกแบบ เช่น ราคาต้องเป็นตัวเลข", "Something isn't filled in right. A price must be a number"],
  draft_full: ["เครื่องนี้ไม่มีที่เก็บร่างแล้ว", "This device has no room for a draft"],
  missing_fields: ["กรอกช่องที่ขึ้นสีแดงให้ครบ", "Fill in the marked fields"],
  size_needed: ["ใส่ขนาดงานจริงก่อน", "Add the size of the work"],
  file_type: ["ไฟล์ชนิดนี้ยังรับไม่ได้ รวมเป็น ZIP แล้วลองใหม่", "We don't take this kind of file. Put it in a ZIP and try again"],
  files_later: ["ตอนนี้ขายเฉพาะงานที่ส่งเป็นชิ้น", "For now, only works that go in a parcel"],
  file_needed: ["ใส่ชื่อไฟล์ก่อน", "Add the file name"],
  price_missing: ["ใส่ค่าส่งของชิ้นนี้ก่อน ถ้าส่งฟรีใส่ 0", "Add a shipping price. Free shipping is 0"],
  shipping_high: ["ค่าส่งสูงเกินที่ตั้งได้ตอนนี้ ลองลดลง หรือทักทีมงาน", "Shipping is higher than we can take right now. Lower it, or ask our team"],
  amount_high: ["ยอดนี้เกินที่ QR รับได้ แยกจ่ายทีละร้าน หรือทักทีมงาน", "This is more than one QR can take. Pay shop by shop, or ask our team"],
  tracking_short: ["เลขพัสดุสั้นเกินไป ตรวจอีกครั้ง", "That number looks too short"],
  post_wrong: ["ลิงก์ผลงานไม่ถูกต้อง แก้หรือลบออกก่อนบันทึก", "That link doesn't work. Fix or remove it"],
  price_range: ["ราคาต้องอยู่ระหว่าง ฿20 ถึง ฿1,000,000", "The price must be between ฿20 and ฿1,000,000"],
  tax_id_13: ["เลขผู้เสียภาษีต้องมี 13 หลัก หรือเว้นว่างไว้ก่อน", "A tax ID has 13 digits, or leave it empty"],
  edition_too_small: ["จำนวนน้อยกว่าที่ขายไปแล้ว", "You already sold more than that"],
  edition_locked: ["ขายไปแล้ว เปลี่ยนจำนวนพิมพ์ไม่ได้", "A copy is sold, so the edition can't change"],
  shop_name_taken: ["ชื่อร้านนี้มีคนใช้แล้ว ลองชื่ออื่น", "That shop name is taken. Try another"],
  profile_taken: ["โปรไฟล์นี้ผูกกับร้านอื่นแล้ว", "That profile belongs to another shop"],
  profile_missing: ["ไม่มีโปรไฟล์นี้บน SAMECOR", "There is no such profile on SAMECOR"],
  profile_first: ["ผูกโปรไฟล์ SAMECOR ใน Settings ก่อน", "Connect your SAMECOR profile in Settings first"],
  post_missing: ["ไม่พบผลงานนี้บน SAMECOR", "We can't find that post on SAMECOR"],
  post_not_yours: ["ผลงานนี้เป็นของคนอื่น ใช้ได้เฉพาะของคุณ", "That post belongs to someone else"],
  samecor_silent: ["เว็บหลักไม่ตอบ ลองอีกครั้ง", "The main site isn't answering. Try again"],
  bank_name_differs: ["ชื่อบัญชีต้องตรงกับชื่อบนบัตร", "The account must be in the name on your ID"],
  account_number: ["เลขบัญชีต้องมี 10–15 หลัก", "An account number has 10 to 15 digits"],
  slides_full: ["มีครบ 8 สไลด์แล้ว ลบอันเก่าก่อน", "There are 8 slides already. Delete one first"],
  slide_wrong: ["ชื่อ ภาพ หรือลิงก์ของสไลด์ใช้ไม่ได้", "The title, picture or link of this slide doesn't work"],
  photo_wrong: ["ใช้รูปนี้ไม่ได้ ลองรูปอื่น", "That picture doesn't work. Try another"],
  tax_id_wrong: ["เลขผู้เสียภาษีต้องมี 13 หลัก หรือเว้นว่าง", "A tax ID has 13 digits, or leave it empty"],
  receipt_fixed: ["ใบนี้เปลี่ยนชื่อไปแล้ว เปลี่ยนได้ครั้งเดียว", "This receipt already has its new name. It changes only once"],
  photos_three: ["แนบรูปให้ครบ 3 รูป: ทั้งชิ้น รอยใกล้ ๆ และกล่อง", "Add three photos: the whole work, the damage up close, and the box"],
  pieces_needed: ["เลือกชิ้นที่มีปัญหา", "Pick which pieces"],
  stock_short: ["ของเหลือไม่พอ", "There aren't that many left"],
  stock_paying: ["มีคนกำลังจ่ายชิ้นนี้อยู่ ลองอีกครั้งใน 30 นาที", "Someone is paying for it right now. Try again within 30 minutes"],
  spec_wrong: ["รายละเอียดบางช่องใช้ไม่ได้ ลองดูอีกครั้ง", "One of the details doesn't work. Check them again"],
  stock_over: ["เกินจำนวนที่พิมพ์ทั้งหมด", "That is more than the whole edition"],
  stock_hide: ["ต้องมีอย่างน้อย 1 ชิ้น ถ้ายังไม่ขายให้กด Hide", "At least 1. Not selling yet? Press Hide instead"],
  stock_digital: ["ไฟล์ไม่มีสต๊อก", "Files have no stock"],
  number_range: ["เลขนี้เกินจำนวนที่พิมพ์", "That number is outside the edition"],
  number_taken: ["เลขนี้มีเจ้าของแล้ว", "That number already has an owner"],
  number_count: ["ใส่เลขให้ครบเท่าจำนวนชิ้น หรือเว้นว่าง", "One number per copy, or leave it empty"],
  number_locked: ["ขายไปแล้ว เปลี่ยนหน้าตาเลขไม่ได้", "A copy is sold, so numbers keep their look"],
  number_needed: ["งานจำกัดจำนวนต้องมีเลข", "A limited edition needs numbers"],
  number_shipped: ["ส่งไปแล้ว เปลี่ยนเลขไม่ได้", "It has shipped, so the number stays"],
  sku_taken: ["งานอื่นใช้รหัสนี้แล้ว", "Another work has this code"],
  all_missing: ["ถ้าไม่ได้ของเลยสักชิ้น เลือก “ของยังไม่ถึง”", "If nothing came at all, choose It never arrived"],
  card_off: ["มีร้านในตะกร้าที่ไม่รับบัตร จ่ายด้วย PromptPay ได้", "A shop in this cart doesn't take cards. PromptPay works"],
  which_number: ["เลือกเลขของชิ้นที่ขาด", "Choose the numbers that are missing"],
  code_exists: ["มีโค้ดชื่อนี้แล้ว", "There is a code with this name already"],
  code_unknown: ["ไม่มีโค้ดนี้ หรือหมดอายุแล้ว", "We don't know this code, or it has ended"],
  code_minimum: ["ยอดงานยังไม่ถึงขั้นต่ำของโค้ดนี้", "Your works don't reach this code's minimum yet"],
  code_no_shipping: ["ออเดอร์นี้ไม่มีค่าส่ง", "There is no shipping to take off"],
  code_other: ["โค้ดนี้ใช้กับงานอื่นของร้าน", "This code is for other works of the shop"],
  code_pct: ["ลดได้ 5 ถึง 70%", "From 5 to 70%"],
  code_low_minimum: ["ตั้งยอดขั้นต่ำให้สูงขึ้น ลดได้ไม่เกิน 70% ของยอดนั้น", "Ask for a higher total. At most 70% of it can come off"],
  codes_full: ["มีคูปองที่ใช้อยู่ครบ 20 แล้ว หยุดอันเก่าก่อน", "You have 20 coupons running. Stop one first"],
  sent_lately: ["ส่งส่วนลดของงานนี้ไปแล้วในสัปดาห์นี้", "You sent one for this work this week"],
  nobody_likes: ["ยังไม่มีคนถูกใจงานนี้", "Nobody likes this work yet"],
  text_needed: ["ใส่ข้อความบนงานก่อน", "Write the text for the work first"],
  text_long: ["ข้อความยาวเกินที่ศิลปินกำหนด", "Longer than the artist can fit"],
  text_off: ["งานนี้ไม่ได้ใส่ข้อความ", "This work takes no text"],
  text_stays: ["งานที่ทำตามข้อความของคุณคืนเพราะเปลี่ยนใจไม่ได้ ถ้าเสียหายหรือผิดแจ้งได้ตามปกติ", "A work made with your text can't go back for a change of mind. Damaged or wrong still counts"],
  gift_long: ["ข้อความการ์ดไม่เกิน 300 ตัว", "300 letters at most for the card"],
  cats_full: ["มีได้ 12 หมวด", "12 categories at most"],
  cat_name: ["ตั้งชื่อหมวด 1–30 ตัว", "A name of 1 to 30 letters"],
  cat_twice: ["มีหมวดชื่อนี้แล้ว", "There is one with this name already"],
  replies_full: ["เก็บได้ 12 ข้อความ", "12 replies at most"],
  reply_length: ["ข้อความละ 1–300 ตัว", "1 to 300 letters each"],
  deal_on: ["งานนี้กำลังลดราคาอยู่ จบดีลก่อนแล้วค่อยแก้ราคา", "This work is on a deal. End it before changing the price"],
  deal_soon: ["งานนี้เพิ่งจบดีล เริ่มใหม่ได้หลังจบ 7 วัน", "This work just had a deal. The next one can start 7 days after"],
  deal_raised: ["เพิ่งขึ้นราคาใน 7 วันนี้ ลดราคาได้หลังครบ 7 วัน", "Its price went up in the last 7 days. A deal can start after that"],
  deal_small: ["ราคาต่ำสุดคือ ฿20 ลดเท่านี้ไม่ได้", "฿20 is the lowest price, so this is too much off"],
  card_works: ["เลือก 1–6 งาน", "Choose 1 to 6 works"],
  drop_sold: ["งานนี้มีคนซื้อแล้ว ซ่อนได้แต่ลบไม่ได้", "Somebody bought this one. It can be hidden, not deleted"],
  drop_paying: ["มีคนกำลังจ่ายงานนี้ รอสักครู่", "Someone is paying for it. Wait a moment"],
  sets_full: ["มีได้ 12 ชุด", "12 sets at most"],
  not_yet: ["ส่วนนี้ยังไม่ได้ติดตั้งในฐานข้อมูลพรีวิว", "This part isn't installed in the preview's database yet"],
  code_used: ["คุณใช้โค้ดนี้ไปแล้ว", "You have used this code"],
  code_gone: ["โค้ดนี้มีคนใช้ครบแล้ว", "This code has been used up"],
  code_letters: ["ใช้ตัวอักษรอังกฤษหรือตัวเลข 3–20 ตัว", "Use 3 to 20 letters or numbers"],
  photo_needed: ["แนบรูปอย่างน้อย 1 รูป", "Add at least one photo"],
  reference_used: ["เลขอ้างอิงนี้ใช้ปิดรายการอื่นไปแล้ว ตรวจสลิปอีกครั้ง", "That reference already closed another transfer. Check the slip"],
  work_sold_locked: ["มีคนซื้อหรือกำลังจ่าย ข้อมูลงานต้องเหมือนเดิม ถ้าเป็นงานใหม่ให้ลงชิ้นใหม่", "Somebody bought it or is paying for it, so these details stay. Add a new work instead"],
  you_are_away: ["ร้านพักร้อนอยู่ ลูกค้าจ่ายไม่ได้ เปิดร้านก่อนส่งข้อเสนอ", "You are on vacation and nobody can pay. Open the shop first"],
  cart_changed: ["ราคาหรือของในตะกร้าเปลี่ยนไป ดูยอดใหม่แล้วกดจ่ายอีกครั้ง", "Your cart changed. Look at the new total, then pay"],
  phone_wrong: ["เบอร์โทรขึ้นต้นด้วย 0 มี 9–10 หลัก หรือ + ตามด้วยรหัสประเทศ", "A phone number starts with 0 or a country code like +66"],
  address_thai: ["ส่งเฉพาะในไทย ใส่รหัสไปรษณีย์ไทย 5 หลัก", "We ship inside Thailand only. Add a Thai postcode"],
  too_late_for_address: ["ของออกแล้ว เปลี่ยนที่อยู่ไม่ได้", "It has shipped, the address can't change"],
  not_allowed: ["ทำรายการนี้ไม่ได้", "You can't do that"],
  shop_not_approved: ["ร้านถูกพักอยู่ ทำรายการนี้ไม่ได้", "Your shop is paused, so this is off"],
  vacation_days: ["ใส่จำนวนวันเป็นเลขเต็ม 1–30", "Whole days, 1 to 30"],
  choose_option: ["เลือกแบบที่ต้องการก่อน", "Choose an option first"],
  options_print: ["ตัวเลือกใช้ได้กับงาน Print เท่านั้น ต้นฉบับมีชิ้นเดียว", "Only prints can have options. An original is one of a kind"],
  options_late: ["ขายไปแล้ว เพิ่มตัวเลือกไม่ได้ ลงเป็นงานใหม่แทน", "A copy is sold, so it can't get options now. Add a new work"],
  options_sold: ["บางแบบขายไปแล้วหรือมีคนกำลังจ่าย เอาตัวเลือกออกทั้งหมดไม่ได้", "Some of its options are sold or being paid for, so they stay"],
  options_paying: ["มีคนกำลังจ่ายแบบที่จะเอาออก ลองอีกครั้งใน 30 นาที", "Someone is paying for an option you took out. Try again within 30 minutes"],
  options_wrong: ["ตัวเลือกไม่ครบหรือซ้ำกัน ดูอีกครั้ง", "The options are incomplete or repeat. Check them again"],
  options_many: ["รวมกันได้ไม่เกิน 50 แบบ", "50 combinations at most"],
  return_address: ["ใส่ที่อยู่ส่งคืนให้ครบ", "Add the full return address"],
};

export const STATUS: Record<string, [string, string, string]> = {
  unpaid: ["Unpaid", "รอจ่ายเงิน", "Waiting for payment"],
  paid: ["Paid", "จ่ายแล้ว รอศิลปินรับออเดอร์", "Paid. Waiting for the artist"],
  preparing: ["Preparing", "ศิลปินกำลังเตรียมของ", "The artist is preparing it"],
  shipped: ["Shipped", "ของอยู่ระหว่างทาง", "On its way"],
  delivered: ["Delivered", "ของถึงแล้ว รอกดรับ", "It's there. Check and confirm"],
  received: ["Received", "รับแล้ว อยู่ในช่วงกันคืน", "Received. You can still report a problem"],
  disputed: ["Problem reported", "พักเงินไว้ รอสรุปผล", "The money is on hold"],
  completed: ["Completed", "เสร็จสมบูรณ์", "All done"],
  cancelled: ["Cancelled", "ยกเลิกแล้ว", "Cancelled"],
  refunded: ["Full refund", "คืนเงินลูกค้าเต็มจำนวน", "All the money goes back to the buyer"],
};
/** The number of a copy, the way its artist writes it. */
export function copyNo(c: Record<string, any>): string {
  const { edition_no: n, edition_size: of, number_look: look } = c;
  if (look === "none") return "";
  if (look === "slash" || look === "zero") { const w = look === "zero" ? 3 : 0; return `${String(n).padStart(w, "0")}${of ? `/${String(of).padStart(w, "0")}` : ""}`; }
  return `No. ${n}${of ? ` of ${of}` : ""}`;
}
export const KIND: Record<string, string> = { original: "Original", print: "Print", digital: "Digital" };
/** The kinds an artist can list and a buyer can pick. */
export const KINDS = Object.entries({ ...KIND, print: "Print or edition" }).filter(([k]) => SELLS_FILES || k !== "digital");
export const AI: Record<string, string> = { none: "Made without AI", assisted: "AI-assisted", generated: "AI-generated" };
export const REASONS: Record<string, [string, string]> = {
  not_arrived: ["ของยังไม่ถึง", "It never arrived"],
  damaged: ["ของเสียหาย", "It is damaged"],
  missing: ["ได้ของไม่ครบ", "Pieces are missing"],
  not_as_described: ["ได้ผิดชิ้น หรือไม่ตรงกับที่ลงไว้", "Wrong work, or not as described"],
  changed_mind: ["เปลี่ยนใจ", "I changed my mind"],
  file_problem: ["ไฟล์มีปัญหา", "The file doesn't work"],
};
/** Sentences the system itself writes into an order: the database keeps the Thai ones. */
const SAID: Record<string, string> = { ลูกค้าปิดเรื่องเอง: "The buyer closed the report", ได้ชิ้นที่ขาดแล้ว: "The missing piece arrived", ศิลปินคืนเงินบางส่วนให้: "The artist refunded part of it", "ครบกำหนดตอบ ระบบคืนเงินบางส่วนให้": "The time to answer was up, so part of it was refunded", ศิลปินส่งไม่ทันกำหนด: "The artist did not ship in time", ลูกค้ายกเลิก: "Cancelled by the buyer", ศิลปินได้ของคืนแล้ว: "The artist has the work back", "ศิลปินคืนเงินให้ ไม่ต้องส่งของกลับ": "The artist refunded it, nothing to send back" };
export const said = (text: string) => pick(CLOSED[text]) || tx(text, SAID[text] ?? text.replace(/^ศิลปินยกเลิก: /, "Cancelled by the artist: ").replace(/^ทีมงานยกเลิก: /, "Stopped by our team: "));
export const CLOSED: Record<string, [string, string]> = {
  expired: ["หมดเวลาจ่ายเงิน", "Time to pay ran out"],
  cancelled: ["ยกเลิกก่อนจ่าย", "Cancelled before paying"],
  sold_out_after_late_payment: ["จ่ายหลังหมดเวลาและของขายไปแล้ว จึงคืนเงินให้", "Paid after the time was up and the work was gone, so we send the money back"],
};
export const ACCOUNTS: [string, string, string, string][] = [
  ["psp", "At Stripe", "เงินที่ยังอยู่กับ Stripe", "Still with Stripe"],
  ["bank", "In our bank", "เงินในบัญชีเรา รวมเงินสำรอง", "Our account, reserve included"],
  ["seller_held", "Held for artists", "รอออเดอร์เสร็จและ Stripe เคลียร์", "Until the order ends and Stripe clears"],
  ["seller_available", "Artists can withdraw", "ในกระเป๋าศิลปิน", "In their wallets"],
  ["payout_pending", "Payouts to send", "ศิลปินขอถอนแล้ว", "They asked for it"],
  ["refund_payable", "Refunds to send", "ต้องคืนลูกค้า", "Owed to buyers"],
  ["commission_pending", "Commission, pending", "ค่าคอมที่ยังไม่แน่นอน", "Not ours yet"],
  ["commission", "Commission, earned", "ค่าคอมที่เป็นของเราแล้ว", "Ours"],
  ["psp_fee", "Stripe fees", "ค่าธรรมเนียมที่เราจ่าย", "What we paid Stripe"],
  ["promo", "Shipping codes", "ส่วนลดค่าส่งที่เราออกให้", "Shipping we paid for buyers"],
  ["owner_reserve", "Owner's reserve", "เงินที่คุณเติมไว้", "What you put in"],
];

export const DOCS: Record<string, [string, string]> = {
  receipt: ["Receipt", "ใบเสร็จรับเงิน"],
  fee: ["Commission receipt", "ใบเสร็จค่าคอม"],
  payout: ["Transfer note", "ใบแจ้งโอนเงิน"],
  refund: ["Refund note", "ใบคืนเงิน"],
  statement: ["Monthly statement", "สรุปเงินรายเดือน"],
};

/** What somebody typed as a number: 45,000 is one too. NaN when it isn't. */
export const num = (v: string) => (v.trim() ? Number(v.replace(/[,\s฿]/g, "").replace(/(บาท|กรัม|ใบ|ชิ้น|ภาพ|thb|g)\.?$/i, "")) : NaN);
export const toSatang = (v: string) => Math.round((num(v) || 0) * 100);

/** What a status means, for the line under a title. */
export const statusLine = (s: string) => tx(STATUS[s][1], STATUS[s][2]);
/** One of a [Thai, English] pair. */
export const pick = (p: readonly string[] | undefined) => (p ? tx(p[0], p[1]) : "");

export const baht = (satang: number) =>
  "฿" + ((satang || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const grams = (g: number) => (g < 1000 ? `${g}\u00a0g` : `${+(g / 1000).toFixed(2)}\u00a0kg`);
/** Thai months in Thai, and still the year everyone else counts. */
const PLACE = () => tx("th-TH-u-ca-gregory", "en-GB");
export const day = (d: string | Date | null) =>
  d ? new Date(d).toLocaleDateString(PLACE(), { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }) : "";
/** Certificates and codes last: with the year. */
export const dayYear = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
export const dayTime = (d: string | Date) =>
  new Date(d).toLocaleString(PLACE(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
/** Only the time, for a message; its day stands above it. */
export const timeOnly = (d: string | Date) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
/** Files that can be art. A program can't. */
export const FILE_TYPES = "pdf png jpg jpeg webp gif tif tiff heic psd psb ai indd idml svg eps zip procreate brush brushset swatches abr pat ase otf ttf woff woff2 mp4 mov mp3 wav fig afdesign afphoto clip csp glb obj stl pptx key docx".split(" ");
export const FILES = new RegExp(`\\.(${FILE_TYPES.join("|")})$`, "i");
/** A file that lives somewhere else: a Canva template, a Figma file, a Drive folder. */
export const FILE_LINK = /^https:\/\/([\w-]+\.)*(canva\.com|canva\.link|figma\.com|google\.com|dropbox\.com|notion\.so|notion\.site|icloud\.com|1drv\.ms|onedrive\.live\.com)\/\S+$/i;
