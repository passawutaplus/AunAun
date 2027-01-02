import { useState, type ReactNode } from "react";
import { MARKET_LINKS } from "./flag";
import { Btn, Icon, Sheet, useApp } from "./ui";
import { pick } from "./words";

/* Everything a page would otherwise explain in small print. A page shows a small i; the i opens one of these: a picture, then the full words. */

type Two = readonly [th: string, en: string];
/** Steps in a row with money or a parcel travelling along them. `stop` = where it waits. */
const Flow = ({ steps, stop }: { steps: [icon: string, label: Two][]; stop?: number }) => (
  <ol className="g-flow" data-n={steps.length}>
    {steps.map(([icon, label], i) => <li key={i} className={i === stop ? "stop" : ""}><span><Icon name={icon} /></span><small>{pick(label)}</small></li>)}
  </ol>
);
/** One amount, cut in pieces. The first piece is the big one. */
const Split = ({ parts }: { parts: [share: number, value: string, label: Two][] }) => (
  <div className="g-split" style={{ gridTemplateColumns: parts.map((p) => `minmax(76px, ${p[0]}fr)`).join(" ") }}>
    {parts.map(([, value, label], i) => <div key={i}><i /><b>{value}</b><small>{pick(label)}</small></div>)}
  </div>
);
/** Days along a line. */
const Days = ({ spans }: { spans: [days: number, name: Two, label: Two][] }) => (
  <div className="g-days" style={{ gridTemplateColumns: spans.map((s) => `minmax(84px, ${s[0]}fr)`).join(" ") }}>
    {spans.map(([, name, label], i) => <div key={i}><i /><b>{pick(name)}</b><small>{pick(label)}</small></div>)}
  </div>
);
const OneBox = () => (
  <div className="g-box">
    <div className="g-pieces"><span><img src="/images/market/suns.webp" alt="" /><b>฿80</b></span><span><img src="/images/market/hills.webp" alt="" /><b>+฿15</b></span><span><img src="/images/market/grid.webp" alt="" /><b>+฿20</b></span></div>
    <div className="g-carton"><Icon name="box" /><b>฿115</b></div>
  </div>
);
const Paper = () => (
  <div className="g-cert"><img src="/images/market/suns.webp" alt="" /><div><small>Certificate of authenticity</small><b>Seven Suns</b><span className="num">No. 7 / 30</span><small className="num">SCA-7F3KQ2ND41</small></div><Icon name="badge" /></div>
);
const Phone = () => (
  <div className="g-phones">
    <div><Icon name="qr" /><small>{pick(["บันทึก QR", "Save QR"])}</small></div><i />
    <div><Icon name="image" /><small>{pick(["เลือกรูปในแอปธนาคาร", "Open it in your bank app"])}</small></div><i />
    <div><Icon name="check" /><small>{pick(["ตรวจยอดและชื่อ", "Check amount and name"])}</small></div>
  </div>
);
const Bubble = () => (
  <div className="g-chat"><p>{pick(["ใส่กรอบไม้ได้ไหม", "Can you frame it in oak?"])}</p><p className="mine">{pick(["ได้ครับ ส่งราคาให้นะ", "Sure, here is the price"])}</p><p className="mine offer"><b>Seven Suns, oak frame</b><span>฿2,190</span><em>Buy</em></p></div>
);
const Pockets = () => (
  <div className="g-pockets">{([["clock", ["รอออเดอร์จบ รอเคลียร์", "In progress, clearing"]], ["wallet", ["ถอนได้", "Can withdraw"]], ["bank", ["บัญชีคุณ", "Your bank"]]] as [string, Two][]).map(([icon, l], i) => <div key={i}><Icon name={icon} /><small>{pick(l)}</small></div>)}</div>
);
const Bell = () => (
  <div className="g-bell">{([["bell", ["กระดิ่งในเว็บ", "The bell"], ["ทุกเรื่อง", "Everything"]], ["phone", ["Push บนเครื่อง", "Push"], ["เรื่องที่ต้องรู้ทันที", "What can't wait"]], ["mail", ["อีเมล", "E-mail"], ["ใบเสร็จ เงิน และเรื่องที่ต้องทำ", "Receipts, money, things to do"]]] as [string, Two, Two][]).map(([icon, a, b]) => <div key={icon}><Icon name={icon} /><b>{pick(a)}</b><small>{pick(b)}</small></div>)}</div>
);

