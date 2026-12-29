import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bill, feeGroup, shippingGroup, worksGroup } from "./bill";
import { MARKET_LINKS } from "./flag";
import type { PayCode, Row } from "./market";
import { Download } from "./files";
import { Ask, Btn, Card, Icon, Info, KV, useApp, useRows } from "./ui";
import { baht, dayTime, tx } from "./words";

/** Who the buyer's bank app says gets the money: Stripe collects PromptPay for us (docs.stripe.com/payments/promptpay). */
const PAYEE = "STRIPE PAYMENTS (THAILAND) LTD";
/** Without Stripe the code holds this sentence, so no bank app can pay it. */
const SAMPLE = "SAMECOR preview: this is a sample code, not a payment.";
const NAVY = "#0e3a66";
const refOf = (id: string) => id.slice(0, 8).toUpperCase();

/** Paying one checkout: the QR, to scan or to save for the bank app, what it is for, and how long it holds the works. */
export function Pay({ id }: { id: string }) {
  const { m, me, act, go } = useApp();
  const c = useRows("checkout", [id])?.[0];
  const items = useRows("checkoutItems", [id]);
  const [code, setCode] = useState<PayCode | null>(null);
  const status = c?.status;
  // The answer to "did it go through" is at the top.
  useEffect(() => { if (status === "paid") { window.scrollTo(0, 0); sessionStorage.removeItem("mk-pay"); } }, [status]);
  const getCode = () => act(async () => setCode(await m.pay(me, id)));
  useEffect(() => { if (m.stripe && status === "pending") void getCode(); }, [status]);
  useEffect(() => {
    if (!m.stripe || !status || status === "paid") return;
    // Ask Stripe while the buyer waits; the page moves on by itself.
    const t = setInterval(() => document.hidden || void act(() => m.sync(me, id)), 5000);
    return () => clearInterval(t);
  }, [status]);
  if (!c || !items) return null;
  const card = c.method === "card";
  const what = (
    <>
      {items.map((i) => (
        <div className="line" key={i.id}><img src={i.image} alt="" /><div><b>{i.title}</b><small>{i.shop}{i.qty > 1 && ` · × ${i.qty}`}</small></div><span>{baht(i.unit * i.qty)}</span></div>
      ))}
      <Bill total={c.total_satang} groups={[worksGroup(items), ...shippingGroup(items, c.bill.ship, c.bill.off, c.code), ...feeGroup(c.bill.fee, c.bill.help, card)]} />
      <KV rows={[["Paid with", card ? "Visa / Mastercard" : "PromptPay"], ["Reference", refOf(id)], ...(c.ship_address ? [["Ship to", <>{c.ship_name}<br />{c.ship_address}</>] as [string, ReactNode]] : [])]} />
    </>
  );

  if (status === "paid" && c.returned >= c.orders)
    return (
      <div className="narrow">
        <Card title="We are sending your money back" info="refunds" sub={tx("เงินเข้ามาหลังหมดเวลา และงานขายไปแล้ว เราคืนให้เต็มจำนวน", "It came in after the time was up and the work was sold. You get all of it back")}>
          {what}
          <div className="acts"><Btn onClick={() => go(`${MARKET_LINKS.my}/orders`)}>View orders</Btn></div>
        </Card>
      </div>
    );
  if (status === "paid")
    return (
      <div className="narrow">
        <Card>
          <div className="paid"><span className="tick"><Icon name="check" /></span><h1>Payment received</h1><p className="th">{dayTime(c.paid_at)} · {c.orders > 1 ? tx(`แยกเป็น ${c.orders} ออเดอร์ตามศิลปิน`, `${c.orders} orders, one per artist`) : tx("แจ้งศิลปินให้แล้ว", "The artist knows")}</p><p className="num">{[...new Set(items.map((i) => i.no))].join(" · ")}</p>{!!c.returned && <p className="box">{tx("งานบางชิ้นขายไปก่อนเงินเข้า เราคืนเงินส่วนนั้นให้", "Some works were sold before your money came in. We refund those")}</p>}</div>
          {what}
          {!c.returned && <Download items={items} />}
          <div className="acts"><Btn onClick={() => go(`${MARKET_LINKS.my}/orders${c.orders === 1 ? `/${items[0].order_id}` : ""}`)}>{c.orders === 1 ? "View order" : "View orders"}</Btn></div>
        </Card>
      </div>
    );
  if (status !== "pending")
    return (
      <div className="narrow">
        <Card title={status === "cancelled" ? "Payment cancelled" : "Time is up"} info="pay" sub={card ? tx("ยังไม่ได้ตัดเงินจากบัตร ของในตะกร้ายังอยู่", "Your card was not charged. Your cart is still there") : tx("QR นี้ใช้ไม่ได้แล้ว อย่าสแกนรูปเก่า ของในตะกร้ายังอยู่", "This QR is dead, don't scan the old picture. Your cart is still there")}>
          <div className="acts"><Btn onClick={() => go("cart")}>Back to cart</Btn></div>
          {!m.stripe && <button type="button" className="link" onClick={() => act(() => m.pay(me, id), tx("จำลองเงินเข้าช้าแล้ว", "Late payment simulated"))}>{tx("พรีวิว: ลองเคสเงินเข้าหลังหมดเวลา", "Preview: simulate a late payment")}</button>}
        </Card>
      </div>
    );
  return (
    <section className="card pay">
      <div className="pay-qr">
        {card ? <CardTicket c={c} url={code?.cardUrl} sample={!m.stripe} retry={getCode} /> : <Ticket c={c} data={m.stripe ? code?.data : SAMPLE} image={code?.qr} sample={!m.stripe} retry={getCode} />}
      </div>
      <div className="pay-side">
        <header><h1>Pay {baht(c.total_satang)}</h1><p className="wait"><i />Waiting for your payment<small>{tx("จ่ายแล้วหน้านี้ไปต่อเอง ไม่ต้องส่งสลิป", "This page moves on by itself, no slip needed")}</small></p></header>
        <ol className="how">{card ? <>
          <li>{tx("กด Pay by card ไปหน้าจ่ายของ Stripe", "Press Pay by card to open Stripe's page")}</li>
          <li>{tx("ใส่เลขบัตรที่นั่น เราไม่เห็นและไม่เก็บ", "Enter the card there. We never see it")}</li>
          <li>{tx("ยืนยัน OTP แล้วกลับมาหน้านี้เอง", "Confirm the bank's code, then you come back here")}</li>
        </> : <>
          <li>{tx("บันทึก QR หรือสแกนจากจอนี้", "Save the QR, or scan it from this screen")}</li>
          <li>{tx("เปิดแอปธนาคาร เลือกสแกน แล้วเลือกรูปนั้น", "Open a Thai bank app, choose scan, pick the picture")}</li>
          <li>{tx("ตรวจยอดและชื่อผู้รับ แล้วยืนยัน", "Check the amount and payee, then confirm")}</li>
        </>}</ol>
        <details open={!matchMedia("(max-width: 600px)").matches}><summary>What you are paying for<Icon name="down" /></summary>{what}</details>
        <p className="note-i"><Icon name="lock" />{tx("เราพักเงินไว้จนกว่าคุณจะได้ของ", "We hold the money until you have the work")}<Info about="protection" /></p>
        {m.stripe
          ? code?.testUrl && <div className="only"><small>{tx("Stripe ทดสอบ", "Stripe test")}</small><a className="btn ghost" href={code.testUrl} target="_blank" rel="noreferrer">Pay on Stripe</a></div>
          : <div className="only"><small>{tx("พรีวิว: ข้ามการจ่าย", "Preview: skip paying")}</small><Btn kind="line" onClick={() => act(() => m.pay(me, id), tx("จ่ายสำเร็จ (จำลอง)", "Paid (simulated)"))}>Simulate payment</Btn></div>}
        <div className="foot">
          <Ask link label="Cancel payment" title="Cancel this payment?" sub={card ? tx("ยังไม่ได้ตัดเงินจากบัตร ถ้าเพิ่งกดจ่าย รอหน้านี้อัปเดตสักครู่", "Your card has not been charged. Just paid? Wait a moment for this page") : tx("ถ้าสแกนจ่ายไปแล้ว อย่ากดยกเลิก รอหน้านี้อัปเดตสักครู่", "Already paid? Don't cancel, wait a moment for this page")} ok="Yes, cancel" run={async () => { await m.call(me, "checkout_cancel", id); go("cart"); }} />
          <Info about={card ? "pay" : "qr"} label="How to pay" />
        </div>
      </div>
    </section>
  );
}

