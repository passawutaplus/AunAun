import { Back } from "./buyer";
import { Card } from "./ui";

const RULES: [string, string, string[]][] = [
  ["Paying", "จ่ายเงิน", [
    "จ่ายผ่าน PromptPay ในหน้าเว็บเท่านั้น ชื่อผู้รับในแอปธนาคารคือ STRIPE PAYMENTS (THAILAND) LTD ซึ่งรับเงินแทน SAMECOR",
    "QR ใช้ได้ 30 นาที ระหว่างนั้นเราจองงานไว้ให้ หมดเวลาแล้วของยังอยู่ในตะกร้า ขอ QR ใหม่ได้",
    "เราพักเงินไว้ และจ่ายให้ศิลปินหลังคุณได้รับของ อย่าโอนตรงให้ใครในแชท",
  ]],
  ["Shipping", "การส่ง", [
    "ศิลปินส่งภายใน 5 วันทำการ แล้วกรอกเลขพัสดุให้ในออเดอร์ ถ้าเลยกำหนด คุณยกเลิกและได้เงินคืนเต็มจำนวน",
    "ค่าส่งคิดตามน้ำหนักและขนาดของแต่ละชิ้น ซื้อหลายชิ้นจากร้านเดียวกันส่งรวมกล่อง ชิ้นต่อไปจึงถูกลง",
    "งานเกิน ฿1,000 ศิลปินต้องถ่ายรูปตอนแพ็กและซื้อประกันขนส่ง",
  ]],
  ["Receiving", "รับของ", [
    "ตรวจของก่อนกด Confirm received กดแล้วถือว่าของครบดี และแจ้งปัญหาย้อนหลังไม่ได้",
    "ถ้าของถึงแล้วไม่กด ระบบรับให้เองใน 7 วัน หลังจากนั้นยังแจ้งปัญหาได้อีก 3 วัน",
  ]],
  ["Problems and refunds", "มีปัญหาและคืนเงิน", [
    "ของแตก ไม่ตรงกับที่ลงไว้ ไม่ถึง หรือไฟล์เปิดไม่ได้ กด Report a problem ในหน้าออเดอร์ เงินถูกพักไว้ทันที เราสรุปภายใน 5 วันทำการ",
    "เปลี่ยนใจ: คุณเป็นคนออกค่าส่งคืน คุยกับศิลปินก่อนส่งของกลับ",
    "ยกเลิกเองได้ก่อนศิลปินรับออเดอร์ ได้เงินคืนเต็มจำนวน พอเราโอนคืนแล้ว คุณจะได้แจ้งเตือนพร้อมเลขอ้างอิง",
  ]],
  ["Selling", "ขายงาน", [
    "เปิดร้านได้เมื่อยืนยันตัวตนและทีมงานอนุมัติแล้ว ค่าคอม 10% จากราคางาน ไม่หักจากค่าส่ง",
    "ถอนเงินขั้นต่ำ ฿500 เมื่อลูกค้ารับของและ Stripe เคลียร์เงินแล้ว เราโอนภายใน 3 วัน",
  ]],
];

/** How buying and selling works here. The main site's Terms do not cover the marketplace yet. */
export function Rules() {
  return (
    <>
      <Back to="" label="Shop" />
      <div className="rules">
        <h1>How it works</h1>
        <p className="th">กติกาของ Marketplace ฉบับร่างสำหรับพรีวิว ก่อนเปิดจริงจะอยู่ในข้อกำหนดของเว็บด้วย</p>
        {RULES.map(([title, th, lines]) => <Card key={title} title={title} sub={th}><ul className="plain">{lines.map((l) => <li key={l}>{l}</li>)}</ul></Card>)}
        <Card title="Ask us" sub="ทีมงาน SAMECOR"><ul className="plain"><li>อีเมล <a className="link" href="mailto:support@samecor.com">support@samecor.com</a></li><li>LINE <a className="link" href="https://lin.ee/SsLcqdK" target="_blank" rel="noreferrer">@samecor</a></li></ul></Card>
      </div>
    </>
  );
}