type Guide = { title: string; art: () => ReactNode; lines: Two[]; more?: [label: string, to: string] };
const G = {
  protection: {
    title: "Buyer protection",
    art: () => <Flow stop={0} steps={[["lock", ["จ่าย เราพักเงินไว้", "Pay, we hold it"]], ["box", ["ได้ของ ตรวจดู", "Get it, check it"]], ["wallet", ["กดรับ ศิลปินได้เงิน", "Confirm, artist is paid"]]]} />,
    lines: [
      ["เงินยังไม่ถึงศิลปินจนกว่าคุณจะได้ของและกดรับ", "The artist is paid only after you have the work and confirm it."],
      ["ของแตก ไม่ตรงกับที่ลงไว้ หรือไม่ถึง กด Report a problem เงินจะหยุดทันที เราสรุปภายใน 5 วันทำการ", "Broken, not as described or never arrived: press Report a problem. The money stops at once and we decide within 5 business days."],
      ["ศิลปินทุกคนยืนยันตัวตนด้วยบัตรและบัญชีธนาคารกับเราแล้ว", "Every artist has shown us their ID and a bank account in the same name."],
      ["จ่ายผ่านตะกร้าเท่านั้น โอนตรงในแชทเราช่วยไม่ได้", "Pay through the cart only. We can't help with money sent directly."],
    ], more: ["All the rules", `${MARKET_LINKS.shop}/rules`],
  },
  files: {
    title: "Files",
    art: () => <Flow stop={2} steps={[["qr", ["จ่าย", "You pay"]], ["save", ["ดาวน์โหลดทันที", "Download at once"]], ["clock", ["3 วันไว้ตรวจ", "3 days to check"]]]} />,
    lines: [
      ["ปุ่มดาวน์โหลดขึ้นทันทีหลังจ่าย และอยู่ในออเดอร์ให้กดซ้ำได้", "The download button shows as soon as you have paid, and stays in your order."],
      ["เปิดไม่ได้หรือไม่ตรงกับที่ลงไว้ กด Report a problem ภายใน 3 วัน ศิลปินส่งไฟล์ใหม่หรือคืนเงินให้", "If it won't open or isn't as described, press Report a problem within 3 days. The artist sends a new file or refunds you."],
      ["ใช้ส่วนตัวหรือใช้ทำงานได้ ดูที่คำอธิบายของงานนั้น ห้ามขายไฟล์ต่อ", "Personal or client use: the work's page says which. Never sell the file on."],
    ],
  },
  follows: {
    title: "Following", art: () => <div className="g-bell">{([["shop", ["งานใหม่", "New works"], ["งานใหม่ขึ้นขาย ร้านกลับมาเปิด", "On sale now, or open again"]], ["user", ["โพสต์ศิลปิน", "The artist"], ["โพสต์และผลงานบน SAMECOR", "Posts on SAMECOR"]], ["heart", ["ถูกใจงาน", "Like a work"], ["บอกเมื่อราคาลด", "Told when the price drops"]]] as [string, Two, Two][]).map(([icon, a, b]) => <div key={icon}><Icon name={icon} /><b>{pick(a)}</b><small>{pick(b)}</small></div>)}</div>,
    lines: [
      ["กดติดตามครั้งเดียวได้ทั้งร้านและศิลปิน เราแจ้งเมื่อมีงานใหม่ ไม่เกินวันละครั้งต่อร้าน", "One tap follows the shop and the artist. We tell you about new works, once a day per shop at most."],
      ["โพสต์ของศิลปินบน SAMECOR จะขึ้นในหน้า Following ของคุณด้วย", "The artist's posts on SAMECOR show in your Following too."],
      ["ทุกอย่างที่ถูกใจและติดตามอยู่ใน My Shopping > Likes เลิกได้ทุกเมื่อ คนอื่นเห็นแค่จำนวน", "It all lives in My Shopping > Likes, and you can undo it any time. Others only see the number."],
    ],
  },
  qr: {
    title: "Paying with PromptPay", art: Phone,
    lines: [
      ["บันทึก QR ลงเครื่อง เปิดแอปธนาคารไหนก็ได้ เลือกสแกน แล้วเลือกรูปนั้น หรือสแกนจากจอคอม", "Save the QR, open any Thai bank app, choose scan, then pick the picture. Or scan it from your computer."],
      ["ชื่อผู้รับคือ STRIPE PAYMENTS (THAILAND) LTD ซึ่งรับเงินแทน SAMECOR ยอดต้องตรงกับหน้านี้", "The payee is STRIPE PAYMENTS (THAILAND) LTD, who collects for SAMECOR. The amount must match this page."],
      ["QR ใช้ได้ 30 นาที ระหว่างนั้นเราจองงานไว้ให้ หมดเวลาแล้วขอใหม่ได้ อย่าสแกนรูปเก่า ปิดหน้าจ่ายแล้วกลับมาจ่ายต่อจากตะกร้าได้", "It works for 30 minutes and we keep your works for you. After that ask for a new one, don't scan an old picture."],
      ["จ่ายแล้วไม่ต้องส่งสลิป หน้านี้ไปต่อเอง ไม่มีแอปธนาคารไทย ใช้บัตรได้", "No slip needed: the page moves on by itself. No Thai bank app? Pay by card."],
    ],
  },
  pay: {
    title: "Ways to pay",
    art: () => <div className="g-bell">{([["qr", ["PromptPay", "PromptPay"], ["฿1,370", "฿1,370"]], ["card", ["บัตรเครดิต", "Card"], ["฿1,411.64", "฿1,411.64"]]] as [string, Two, Two][]).map(([icon, a, b]) => <div key={icon}><Icon name={icon} /><b>{pick(a)}</b><small>{pick(b)}</small></div>)}</div>,
    lines: [
      ["ตัวอย่าง: งาน ฿1,290 ค่าส่ง ฿80 รวม ฿1,370", "Example: a ฿1,290 work with ฿80 shipping, ฿1,370 in all."],
      ["PromptPay ฟรี มีค่าธรรมเนียม ฿24.19 เราออกให้หมด", "PromptPay is free. It costs ฿24.19 and we pay all of it."],
      ["บัตรมีค่าธรรมเนียม ฿65.83 เราช่วยออก ฿24.19 เท่ากับ PromptPay คุณจ่ายส่วนที่เหลือ ฿41.64", "A card costs ฿65.83. We pay ฿24.19 of it, the same as for PromptPay, and you pay the other ฿41.64."],
      ["ศิลปินได้เงินเท่ากันทั้งสองทาง บางร้านไม่รับบัตร", "The artist gets the same either way. Some shops don't take cards."],
      ["ยกเลิกหรือคืนของแล้วได้เงินเต็ม เราคืนค่าธรรมเนียมบัตรให้ด้วย เข้าบัตรใบเดิม คืนบางส่วนก็คืนตามสัดส่วน", "On a full refund you get the card fee back too, to the same card. On part of it, its share."],
      ["ใส่เลขบัตรบนหน้าของ Stripe เท่านั้น เราไม่เห็นและไม่เก็บ", "You type your card on Stripe's page only. We never see or keep it."],
    ],
  },
  part: {
    title: "Part of the money back",
    art: () => <Split parts={[[1, "10%", ["นอกภาพ", "Outside the picture"]], [2, "30%", ["เห็นเมื่อดูใกล้", "Seen up close"]], [3, "50%", ["เห็นจาก 1 เมตร", "Seen from a metre"]]]} />,
    lines: [
      ["ใช้ได้สองกรณี: ของเสียหายแต่ยังอยากเก็บไว้ หรือสั่งหลายชิ้นแล้วได้ไม่ครบ", "For two cases: it came damaged but you want to keep it, or some pieces are missing."],
      ["ของเสียหาย คืน 10, 30 หรือ 50% ของราคางาน ชิ้นที่ขาด คืนราคาเต็มของชิ้นนั้นกับค่าส่งของมัน", "Damaged: 10, 30 or 50% of the work's price. Missing: the whole price of that piece and its share of the shipping."],
      ["ศิลปินมี 3 วัน ตกลง ปรับระดับได้ 1 ครั้งพร้อมเหตุผล ขอของคืน หรือให้ทีมงานตัดสิน", "The artist has 3 days to agree, change the level once with a reason, ask for the work back, or let our team decide."],
      ["ไม่ตอบใน 3 วัน ยอดไม่เกิน ฿1,000 และไม่เกิน 30% ระบบคืนให้เอง มากกว่านั้นทีมงานตัดสิน", "No answer in 3 days: up to 30% and ฿1,000 is refunded by itself, anything more goes to our team."],
      ["ถ้าศิลปินเสนอน้อยกว่า ลูกค้าเลือกรับ ส่งคืนแล้วได้เต็ม หรือให้ทีมงานตัดสิน ใน 3 วัน ไม่ตอบ ได้ยอดที่เสนอ", "If the artist offers less, the buyer has 3 days to take it, send the work back for everything, or ask our team. No answer means the offer stands."],
      ["ได้ผิดชิ้นหรือไม่ตรงกับที่ลงไว้ ต้องส่งคืนและได้เงินเต็ม", "The wrong work, or not as described, goes back for a full refund."],
      ["SAMECOR คืนค่าคอม 10% ของส่วนที่คืนด้วย ศิลปินไม่ต้องออกแทน", "SAMECOR gives back its 10% on the refunded part too, so the artist doesn't pay it."],
    ],
  },
  addresses: {
    title: "Saved addresses",
    art: () => <Flow steps={[["pin", ["เซฟได้ 3 ที่", "Save up to 3"]], ["check", ["เลือกตอนจ่าย", "Pick when you pay"]], ["truck", ["ส่งถึงที่นั่น", "It ships there"]]]} />,
    lines: [
      ["เซฟได้สูงสุด 3 ที่ ที่อยู่หลักถูกเลือกให้ก่อนตอนจ่ายเงิน", "Save up to 3. The main one is chosen first when you pay."],
      ["พิมพ์ที่อยู่ใหม่ได้ทุกครั้ง แม้เซฟครบแล้ว ถ้าอยากเซฟเพิ่ม ลบที่เก่าหนึ่งที่ก่อน", "You can always type a new one, even with 3 saved. To save another, delete one first."],
      ["แก้หรือลบที่อยู่ที่เซฟไว้ ออเดอร์ที่สั่งไปแล้วไม่เปลี่ยน อยากเปลี่ยนให้กด Change address ในออเดอร์ก่อนร้านส่ง", "Changing or deleting one never touches an order you placed. For that, press Change address in the order before it ships."],
      ["มีแค่คุณที่เห็นรายการนี้ ร้านเห็นเฉพาะที่อยู่ของออเดอร์ที่จ่ายแล้ว", "Only you see this list. A shop sees just the address of an order you paid for."],
    ],
  },
  sender: {
    title: "Sender address",
    art: () => <Flow steps={[["pin", ["ที่อยู่ร้าน", "Your address"]], ["print", ["บนใบปะหน้า", "On the label"]], ["undo", ["รับของคืน", "For returns"]]]} />,
    lines: [
      ["เซฟได้สูงสุด 3 ที่ ที่อยู่หลักขึ้นบนใบปะหน้า และเป็นที่รับของคืน", "Save up to 3. The main one goes on your labels and is where returns are sent."],
      ["เลือกที่อื่นได้ตอนพิมพ์ใบปะหน้าหรือตอนขอของคืน", "You can pick another when you print a label or ask for a return."],
      ["ไม่แสดงหน้าร้าน ลูกค้าเห็นบนกล่องและเมื่อคุณขอของคืนเท่านั้น", "It never shows in your shop. Buyers see it on the parcel, and when you ask for a return."],
    ],
  },
  label: {
    title: "Shipping label",
    art: () => <Flow steps={[["print", ["พิมพ์ แปะกล่อง", "Print, stick it on"]], ["truck", ["ฝากขนส่ง", "Hand it over"]], ["qr", ["สแกน ใส่เลขพัสดุ", "Scan, add the number"]]]} />,
    lines: [
      ["ใบนี้บอกผู้รับและผู้ส่ง ขนส่งจะติดบาร์โค้ดของเขาเพิ่มเอง", "This says who it is to and from. The carrier adds its own barcode."],
      ["พิมพ์สติกเกอร์ 100 × 150 มม. หรือกระดาษ A4 แล้วตัดตามเส้น ตั้งสเกลที่ 100%", "Print on a 100 × 150 mm sticker, or A4 and cut along the line. Keep the scale at 100%."],
      ["QR พาไปที่ออเดอร์นี้ใน My Store สแกนแล้วกด Ship it ใส่เลขพัสดุได้เลย คนอื่นสแกนไม่เห็นอะไร", "The QR opens this order in My Store, so you can add the tracking number at once. Nobody else sees anything there."],
      ["ชื่องานไม่ขึ้นบนใบ เพื่อไม่ให้คนนอกรู้ว่าข้างในคืออะไร เปิดเองได้", "The works are not named on it, so strangers don't know what is inside. You can turn that on."],
      ["ลูกค้าเปลี่ยนที่อยู่ก่อนส่ง เราแจ้งคุณ พิมพ์ใบใหม่ก่อนส่ง", "If the buyer changes the address we tell you. Print a new label before you ship."],
    ],
  },
  shipping: {
    title: "Shipping", art: OneBox,
    lines: [
      ["ศิลปินตั้งค่าส่งของแต่ละชิ้นตามน้ำหนักและขนาดหลังแพ็ก", "The artist sets shipping for each work, by its packed weight and size."],
      ["ซื้อหลายชิ้นจากร้านเดียวกัน ส่งรวมกล่อง ชิ้นที่ค่าส่งแพงสุดคิดเต็ม ชิ้นอื่นคิดราคาชิ้นเพิ่ม", "Works from one shop travel in one box: the dearest piece pays full shipping, every other piece only its extra."],
      ["ส่งภายใน 5 วันทำการ ในประเทศไทยเท่านั้น ถ้าเลยกำหนดคุณยกเลิกและได้เงินคืนเต็มจำนวน", "It ships within 5 business days, inside Thailand only. If it is late you can cancel for a full refund."],
      ["งานเกิน ฿1,000 ศิลปินต้องถ่ายรูปตอนแพ็กและซื้อประกันขนส่ง", "Works over ฿1,000 leave with a packing photo and insurance."],
    ],
  },
  receiving: {
    title: "When it arrives",
    art: () => <Days spans={[[7, ["7 วัน", "7 days"], ["ตรวจแล้วกดรับ", "Check, then confirm"]], [3, ["3 วัน", "3 days"], ["ยังแจ้งปัญหาได้", "Still time to report"]], [2, ["จบ", "Done"], ["ศิลปินได้เงิน", "The artist is paid"]]]} />,
    lines: [
      ["แกะและตรวจก่อนกด Confirm received ถ่ายวิดีโอตอนแกะไว้ช่วยได้มากถ้ามีปัญหา", "Open it and look before you press Confirm received. A video of the unboxing helps if something is wrong."],
      ["ถ้าของถึงแล้วไม่กด ระบบรับให้เองใน 7 วัน เตือนก่อน 2 วัน", "If you do nothing, we confirm for you 7 days after delivery, with a reminder 2 days before."],
      ["ของออกครบ 10 วันแล้วไม่มีใครแจ้ง เรานับว่าของถึง ถ้ายังไม่ถึงให้กด Report a problem เงินจะหยุดทันที", "Ten days after shipping with no word, we count it as delivered. If it isn't there, press Report a problem and the money stops."],
      ["กดรับเองแล้วถือว่าครบดี ถ้าระบบเป็นคนกด คุณยังแจ้งปัญหาได้อีก 3 วัน", "Confirming it yourself closes the order for good. If we did it for you, you still have 3 days to report a problem."],
    ],
  },
  refunds: {
    title: "Refunds",
    art: () => <Flow steps={[["undo", ["อนุมัติคืนเงิน", "Refund agreed"]], ["bank", ["คุณใส่บัญชี", "You give an account"]], ["check", ["เงินเข้าใน 3 วันทำการ", "Money in 3 business days"]]]} />,
    lines: [
      ["PromptPay คืนเข้าบัญชีเดิมอัตโนมัติไม่ได้ เราจึงขอเลขบัญชีเพื่อโอนให้ ใช้ครั้งต่อไปได้เลยไม่ต้องกรอกใหม่", "PromptPay can't send money back by itself, so we ask for an account and transfer it. We remember it for next time."],
      ["จ่ายด้วยบัตร เงินกลับเข้าบัตรใบเดิมเอง ราว 5–10 วันทำการ", "Paid by card? It goes back to that card by itself, in about 5 to 10 business days."],
      ["ได้คืนเต็มจำนวนรวมค่าส่ง เมื่อศิลปินไม่ส่ง ของเสียหาย ไม่ตรงปก หรือไม่ถึง", "You get everything back, shipping too, when it never shipped, arrived broken, is not as described or got lost."],
      ["PromptPay โอนคืนเข้าบัญชีธนาคารไทยเท่านั้น ใช้บัญชีคนที่ไว้ใจได้ถ้าคุณไม่มี", "For PromptPay we can only send it to a Thai bank account. If you have none, use one of somebody you trust."],
      ["โอนแล้วเราส่งใบคืนเงินพร้อมเลขอ้างอิงให้ทางเมลและในออเดอร์", "Once sent, the refund note with its reference is in your mail and in the order."],
    ],
  },
  returns: {
    title: "Sending it back",
    art: () => <Flow steps={[["chat", ["แจ้งปัญหา", "You report"]], ["truck", ["ส่งของคืนร้าน", "You send it back"]], ["undo", ["ร้านได้ของ คืนเงิน", "Shop has it, refund"]]]} />,
    lines: [
      ["ส่งคืนเมื่อร้านขอเท่านั้น ที่อยู่จะขึ้นในออเดอร์ ส่งแล้วใส่เลขพัสดุ", "Send it back only when the shop asks. The address shows in the order; add the tracking number once sent."],
      ["พอร้านกดว่าได้ของคืน ระบบเปิดคืนเงินให้ทันที", "The moment the shop has it, your refund starts by itself."],
      ["ของเสียหายหรือไม่ตรงปก ร้านออกค่าส่งคืน ตกลงวิธีในแชท เปลี่ยนใจ คุณออกเอง", "Damaged or not as described: the shop pays the way back, agree how in the chat. Changed your mind: you do."],
      ["ถ้าตกลงกันไม่ได้ ทีมงานตัดสินให้ภายใน 5 วันทำการ", "If you can't agree, our team decides within 5 business days."],
    ],
  },
  reported: {
    title: "When a buyer reports",
    art: () => <Flow stop={1} steps={[["chat", ["ลูกค้าแจ้ง", "Buyer reports"]], ["clock", ["ตอบใน 2 วันทำการ", "Answer in 2 days"]], ["undo", ["ของคืน หรือคืนเงิน", "Return or refund"]]]} />,
    lines: [
      ["เงินของออเดอร์นี้หยุดไว้ก่อน ตอบพร้อมรูปภายใน 2 วันทำการ ไม่ตอบเราตัดสินจากฝั่งลูกค้า", "This order's money waits. Answer with photos within 2 business days, or we decide on the buyer's side alone."],
      ["Ask for it back = ลูกค้าส่งคืนก่อน พอคุณกด I have it back ระบบคืนเงินเต็มจำนวน", "Ask for it back = the buyer sends it first. Once you press I have it back, they get a full refund."],
      ["Refund now = คืนเงินเลย ลูกค้าเก็บของไว้ ของกลับมาไม่ตรงกับที่ส่งไป อย่าเพิ่งกดรับคืน เพิ่มรูปแล้วให้ทีมงานตัดสิน", "Refund now = they keep the work. If what came back isn't what you sent, don't confirm it: add photos and let our team decide."],
      ["ของเสียหายหรือไม่ตรงปก คุณออกค่าส่งคืน โอนให้ลูกค้าตามใบเสร็จในแชท เปลี่ยนใจ ลูกค้าออกเอง", "Damaged or not as described: you pay the way back, against the receipt they send in the chat. Changed their mind: they pay."],
    ],
  },
  certificate: {
    title: "Certificate and edition", art: Paper,
    lines: [
      ["งานต้นฉบับและพริ้นท์ทุกชิ้นมีใบรับรองความแท้ พร้อมเลขที่ใครก็ตรวจได้", "Every original and print has a certificate of authenticity with a code anyone can check."],
      ["7/30 แปลว่าใบเลขที่ 7 จากที่มีทั้งหมด 30 ใบ ขายใบแรกแล้วศิลปินเพิ่มจำนวนไม่ได้", "7/30 is number 7 of 30 copies in all. Once the first is sold, the artist can't make it more."],
      ["ใบรับรองใช้ได้เมื่อออเดอร์เสร็จ และเป็นโมฆะถ้ามีการคืนเงิน", "It becomes valid when the order is complete, and void if the money is refunded."],
    ],
  },
  ai: {
    title: "AI labels",
    art: () => <Split parts={[[1, "None", ["ทำเองทั้งหมด", "Made by hand"]], [1, "Assisted", ["ใช้ AI ช่วยบางส่วน", "AI helped"]], [1, "Generated", ["AI สร้างเป็นหลัก", "AI made most of it"]]]} />,
    lines: [
      ["ศิลปินต้องบอกตรง ๆ ว่าใช้ AI แค่ไหน แสดงในหน้างานทุกชิ้น", "Artists say plainly how much AI was used. It shows on every work."],
      ["บอกไม่ตรง แจ้งปัญหาว่าไม่ตรงกับที่ลงไว้ได้ และเรานำงานออก", "If it isn't true, report it as not as described. We take the work down."],
    ],
  },
  chat: {
    title: "Talking safely", art: Bubble,
    lines: [
      ["ถามเรื่องขนาด สี กรอบ หรือขอรูปเพิ่มได้ ศิลปินส่งราคาพิเศษให้คุณกดซื้อในแชทได้เลย", "Ask about size, colour, framing or more photos. The artist can send a price made for you, to buy right in the chat."],
      ["จ่ายผ่านตะกร้าเท่านั้น เราพักเงินให้ อย่าโอนตรงหรือส่งข้อมูลส่วนตัว", "Pay through the cart only, so we can hold the money. Never transfer directly or share private details."],
      ["มีคนชวนโอนนอกระบบ กด Report ทีมงานเปิดอ่านแชทได้เฉพาะเมื่อมีการแจ้งเท่านั้น", "Asked to pay elsewhere? Press Report. Our team can read a conversation only once it is reported."],
      ["อีกฝ่ายพิมพ์คนละภาษา เราแปลให้ด้วยบริการของ Google กด Original เพื่อดูต้นฉบับ หรือ Turn off ถ้าไม่อยากให้แปล", "When the other person writes in another language, we translate it with a Google service. Press Original to see their words, or Turn off to stop."],
    ],
  },
  shopChat: {
    title: "Talking to buyers", art: Bubble,
    lines: [
      ["กด + เลือกส่งงาน ผลงาน คูปอง ข้อความสำเร็จรูป หรือรูป Offer คือราคาพิเศษ เห็นและซื้อได้คนเดียว ใช้ได้ครั้งเดียว ขายแล้วหักจากจำนวนของงานเดิม", "Press + to send works, posts, coupons, ready replies or a photo. An Offer is a special price. Only that buyer can use it, once, and it counts as a copy of the same work."],
      ["ตกลงเรื่องเงินในตะกร้าเท่านั้น ชวนโอนนอกระบบ ร้านถูกพัก", "Money goes through the cart only. Asking for a direct transfer gets a shop paused."],
      ["ทีมงานเปิดอ่านได้เฉพาะเมื่อออเดอร์หรือแชทนั้นถูกแจ้ง", "Our team can read a conversation only when it, or an order in it, is reported."],
      ["อีกฝ่ายพิมพ์คนละภาษา เราแปลให้ด้วยบริการของ Google กด Original เพื่อดูต้นฉบับ หรือ Turn off ถ้าไม่อยากให้แปล", "When the other person writes in another language, we translate it with a Google service. Press Original to see their words, or Turn off to stop."],
    ],
  },
  notify: {
    title: "How we tell you", art: Bell,
    lines: [
      ["ทุกเรื่องอยู่ในกระดิ่ง กดแล้วไปหน้านั้นเลย", "Everything is in the bell, and a tap takes you there."],
      ["เลือกปิด push หรือเมลได้ทีละหัวข้อ เรื่องเงินและความปลอดภัยส่งเสมอ", "Switch push or mail off by topic. Money and security always reach you."],
      ["พรีวิว: push ขึ้นเมื่อเปิดหน้านี้ค้างไว้ เว็บจริงใช้ระบบ push เดิมของ SAMECOR", "Preview: push shows while this site is open. The real site uses SAMECOR's own push."],
    ],
  },
  sell: {
    title: "Selling here",
    art: () => <Flow steps={[["badge", ["สมัคร เราตรวจ", "Apply, we review"]], ["image", ["ลงงาน ส่งของ", "Add works, ship"]], ["wallet", ["ถอนเงิน", "Withdraw"]]]} />,
    lines: [
      ["สมัครด้วยชื่อร้าน บัตร และบัญชีชื่อเดียวกัน ทีมงานตรวจแล้วแจ้งผลทางเมลและกระดิ่ง", "Apply with a shop name, your ID and a bank account in your name. We tell you by mail and in the bell."],
      ["หักค่าคอม 10% จากราคางาน ค่าส่งเป็นของคุณทั้งหมด", "We keep 10% of the work's price. Shipping is all yours."],
      ["ถอนเงินขั้นต่ำ ฿500 เราโอนภายใน 3 วัน", "Withdraw from ฿500. We transfer within 3 days."],
    ],
  },
  cards: {
    title: "Credit cards",
    art: () => <Split parts={[[3, "฿1,241", ["คุณได้ PromptPay", "You get, PromptPay"]], [3, "฿1,241", ["คุณได้ บัตร", "You get, card"]]]} />,
    lines: [
      ["คุณได้เงินเท่ากันทั้งสองทาง ลูกค้าเป็นคนจ่ายค่าธรรมเนียมบัตรที่เกินจาก PromptPay", "You get the same either way. The buyer pays what a card costs beyond PromptPay."],
      ["เปิดไว้ช่วยให้คนที่ไม่มีแอปธนาคารไทยซื้อได้", "Leave it on and people without a Thai bank app can buy too."],
      ["ปิดแล้ว ตะกร้าที่มีงานของคุณจ่ายได้ด้วย PromptPay เท่านั้น ออเดอร์เดิมไม่เปลี่ยน", "Off, and a cart with your work takes PromptPay only. Orders already paid don't change."],
    ],
  },
  stock: {
    title: "Stock and numbers",
    art: () => <Split parts={[[5, "28", ["ขายได้ที่นี่", "Left to sell"]], [2, "8", ["ขายที่นี่แล้ว", "Sold here"]], [2, "14", ["ขายที่อื่น", "Elsewhere"]]]} />,
    lines: [
      ["Edition size คือจำนวนที่จะมีทั้งหมด เป็นคำสัญญากับคนซื้อ ขายใบแรกแล้วเปลี่ยนไม่ได้", "Edition size is how many will ever exist. It is a promise to buyers and stays once the first is sold."],
      ["Left คือที่ขายได้ตอนนี้ พิมพ์มาแค่บางส่วนก็ใส่เท่าที่มี เติมทีหลังได้", "Left is what you can sell now. Printed only some of them? Enter those and add more later."],
      ["ขายที่แฟร์ แกลเลอรี หรือร้านอื่น กด Take out ระบบตัดของและเลขให้ทันที ไม่คิดค่าคอม", "Sold at a fair, a gallery or another shop? Press Take out. The copies and their numbers leave at once, with no commission."],
      ["เลขบนใบรับรองเลือกได้: เรียงจากน้อย สุ่ม หรือเริ่มที่เลขไหน เลขที่มีเจ้าของแล้วไม่ถูกใช้ซ้ำ", "Certificate numbers go in order, at random, or from a number you pick. A number with an owner is never used twice."],
      ["หยิบใบเลขอื่นลงกล่อง กด Change ในออเดอร์ก่อนส่ง ตัดผิดกด Undo ใน History", "Packed another number? Press Change in the order before you ship. Took out too many? Undo it under History."],
    ],
  },
  wall: {
    title: "See it in place",
    art: () => <Flow steps={[["image", ["ขนาดจริงของงาน", "The real size"]], ["home", ["วางเทียบกับของรอบ ๆ", "Beside real things"]], ["check", ["เห็นก่อนซื้อ", "Know before you buy"]]]} />,
    lines: [
      ["งานกับของรอบ ๆ ใช้สเกลเดียวกัน เป็นเซนติเมตรจริง", "The work and everything around it share one scale, in real centimetres."],
      ["แต่ละชนิดมีที่ของตัวเอง: ภาพบนผนัง ฟิกเกอร์กับเซรามิกบนโต๊ะหรือชั้น สติกเกอร์บนโน้ตบุ๊ก พวงกุญแจบนกระเป๋า เสื้อบนราว", "Each kind has its place: pictures on a wall, figures and ceramics on a table or shelf, stickers on a laptop, keyrings on a bag, clothes on a rail."],
      ["ใช้ภาพของคุณเองได้ ลากวาง แล้วใช้สองนิ้ว มุมภาพ หรือแถบ Size ย่อขยายเทียบกับของในภาพ เช่น ประตูสูงราว 200 ซม.", "Use a photo of your own. Drag the work, then size it with two fingers, its corner or the Size bar, next to something you know: a door is about 200 cm high."],
      ["ภาพของคุณไม่ถูกส่งหรือเก็บที่เรา อยู่ในเครื่องคุณ ปิดแล้วหายไป", "Your photo is never sent to us or kept. It stays on your device and is gone when you close it."],
      ["พื้นหลังของงานถูกตัดออกอัตโนมัติ ขอบอาจไม่เนียนเท่าของจริง สีบนจอก็ต่างได้เล็กน้อย", "The background is cut away by itself, so an edge can look rougher than the real thing. Colours on a screen differ a little too."],
      ["ศิลปิน: ใส่ภาพสำหรับส่วนนี้ได้ 3 มุม หรือปิดได้ในหน้าแก้งาน", "Artists: add up to 3 sides for this, or switch it off, where you edit the work."],
    ],
  },
  back: {
    title: "Notify me",
    art: () => <Flow steps={[["bell", ["กดรอ", "Press once"]], ["box", ["งานกลับมา", "It is back"]], ["cart", ["เราบอกทันที", "We tell you"]]]} />,
    lines: [
      ["งานกลับมาขายได้เมื่อศิลปินเติมของ หรือคนที่กำลังจ่ายไม่ได้จ่าย", "A work comes back when the artist adds stock, or when somebody who was paying doesn't."],
      ["เราแจ้งทุกคนที่รอพร้อมกัน ครั้งเดียว ใครจ่ายก่อนได้ก่อน", "Everyone who waits is told at the same time, once. Whoever pays first has it."],
      ["ต้นฉบับมีชิ้นเดียว จะกลับมาเฉพาะเมื่อการขายไม่สำเร็จ", "An original exists once: it is only back if its sale falls through."],
      ["ศิลปินเห็นแค่ว่ามีกี่คนรอ ไม่เห็นว่าเป็นใคร", "The artist sees how many wait, never who."],
    ],
  },
  gift: {
    title: "Gifts",
    art: () => <Flow steps={[["heart", ["เขียนการ์ด", "Write the card"]], ["box", ["ไม่มีราคาในกล่อง", "No price in the box"]], ["home", ["ส่งถึงเขา", "Sent to them"]]]} />,
    lines: [
      ["ใส่ที่อยู่ของคนรับ เขียนข้อความได้ 300 ตัว ศิลปินพิมพ์การ์ดใส่กล่องให้", "Use their address and write up to 300 letters. The artist puts the card in the box."],
      ["เราบอกศิลปินไม่ให้ใส่ใบเสร็จหรือราคา ใบเสร็จอยู่ในบัญชีของคุณ", "We ask the artist to leave out receipts and prices. Your receipt is in your account."],
      ["การกดรับของและแจ้งปัญหาเป็นของคุณ ถามคนรับก่อนกดรับ", "Confirming and reporting stay with you. Ask the person first."],
    ],
  },
  text: {
    title: "Text on the work",
    art: () => <Flow steps={[["chat", ["พิมพ์ข้อความ", "Write it"]], ["check", ["ตรวจตัวสะกด", "Check the spelling"]], ["box", ["ศิลปินทำตามนั้น", "Made exactly so"]]]} />,
    lines: [
      ["ศิลปินเห็นข้อความตามที่พิมพ์ทุกตัว ตรวจตัวสะกดก่อนจ่าย", "The artist gets it letter for letter. Check the spelling before you pay."],
      ["ซื้อหลายชิ้นใช้ข้อความเดียวกัน อยากได้คนละข้อความให้สั่งแยก", "Several copies get the same words. For different words, order separately."],
      ["งานที่ใส่ข้อความแล้วคืนเพราะเปลี่ยนใจไม่ได้ แต่ของเสียหาย สะกดผิดจากที่พิมพ์ หรือไม่ตรงปก คืนได้เต็มราคา", "It can't go back for a change of mind. Damaged, misspelt by the artist or not as described: you get the full price."],
    ],
  },
  finds: {
    title: "Where it fits",
    art: () => <Flow steps={[["image", ["อ่านสีจากรูป", "Colours from the picture"]], ["home", ["เลือกห้อง", "Pick rooms"]], ["search", ["คนหาเจอ", "Buyers find it"]]]} />,
    lines: [
      ["คนซื้อกรองตามขนาด สี ทรง และห้องได้ งานที่ใส่ครบเจอง่ายกว่า", "Buyers filter by size, colour, shape and room. Works that say more are found more."],
      ["สีอ่านจากรูปหลัก ไม่ตรงก็เลือกเองได้ ขนาดมาจากรายละเอียดงาน", "Colours are read from the main picture; change them if they are off. The size comes from the details."],
    ],
  },
  numbers: {
    title: "Your numbers",
    art: () => <Flow steps={[["search", ["ดู", "Viewed"]], ["heart", ["ถูกใจ", "Liked"]], ["cart", ["ใส่ตะกร้า", "In a cart"]], ["check", ["ซื้อ", "Sold"]]]} />,
    lines: [
      ["Views นับวันละครั้งต่อเครื่อง ไม่นับตัวคุณเอง", "Views count once a day for each browser, without your own."],
      ["Likes และ Sold นับเฉพาะช่วงวันที่เลือก In carts และ Waiting คือตอนนี้", "Likes and Sold are for the days you pick. In carts and Waiting are right now."],
      ["เป็นจำนวนรวมเท่านั้น เราไม่บอกว่าใครดูหรือใครถูกใจ", "Totals only. We never say who looked or who liked."],
      ["ดูเยอะแต่ไม่มีใครถูกใจ ลองเปลี่ยนรูปแรก ถูกใจเยอะแต่ไม่ซื้อ ลองส่งส่วนลด", "Many views and no likes? Try another first picture. Many likes and no sales? Send a discount."],
    ],
  },
  discounts: {
    title: "Your discounts",
    art: () => <Split parts={[[8, "฿900", ["ลูกค้าจ่าย", "Buyer pays"]], [2, "฿100", ["คุณลดให้", "You take off"]]]} />,
    lines: [
      ["คุณเป็นคนออกส่วนลด ราคางานลดลง และเราคิด 10% จากราคาที่ลดแล้ว", "The discount is yours: the price goes down, and our 10 % counts from the lower price."],
      ["คูปองส่งฟรีหรือลดค่าส่ง คุณออกค่าส่งส่วนนั้นเอง เราไม่คิด 10% จากค่าส่ง", "With free or cheaper shipping, you pay that part. We take no 10 % of shipping."],
      ["ลูกค้าใช้ได้ทีละ 2 ใบ: ของงาน 1 ใบ ของค่าส่ง 1 ใบ ใบละครั้งต่อคน", "A buyer can use two together: one for the works, one for the shipping. Each once per person."],
      ["คืนเงินเมื่อไร ลูกค้าได้คืนเท่าที่จ่ายจริง", "A refund is what the buyer really paid."],
      ["ส่งให้คนที่ถูกใจงานได้สัปดาห์ละครั้ง คุณเห็นแค่จำนวนคน", "You can send one to people who liked a work once a week. You see how many, never who."],
    ],
  },
  deals: {
    title: "Hot deals",
    art: () => <Split parts={[[8, "฿800", ["ราคาช่วงดีล", "Deal price"]], [2, "−20%", ["คุณลดให้", "You take off"]]]} />,
    lines: [
      ["ราคากลับเป็นเดิมเองเมื่อถึงวันจบ", "The old price comes back by itself on the last day."],
      ["คนที่ถูกใจงานได้แจ้งเตือนทันที", "People who liked the work are told at once."],
      ["ใช้คู่กับคูปองได้ คูปองลดจากราคาดีล", "Coupons still work, and count from the deal price."],
      ["เพิ่งขึ้นราคา ต้องรอ 7 วันก่อนลด ลูกค้าจะได้เห็นส่วนลดจริง", "A price that just went up waits 7 days, so the discount is a real one."],
    ],
  },
  shopCats: {
    title: "Your shop's categories", art: () => <Split parts={[[4, "Auto", ["ขึ้นเอง", "By itself"]], [6, "Yours", ["คุณสร้าง", "You make"]]]} />,
    lines: [
      ["Hot deals, New, Best sellers ขึ้นเอง ปิดได้", "Hot deals, New and Best sellers fill themselves. Switch off what you don't want."],
      ["หมวดของคุณ ตั้งชื่อเอง 1 งานอยู่ได้หลายหมวด", "Name your own. One work can be in several."],
      ["เปิดหมวดแล้วกดแชร์ ได้ลิงก์ของหมวดนั้น", "Open a category and press Share for a link to it."],
    ],
  },
  coupons: {
    title: "Shop coupons",
    art: () => <Split parts={[[5, "1", ["ใบของงาน", "For the works"]], [5, "1", ["ใบของค่าส่ง", "For the shipping"]]]} />,
    lines: [
      ["กด Collect เก็บไว้ ใบที่คุ้มกว่าใช้ให้เองในตะกร้า เปลี่ยนเองได้", "Collect it and the better one goes to work in your cart. You can change it there."],
      ["ใช้พร้อมกันได้ร้านละ 2 ใบ: ของงาน 1 ใบ ของค่าส่ง 1 ใบ ใบละครั้งต่อคน", "Two for each shop together: one for the works, one for the shipping. Each once per person."],
      ["คูปองใช้ได้เฉพาะร้านที่ออก ถ้าคืนเงิน คุณได้คืนเท่าที่จ่ายจริง", "A coupon is only for its own shop. A refund is what you really paid."],
    ],
  },
  codes: {
    title: "Shipping codes",
    art: () => <Split parts={[[7, "฿70", ["ลูกค้าจ่าย", "Buyer pays"]], [3, "฿30", ["เราออก", "We pay"]]]} />,
    lines: [
      ["ค่าส่ง ฿100 โค้ด ฿30: ลูกค้าจ่าย ฿70 ศิลปินได้ ฿100 เต็ม เราออก ฿30 จาก 10% ของเรา", "฿100 shipping with a ฿30 code: the buyer pays ฿70, the artist still gets ฿100, and ฿30 comes out of our 10%."],
      ["ลดได้ไม่เกินค่าส่งจริง คนละ 1 ครั้งต่อโค้ด ถ้าจ่ายไม่สำเร็จ หรือได้เงินคืนเต็ม โค้ดใช้ใหม่ได้", "It never takes off more than the shipping. Once per member; if the payment doesn't go through or is refunded in full, it can be used again."],
      ["ตั้งยอดขั้นต่ำให้พอ: ฿20 เริ่มที่ ฿300 และ ฿30 เริ่มที่ ฿500 เรายังไม่ขาดทุน", "Set a high enough minimum: ฿20 from ฿300 and ฿30 from ฿500 still leave us something."],
    ],
  },
  commission: {
    title: "What you get",
    art: () => <Split parts={[[9, "฿1,161", ["ของคุณ 90%", "Yours, 90%"]], [2, "฿129", ["SAMECOR 10%", "SAMECOR 10%"]], [2, "฿80", ["ค่าส่ง ของคุณ", "Shipping, yours"]]]} />,
    lines: [
      ["ตัวอย่าง: งาน ฿1,290 ค่าส่ง ฿80 คุณได้ ฿1,241", "Example: a ฿1,290 work with ฿80 shipping gives you ฿1,241."],
      ["10% นี้รวมค่าธรรมเนียมรับเงิน ระบบพักเงิน และการช่วยเหลือแล้ว ไม่มีค่าอื่น", "The 10% covers payment fees, holding the money and support. There is nothing else."],
      ["คืนเงินลูกค้า = ไม่คิดค่าคอม", "No commission on refunded orders."],
    ],
  },
  wallet: {
    title: "Your money, step by step", art: Pockets,
    lines: [
      ["In progress: รอลูกค้ากดรับ ถ้าเขาไม่กด ระบบรับให้ 7 วันหลังของถึง บวกอีก 3 วัน ช้าสุดราว 20 วันหลังส่ง", "In progress: until the buyer confirms. If they don't, 7 days after delivery plus 3. At the latest about 20 days after you ship."],
      ["Clearing: Stripe ยังไม่ปล่อยเงินให้เรา ปกติไม่กี่วันทำการ", "Clearing: Stripe has not passed it on to us yet, usually a few business days."],
      ["Can withdraw: กดถอนได้ ขั้นต่ำ ฿500 เราโอนภายใน 3 วัน พร้อมใบแจ้งโอน", "Can withdraw: from ฿500, sent within 3 days with a transfer note."],
    ],
  },
  bank: {
    title: "Why 72 hours",
    art: () => <Days spans={[[3, ["72 ชม.", "72 hours"], ["ถอนไม่ได้ เราแจ้งคุณทุกทาง", "No withdrawals, we alert you"]], [2, ["ปกติ", "Normal"], ["ถอนได้", "Withdraw again"]]]} />,
    lines: [
      ["ถ้ามีคนเข้าบัญชีคุณแล้วเปลี่ยนเลขธนาคาร คุณมีเวลา 72 ชม. ที่จะรู้ตัวและแจ้งเรา", "If someone gets into your account and changes the bank, you have 72 hours to notice and tell us."],
      ["บัญชีต้องเป็นชื่อเดียวกับบัตรที่ยืนยันไว้", "The account must be in the name on the ID you showed us."],
    ],
  },
  kyc: {
    title: "Why we ask for ID",
    art: () => <Flow stop={1} steps={[["user", ["บัตรของคุณ", "Your ID"]], ["lock", ["เห็นเฉพาะทีมตรวจ", "Only our reviewer"]], ["badge", ["ร้านยืนยันแล้ว", "Verified shop"]]]} />,
    lines: [
      ["กันคนสวมรอยขายงานคนอื่น และทำให้ลูกค้ากล้าซื้อ", "It stops people selling someone else's work, and lets buyers trust you."],
      ["ลูกค้าเห็นแค่ว่ายืนยันแล้ว ไม่เห็นชื่อจริง บัตร หรือเลขบัญชี", "Buyers only see that you are verified, never your legal name, ID or account."],
      ["พรีวิว: ใช้รูปตัวอย่างและชื่อสมมติ อย่าใส่ของจริง", "Preview: use the sample pictures and a made-up name, not the real thing."],
    ],
  },
  verified: {
    title: "Verified artists",
    art: () => <Flow steps={[["user", ["บัตรและหน้าตรงกัน", "ID and face match"]], ["bank", ["บัญชีชื่อเดียวกัน", "Bank in that name"]], ["badge", ["ร้านยืนยันแล้ว", "Verified shop"]]]} />,
    lines: [
      ["ทีมงานตรวจบัตร รูปหน้า และบัญชีธนาคารของทุกร้านก่อนเปิดขาย", "Our team checks the ID, the face and the bank account of every shop before it opens."],
      ["ร้านที่ทำผิดกติกาถูกพักการขาย และเงินที่ค้างไว้ยังคืนให้คุณได้", "A shop that breaks the rules is paused, and money still on hold can go back to you."],
      ["คุณซื้อได้เลย ไม่ต้องส่งบัตรให้ใคร", "You can just buy. Nobody asks for your ID."],
    ],
  },
  returnsShop: {
    title: "Getting a work back",
    art: () => <Flow steps={[["truck", ["ลูกค้าส่งคืน", "Buyer sends it"]], ["search", ["คุณตรวจของ", "You check it"]], ["wallet", ["ลูกค้าได้เงินคืน", "Buyer is refunded"]]]} />,
    lines: [
      ["กด I have it back เมื่อของถึงมือแล้ว เงินคืนลูกค้าเริ่มทันที", "Press I have it back once it is in your hands. The refund starts at once."],
      ["ถ้าไม่ตรงกับที่ส่งไป อย่าเพิ่งกด เพิ่มรูปในเรื่องนี้ ทีมงานได้รับแจ้งและตัดสินให้", "Not what you sent? Don't press yet. Add photos to the report: our team is told and decides."],
      ["ของเสียหรือไม่ตรง คุณออกค่าส่งคืน ลูกค้าเปลี่ยนใจ ลูกค้าออกเอง", "Damaged or wrong: you pay for the way back. A changed mind: the buyer pays."],
    ],
  },
  shipPrice: {
    title: "Setting shipping", art: OneBox,
    lines: [
      ["Shipping = ค่าส่งเมื่อซื้อชิ้นนี้ชิ้นเดียว ชั่งและวัดหลังแพ็กแล้วเช็กราคากับขนส่ง", "Shipping = the price when only this is bought. Weigh and measure it packed, then ask your carrier."],
      ["Each extra piece = บวกเพิ่มเมื่อส่งรวมกล่องกับชิ้นอื่น เว้นว่าง = คิดเต็มทุกชิ้น", "Each extra piece = added when it joins another in one box. Empty = full price every time."],
      ["ค่าส่งเป็นของคุณทั้งหมด ไม่หักค่าคอม งานเกิน ฿1,000 ต้องซื้อประกัน บวกไว้ในค่าส่งได้", "All of it is yours, no commission. Works over ฿1,000 need insurance, so include it here."],
    ],
  },
  options: {
    title: "One work, several options",
    art: () => <Flow steps={[["list", ["ตั้งหัวข้อ", "Name it"]], ["plus", ["ใส่ตัวเลือก", "Its choices"]], ["box", ["ราคาและสต๊อกแยก", "Price and stock each"]]]} />,
    lines: [
      ["ใช้เมื่อเป็นภาพเดียวกันแต่มีหลายขนาด กระดาษ หรือสี ใส่ได้ 2 หัวข้อ รวมไม่เกิน 50 แบบ", "For the same picture in several sizes, papers or colours. Two headings, 50 combinations at most."],
      ["แต่ละแบบมีราคา สต๊อก และเลขใบรับรองของตัวเอง เช่น A4 มี 30 ใบ A3 มี 15 ใบ", "Each has its own price, stock and certificate numbers: 30 of the A4, 15 of the A3."],
      ["ชื่อขนาดแบบ A4 หรือ 30 × 40 เราใส่เซนติเมตรให้เอง", "Sizes written as A4 or 30 × 40 get their centimetres by themselves."],
      ["ขายแล้วยังเพิ่มแบบใหม่หรือแก้ราคาได้ แบบที่เอาออก ออเดอร์เดิมยังอยู่ครบ", "After a sale you can still add options and change prices. Take one out and its orders stay."],
    ],
  },
  category: {
    title: "The right category",
    art: () => <Flow steps={[["image", ["เลือกหมวด", "Category"]], ["check", ["ตอบตามหมวด", "Its details"]], ["cart", ["ลูกค้าหาเจอ", "Buyers find it"]]]} />,
    lines: [
      ["แต่ละหมวดถามไม่เหมือนกัน เช่น ภาพพิมพ์ถามกระดาษและความหนา เซรามิกถามว่าใส่อาหารได้ไหม", "Each category asks its own questions: paper and weight for a print, safe for food for a ceramic."],
      ["มี * คือต้องกรอก ที่เหลือเติมทีหลังได้ ยิ่งครบ ลูกค้ายิ่งไม่ต้องถาม", "* is needed. The rest can come later. The more you say, the less buyers need to ask."],
      ["ขายใบแรกแล้ว สิ่งที่บอกไว้แก้ไม่ได้ แต่เติมช่องที่ว่างได้ กรอกให้ตรงของจริง เพราะไม่ตรงคือคืนเต็ม", "After the first sale what you said stays, and you can still fill in blanks. Say what is true: a work that differs is returned in full."],
    ],
  },
  post: {
    title: "Your posts can sell",
    art: () => <Flow steps={[["image", ["โพสต์ใน SAMECOR", "Your post"]], ["shop", ["ปุ่ม Buy this work", "Buy this work"]], ["cart", ["ตะกร้า", "Cart"]]]} />,
    lines: [
      ["วางลิงก์โพสต์ของคุณ ชื่อและรูปมาเอง และหน้าโพสต์จะมีปุ่มซื้อ", "Paste a link to your post: title and picture come along, and the post gets a buy button."],
      ["ใช้ได้เฉพาะโพสต์ของโปรไฟล์ที่ผูกกับร้าน กันคนเอางานคนอื่นมาขาย", "Only posts of the profile tied to your shop work, so nobody sells yours."],
    ],
  },
  vacation: {
    title: "Vacation mode",
    art: () => <Days spans={[[1, ["24 ชม.", "24 h"], ["แจ้งล่วงหน้า", "Notice first"]], [4, ["ไม่เกิน 30 วัน", "Up to 30 days"], ["งานโชว์ แต่ซื้อไม่ได้", "Works show, no buying"]], [1, ["เปิดเอง", "Opens"], ["แจ้งคนที่รอ", "We tell who waits"]]]} />,
    lines: [
      ["ออเดอร์ที่ขายไปแล้วต้องส่งตามกำหนดเดิม เราบอกลูกค้าให้", "Orders already sold still ship on time. We let those buyers know."],
      ["ปีละไม่เกิน 60 วัน เปิดร้านก่อนกำหนดได้ทุกเมื่อ", "60 days a year at most. Open early whenever you like."],
    ],
  },
  ship: {
    title: "Shipping an order",
    art: () => <Flow steps={[["camera", ["แพ็ก ถ่ายรูป", "Pack, take a photo"]], ["truck", ["ส่ง", "Send"]], ["copy", ["ใส่เลขพัสดุ", "Add number"]]]} />,
    lines: [
      ["ส่งของก่อน แล้วค่อยเลือกขนส่งและกรอกเลข ลูกค้าได้เลขทันที", "Send it first, then pick the carrier and type the number. The buyer gets it at once."],
      ["งานเกิน ฿1,000 ต้องมีรูปแพ็กและประกัน ถ้าของเสียหายระหว่างทาง รูปนี้คือหลักฐานของคุณ", "Over ฿1,000 you need a packing photo and insurance. If it breaks on the way, that photo is your proof."],
      ["กรอกเลขผิดแก้ได้จนกว่าของจะถึง", "A wrong number can be fixed until it is delivered."],
    ],
  },
  books: {
    title: "Reading the books",
    art: () => <Split parts={[[7, "Artists", ["ของศิลปิน", "Theirs"]], [2, "10%", ["ของเรา", "Ours"]], [2, "Stripe", ["ค่าธรรมเนียม", "Fees"]]]} />,
    lines: [
      ["ทุกบาทมีเจ้าของ: ศิลปิน ลูกค้าที่รอคืนเงิน หรือเรา ระบบตรวจว่ายอดตรงกันทุกครั้งที่เปิดหน้านี้", "Every baht has an owner: an artist, a buyer waiting for a refund, or us. The books are checked each time you open this page."],
      ["Commission, earned เท่านั้นที่เป็นรายได้ของเรา ที่เหลือคือเงินคนอื่นที่เราพักไว้", "Only Commission, earned is ours. The rest is other people's money we hold."],
    ],
  },
  slip: {
    title: "Closing jobs from LINE",
    art: () => <Flow steps={[["bell", ["การ์ดเข้าไลน์", "Card in LINE"]], ["bank", ["คุณโอน", "You transfer"]], ["check", ["ส่งสลิป ระบบปิดงาน", "Send the slip, closed"]]]} />,
    lines: [
      ["ระบบอ่านสลิป เทียบยอด ชื่อ และเลขบัญชี ตรงครบถึงปิดให้ แล้วแจ้งคนรับพร้อมออกใบ", "It reads the slip and compares amount, name and account. Only a full match closes the job, tells the person and issues the paper."],
      ["ไม่โอนก็เตือนทุกวัน 09:00 จนกว่าจะเสร็จ กดปิดเองในหน้านี้ก็ได้", "It reminds you at 09:00 every day until done. You can also close it here."],
      ["พรีวิว: บัญชีเป็นของสมมติ กด Test slip เอารูปไปส่งในกลุ่มแทนสลิปจริง", "Preview: the accounts are made up. Use Test slip and send that picture instead."],
    ],
  },
  tax: {
    title: "Tax, in short",
    art: () => <Days spans={[[6, ["฿0 – 1.8 ล้าน", "฿0 – 1.8 M"], ["ยังไม่ต้องจด VAT", "No VAT yet"]], [2, ["เกิน ฿1.8 ล้าน", "Over ฿1.8 M"], ["จดภายใน 30 วัน", "Register in 30 days"]]]} />,
    lines: [
      ["นับเฉพาะค่าคอมที่เป็นของเรา ไม่ใช่ยอดขายทั้งหมด โดยถือว่าเราเป็นตัวกลาง", "Only our commission counts, not all sales, on the view that we are an agent."],
      ["ไลน์เตือนที่ 80% และก่อนกำหนดยื่นทุกแบบ ให้นักบัญชียืนยันก่อนยื่นจริง", "LINE warns at 80% and before each filing date. Have an accountant confirm before you file."],
    ],
  },
} satisfies Record<string, Guide>;
export type Topic = keyof typeof G;

