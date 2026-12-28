import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MARKET_LINKS } from "./flag";
import type { PayCode, Row } from "./market";
import { Ask, Btn, Card, Icon, KV, useApp, useRows } from "./ui";
import { baht, dayTime } from "./words";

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
  useEffect(() => { if (status === "paid") window.scrollTo(0, 0); }, [status]);
  const getCode = () => act(async () => setCode(await m.pay(me, id)));
  useEffect(() => { if (m.stripe && status === "pending") void getCode(); }, [status]);
  useEffect(() => {
    if (!m.stripe || !status || status === "paid") return;
    // Ask Stripe while the buyer waits; the page moves on by itself.
    const t = setInterval(() => document.hidden || void act(() => m.sync(me, id)), 5000);
    return () => clearInterval(t);
  }, [status]);
  if (!c || !items) return null;
  const ship = c.total_satang - items.reduce((n, i) => n + i.unit * i.qty, 0);
  const what = (
    <>
      {items.map((i) => (
        <div className="line" key={i.id}><img src={i.image} alt="" /><div><b>{i.title}</b><small>{i.shop}{i.qty > 1 && ` · × ${i.qty}`}</small></div><span>{baht(i.unit * i.qty)}</span></div>
      ))}
      <KV rows={[...(ship ? [["Shipping", baht(ship)] as [string, string]] : []), ["Total", <b>{baht(c.total_satang)}</b>], ["Reference", refOf(id)]]} />
    </>
  );

  if (status === "paid" && c.returned >= c.orders)
    return (
      <div className="narrow">
        <Card title="We are sending your money back" sub={`เงิน ${baht(c.total_satang)} เข้ามาหลังหมดเวลา และงานขายไปแล้ว เราคืนเงินให้เต็มจำนวน`}>
          {what}
          <div className="acts"><Btn onClick={() => go(`${MARKET_LINKS.my}/orders`)}>View orders</Btn></div>
        </Card>
      </div>
    );
  if (status === "paid")
    return (
      <div className="narrow">
        <Card>
          <div className="paid"><span className="tick"><Icon name="check" /></span><h1>Payment received</h1><p className="th">{dayTime(c.paid_at)} · {c.orders > 1 ? `แยกเป็น ${c.orders} ออเดอร์ตามศิลปินให้แล้ว` : "แจ้งศิลปินให้แล้ว"} ใบเสร็จอยู่ใน My Shopping</p>{!!c.returned && <p className="box">งานบางชิ้นขายไปก่อนเงินเข้า เราคืนเงินส่วนนั้นให้ ดูได้ในหน้าออเดอร์</p>}</div>
          {what}
          <div className="acts"><Btn onClick={() => go(`${MARKET_LINKS.my}/orders`)}>View orders</Btn></div>
        </Card>
      </div>
    );
  if (status !== "pending")
    return (
      <div className="narrow">
        <Card title={status === "cancelled" ? "Payment cancelled" : "Time is up"} sub="QR นี้ใช้ไม่ได้แล้ว อย่าสแกนรูปที่บันทึกไว้ ของในตะกร้ายังอยู่ กดจ่ายใหม่ได้">
          <div className="acts"><Btn onClick={() => go("cart")}>Back to cart</Btn></div>
          {!m.stripe && <button type="button" className="link" onClick={() => act(() => m.pay(me, id), "จำลองเงินเข้าช้าแล้ว")}>ลองเคสเงินเข้าหลังหมดเวลา</button>}
        </Card>
      </div>
    );
  return (
    <section className="card pay">
      <div className="pay-qr">
        <Ticket c={c} data={m.stripe ? code?.data : SAMPLE} image={code?.qr} sample={!m.stripe} retry={getCode} />
      </div>
      <div className="pay-side">
        <header><h1>Pay {baht(c.total_satang)}</h1><p className="wait"><i />Waiting for your payment<small>จ่ายแล้วหน้านี้ไปต่อเอง ไม่ต้องส่งสลิป</small></p></header>
        <ol className="how">
          <li>บันทึก QR หรือสแกนจากหน้าจอนี้</li>
          <li>เปิดแอปธนาคารไหนก็ได้ เลือกสแกน แล้วเลือกรูปที่บันทึก</li>
          <li>ตรวจยอด <b>{baht(c.total_satang)}</b> และชื่อผู้รับให้ตรง แล้วยืนยัน</li>
        </ol>
        <details open={!matchMedia("(max-width: 980px)").matches}><summary>What you are paying for<Icon name="down" /></summary>{what}</details>
        <p className="box">เราพักเงินไว้ และจ่ายให้ศิลปินหลังคุณได้รับของ มีปัญหาแจ้งได้ในหน้าออเดอร์</p>
        {m.stripe
          ? code?.testUrl && <div className="only"><small>Stripe ทดสอบ: กดแล้วเลือกจ่ายสำเร็จ</small><a className="btn ghost" href={code.testUrl} target="_blank" rel="noreferrer">Pay on Stripe</a></div>
          : <div className="only"><small>เฉพาะพรีวิว: ข้ามการสแกน</small><Btn kind="line" onClick={() => act(() => m.pay(me, id), "จ่ายสำเร็จ (จำลอง)")}>Simulate payment</Btn></div>}
        <div className="foot">
          <Ask link label="Cancel payment" title="Cancel this payment?" sub="ถ้าสแกนจ่ายไปแล้ว อย่ากดยกเลิก รอหน้านี้อัปเดตสักครู่" ok="Yes, cancel" run={async () => { await m.call(me, "checkout_cancel", id); go("cart"); }} />
          <button type="button" className="link" onClick={() => go("rules")}>Need help?</button>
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
  return <div className="banner"><span>Payment waiting · {baht(c.total_satang)}<small>เราจองงานไว้ให้ถึง {dayTime(c.expires_at)}</small></span><Btn onClick={() => go(`${MARKET_LINKS.shop}/pay/${c.id}`)}>Continue</Btn></div>;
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

/** The QR as banks show it: blue head, code, amount, who gets it. */
function Ticket({ c, data, image, sample, retry }: { c: Row; data?: string | null; image?: string | null; sample: boolean; retry: () => unknown }) {
  const { act, toast } = useApp();
  const canvas = useRef<HTMLCanvasElement>(null);
  const left = useLeft(c.expires_at);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const total = (+new Date(c.expires_at) - +new Date(c.created_at)) / 1000;
  const save = async () => {
    if (!canvas.current) return;
    await act(() => saveImage(paint(canvas.current!, c, sample), `samecor-${refOf(c.id)}.png`).then((how) => how === "file" && toast("บันทึก QR แล้ว อยู่ในโฟลเดอร์ดาวน์โหลด")));
  };
  return (
    <>
      <div className="ticket">
        <div className="ticket-hd"><b>Thai QR Payment</b><span>PromptPay</span></div>
        <div className="ticket-qr">
          {data ? <QRCodeSVG value={data} level="M" size={264} title={`PromptPay QR ${baht(c.total_satang)}`} />
            : image ? <img src={image} alt={`PromptPay QR ${baht(c.total_satang)}`} />
            : <div className="ticket-no"><p>กำลังขอ QR</p><Btn kind="line" onClick={retry}>Try again</Btn></div>}
          {sample && <em>QR ตัวอย่าง จ่ายจริงไม่ได้</em>}
        </div>
        <p className="big">{baht(c.total_satang)}</p>
        <dl><dt>ชื่อผู้รับในแอปธนาคาร</dt><dd>{PAYEE}</dd><dt>รับชำระแทน SAMECOR · อ้างอิง {refOf(c.id)}</dt></dl>
        <div className={left < 300 ? "ticket-time soon" : "ticket-time"} role="timer" aria-label={`เหลือเวลา ${time} นาที`}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /><span>จองงานให้คุณอีก</span><b>{time}</b></div>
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