/** A QR somebody left to open the bank app: the way back to it. */
export function Unpaid() {
  const { me, go } = useApp();
  const c = useRows(me ? "openCheckout" : null, [me])?.[0];
  if (!c) return null;
  return <div className="banner"><span>Payment waiting · {baht(c.total_satang)}<small>{tx("จองงานไว้ให้ถึง", "Held for you until")} {dayTime(c.expires_at)}</small></span><Btn onClick={() => go(`${MARKET_LINKS.shop}/pay/${c.id}`)}>Continue</Btn></div>;
}

/** Minutes and seconds left, on the server's clock. At zero the server frees the works. */
function useLeft(until: string): number {
  const { m, now, act } = useApp();
  const seen = useMemo(() => Date.now(), [now]);
  const [, beat] = useState(0);
  const left = Math.max(0, Math.ceil((+new Date(until) - +now - (Date.now() - seen)) / 1000));
  useEffect(() => { const t = setInterval(() => beat((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!left) void act(() => m.tick()); }, [!left]);
  return left;
}

/** Paying by card happens on Stripe's own page; ours says how much, and for how long the works are held. */
function CardTicket({ c, url, sample, retry }: { c: Row; url?: string; sample: boolean; retry: () => unknown }) {
  return (
    <>
      <div className="ticket">
        <div className="ticket-hd"><b>Card payment</b><span>Visa · Mastercard</span></div>
        <p className="ticket-card"><Icon name="lock" />{tx("จ่ายบนหน้าของ Stripe เราไม่เห็นเลขบัตร", "You pay on Stripe's page. We never see your card")}</p>
        <p className="big">{baht(c.total_satang)}</p>
        <dl><dt>{tx("อ้างอิง", "Reference")} {refOf(c.id)}</dt></dl>
        <Held c={c} />
      </div>
      {url ? <a className="btn main" href={url}>Pay by card</a> : !sample && <Btn kind="line" onClick={retry}>Try again</Btn>}
    </>
  );
}
/** How long the works are kept for this buyer. */
function Held({ c }: { c: Row }) {
  const left = useLeft(c.expires_at);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const total = (+new Date(c.expires_at) - +new Date(c.created_at)) / 1000;
  return <div className={left < 300 ? "ticket-time soon" : "ticket-time"} role="timer" aria-label={`${time} left`}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /><span>{tx("จองงานให้คุณอีก", "Held for you")}</span><b>{time}</b></div>;
}

/** The QR as banks show it: blue head, code, amount, who gets it. */
function Ticket({ c, data, image, sample, retry }: { c: Row; data?: string | null; image?: string | null; sample: boolean; retry: () => unknown }) {
  const { act, toast } = useApp();
  const canvas = useRef<HTMLCanvasElement>(null);
  const save = async () => {
    if (!canvas.current) return;
    await act(() => saveImage(paint(canvas.current!, c, sample), `samecor-${refOf(c.id)}.png`).then((how) => how === "file" && toast(tx("บันทึก QR แล้ว อยู่ในโฟลเดอร์ดาวน์โหลด", "QR saved to your downloads"))));
  };
  return (
    <>
      <div className="ticket">
        <div className="ticket-hd"><b>Thai QR Payment</b><span>PromptPay</span></div>
        <div className="ticket-qr">
          {data ? <QRCodeSVG value={data} level="M" size={264} title={`PromptPay QR ${baht(c.total_satang)}`} />
            : image ? <img src={image} alt={`PromptPay QR ${baht(c.total_satang)}`} />
            : <div className="ticket-no"><p>{tx("กำลังขอ QR", "Getting your QR")}</p><Btn kind="line" onClick={retry}>Try again</Btn></div>}
          {sample && <em>{tx("QR ตัวอย่าง จ่ายจริงไม่ได้", "Sample QR, it can't be paid")}</em>}
        </div>
        <p className="big">{baht(c.total_satang)}</p>
        <dl><dt>{tx("ชื่อผู้รับในแอปธนาคาร", "Payee in your bank app")}</dt><dd>{PAYEE}</dd><dt>{tx("รับชำระแทน SAMECOR · อ้างอิง", "Collects for SAMECOR · Reference")} {refOf(c.id)}</dt></dl>
        <Held c={c} />
      </div>
      {data ? <><QRCodeCanvas ref={canvas} value={data} level="M" marginSize={2} size={760} style={{ display: "none" }} /><Btn onClick={save}><Icon name="save" />Save QR</Btn></>
        : image && <a className="btn main" href={image} target="_blank" rel="noreferrer"><Icon name="save" />Open QR to save</a>}
    </>
  );
}

/** The picture a bank app opens: the same ticket, drawn large, with when it stops working. */
function paint(qr: HTMLCanvasElement, c: Row, sample: boolean): HTMLCanvasElement {
  const w = 1080, h = 1500, pic = document.createElement("canvas");
  pic.width = w; pic.height = h;
  const g = pic.getContext("2d")!;
  const font = getComputedStyle(document.querySelector(".mk")!).fontFamily;
  const text = (t: string, y: number, size: number, color: string, weight = 400) => { g.fillStyle = color; g.font = `${weight} ${size}px ${font}`; g.fillText(t, w / 2, y, w - 120); };
  g.textAlign = "center";
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.fillStyle = NAVY; g.fillRect(0, 0, w, 190);
  text("Thai QR Payment", 92, 58, "#fff", 500); text("PromptPay", 146, 34, "#d5e2ee");
  g.drawImage(qr, (w - 760) / 2, 220, 760, 760);
  text(baht(c.total_satang), 1080, 96, "#282929");
  text(PAYEE, 1160, 36, "#282929"); text(`รับชำระแทน SAMECOR · อ้างอิง ${refOf(c.id)}`, 1212, 32, "#61615e");
  g.fillStyle = "#f2f2f0"; g.beginPath(); g.roundRect(120, 1262, w - 240, 90, 45); g.fill();
  text(`ใช้ได้ถึง ${dayTime(c.expires_at)} น.`, 1320, 36, "#282929");
  text(sample ? "QR ตัวอย่างจากเว็บพรีวิว จ่ายจริงไม่ได้" : "สแกนได้ครั้งเดียว ตรวจยอดและชื่อผู้รับก่อนยืนยัน", 1424, 32, sample ? "#b3261a" : "#61615e");
  return pic;
}

/** Phones: the share sheet, where "Save image" puts it in Photos for the bank app. Computers: a download. */
async function saveImage(pic: HTMLCanvasElement, name: string): Promise<"shared" | "file"> {
  const blob = await new Promise<Blob>((ok, no) => pic.toBlob((b) => (b ? ok(b) : no(new Error("server_error"))), "image/png"));
  const file = new File([blob], name, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch((e) => { if (e?.name !== "AbortError") throw e; });
    return "shared";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return "file";
}