/** The picture and the words, without a frame: the rules page shows several of these. */
export const GuideBody = ({ about }: { about: Topic }) => {
  const g: Guide = G[about];
  return <><div className="g-art">{g.art()}</div><ul className="g-lines">{g.lines.map((l) => <li key={l[1]}>{pick(l)}</li>)}</ul></>;
};
export const guideTitle = (about: Topic) => G[about].title;

/** The three things we promise share one popup: a tap on a pill changes the page inside it. */
const PROMISES: [Topic, string, string][] = [["protection", "Money", "lock"], ["verified", "Artists", "user"], ["certificate", "Certificate", "badge"]];

export function GuideSheet({ about, onClose }: { about: Topic; onClose: () => void }) {
  const { go } = useApp();
  const [on, setOn] = useState(about);
  const g: Guide = G[on];
  const together = PROMISES.some(([t]) => t === about);
  return (
    <Sheet title={g.title} look="guide" onClose={onClose}>
      {together && <div className="pills" role="group" aria-label="What we promise">{PROMISES.map(([t, name, icon]) => <button type="button" key={t} aria-pressed={on === t} onClick={() => setOn(t)}><Icon name={icon} />{name}</button>)}</div>}
      <GuideBody key={on} about={on} />
      <div className="acts">
        {g.more && <Btn kind="line" onClick={() => { onClose(); go(g.more![1]); }}>{g.more[0]}</Btn>}
        <Btn onClick={onClose}>Got it</Btn>
      </div>
    </Sheet>
  );
}
