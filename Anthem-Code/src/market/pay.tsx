import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MARKET_LINKS } from "./flag";
import type { PayCode, Row } from "./market";
import { Download } from "./files";
import { errorText, Icon, useApp, useRows } from "./ui";
import { baht, dayTime, timeOnly, tx } from "./words";
import "./pay.css";

/** Who the buyer's bank app says gets the money: Stripe collects PromptPay for us (docs.stripe.com/payments/promptpay). */
const PAYEE = "STRIPE PAYMENTS (THAILAND) LTD";
/** Without Stripe the code holds this sentence, so no bank app can pay it. */
const SAMPLE = "SAMECOR preview: this is a sample code, not a payment.";
const NAVY = "#0e3a66";
const refOf = (id: string) => id.slice(0, 8).toUpperCase();
type How = "qr" | "card";
/** In the address's own history entry: this popup was opened from the cart, so closing it goes back there. */
const OVER = { over: true };
/** Put the cart under the popup, then open it: the phone's Back button closes the popup and lands on the cart. */
export function usePayPopup() {
  const navigate = useNavigate();
  return (id: string) => { navigate(`${MARKET_LINKS.shop}/cart`, { replace: true }); navigate(`${MARKET_LINKS.shop}/pay/${id}`, { state: OVER }); };
}

/** What each order is of one payment, by QR or by card. The same sums as checkout_switch() in 022_pay_popup.sql. */
export function shares(orders: Row[], price: Row): Record<string, number> {
  let { fee, help } = price;
  const all = [...orders].sort((a, b) => a.ship - b.ship || (a.no < b.no ? -1 : 1));
  return Object.fromEntries(all.map((o, i) => {
    const last = i === all.length - 1, part = (n: number) => Math.floor((n * o.base) / Math.max(1, price.base));
    const f = last ? fee : part(price.fee), h = last ? help : Math.min(f, part(price.help));
    fee -= f; help -= h;
    return [o.id, o.base + f - h];
  }));
}

/** Everything about a checkout that, when it changes, makes what is on the screen old. */
const sign = (c?: Row) => c && [c.status, c.method, c.turn, c.returned].join();
const US = () => <><a href="https://lin.ee/SsLcqdK" target="_blank" rel="noreferrer" className="p-nw">LINE @samecor</a> {tx("หรือ", "or")} <a href="mailto:support@samecor.com">support@samecor.com</a></>;
const Ic = ({ name }: { name: string }) => <span className="p-ic"><Icon name={name} /></span>;
const Note = ({ icon, warn, children }: { icon: string; warn?: boolean; children: ReactNode }) => <div className={warn ? "p-note p-warn" : "p-note"}><Ic name={icon} /><p>{children}</p></div>;
const Row_ = ({ a, sub, b, look = "" }: { a: string; sub?: ReactNode; b: ReactNode; look?: string }) => <div className={`p-row ${look}`}><dt>{a}{sub && <small>{sub}</small>}</dt><dd>{b}</dd></div>;
const B = ({ children, small, line, onClick }: { children: ReactNode; small?: string; line?: boolean; onClick: () => unknown }) => <button type="button" className={line ? "p-line" : "p-main"} onClick={() => void onClick()}><span><span lang="en">{children}</span>{small && <small>{small}</small>}</span></button>;
const CardArt = () => <span className="p-hero" aria-hidden="true"><svg viewBox="0 0 160 100"><rect width="160" height="100" rx="12" fill="#282929" /><rect x="16" y="28" width="26" height="19" rx="4" fill="#e6e6e3" /><path d="M16 68h62M16 80h38" stroke="#8a8a87" strokeWidth="5" strokeLinecap="round" /><circle cx="122" cy="74" r="12" fill="#fff" opacity=".9" /><circle cx="137" cy="74" r="12" fill="#fff" opacity=".45" /></svg></span>;

/** One thing we are asking Stripe. While it runs, and when no answer comes, the popup shows that and nothing else. */
type Job = { words: [string, string, string]; run: () => Promise<unknown> };

/**
 * Paying one checkout, over the cart. Its address is this payment's own: refreshing, a second tab and the way back from the bank all find the same one.
 * What was paid, and by which way, always comes from Stripe through our server; the option that is marked only compares prices.
 */
export function Pay({ id }: { id: string }) {
  const { m, me, act, go, lang } = useApp();
  const navigate = useNavigate();
  const over = (useLocation().state as typeof OVER | null)?.over;
  const c = useRows("checkout", [id])?.[0];
  const rows = useRows("checkout", [id]);
  // The last answer stays while the next one loads, so nothing blinks.
  const [seen, setSeen] = useState<Row | undefined>();
  useEffect(() => { if (c) setSeen(c); }, [c]);
  const orders = useKept(useRows("checkoutOrders", [id]));
  const items = useKept(useRows("checkoutItems", [id]));
  const prices = useKept(useRows("checkoutPrices", [id]));
  const extra = useKept(useRows("overpaidOf", [id]));
  const box = useRef<HTMLDialogElement>(null), alive = useRef(true), now = useRef<Row | undefined>();
  now.current = c ?? seen;
  useEffect(() => { alive.current = true; box.current?.showModal(); return () => { alive.current = false; }; }, []);
  const leave = (to: string) => navigate(to, { replace: true });
  const toCart = () => (over ? navigate(-1) : leave(`${MARKET_LINKS.shop}/cart`));
  const row = now.current;
  const close = useRef<() => void>(toCart);
  useEffect(() => { if (rows && !rows.length) toCart(); }, [rows?.length]);
  return (
    <dialog ref={box} className="paypop" aria-labelledby="pay-title" onCancel={(e) => { e.preventDefault(); close.current(); }} onClose={(e) => e.target === box.current && box.current?.isConnected && alive.current && box.current.showModal()}>
      <div className="p-in" onClick={(e) => e.target === e.currentTarget && close.current()}>
        {row && orders && items && prices && extra && <Popup key={row.id} {...{ id, c: row, orders, items, prices, extra, alive, close, toCart, leave, m, me, act, go, lang }} now={now} />}
      </div>
      <p className="unseen said" role="status" />
    </dialog>
  );
}
function useKept(rows: Row[] | null) {
  const [kept, keep] = useState<Row[] | null>(null);
  useEffect(() => { if (rows) keep(rows); }, [rows]);
  return rows ?? kept;
}

type Props = { id: string; c: Row; orders: Row[]; items: Row[]; prices: Row[]; extra: Row[]; alive: { current: boolean }; now: { current: Row | undefined }; close: { current: () => void }; toCart: () => void; leave: (to: string) => void } & Pick<ReturnType<typeof useApp>, "m" | "me" | "act" | "go" | "lang">;
function Popup({ id, c, orders, items, prices, extra, alive, now, close, toCart, leave, m, me, act, lang }: Props) {
  const pending = c.status === "pending", open = (c.method ?? "qr") as How, turn = c.turn ?? 0;
  const [marked, mark] = useState<How>(open);
  const [code, setCode] = useState<PayCode | null>(null);
  const [lost, setLost] = useState(false);
  const [step, setStep] = useState<"" | "switch" | "cancel" | "sold-out">("");
  const [job, setJob] = useState<(Job & { stuck?: boolean }) | null>(null);
  const [wait, setWait] = useState(false);
  const [looked, setLooked] = useState<Date | null>(null);
  const [copied, setCopied] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [request] = useState(() => crypto.randomUUID());
  // Saved, or left for the bank app: from then on this QR may be paid already. Kept over a refresh, for this QR only.
  const memo = `mk-qr-${id}-${turn}`;
  const [used, setUsed] = useState(() => sessionStorage.getItem(memo) === "1");
  const markUsed = () => { sessionStorage.setItem(memo, "1"); setUsed(true); };
  const refresh = () => act(async () => undefined);
  const title = useRef<HTMLHeadingElement>(null), canvas = useRef<HTMLCanvasElement>(null);

  /* ---- asking Stripe ---- */
  const ask = async (j: Job) => {
    setJob(j);
    try { await j.run(); if (alive.current) setJob(null); } catch (e) {
      if (!alive.current) return;
      const why = e instanceof Error ? e.message : "";
      // No answer: nothing has changed, and nobody is asked to pay again until there is one.
      if (["stripe_failed", "stripe_busy", "server_error", "undefined"].includes(why) || e instanceof TypeError || !why) return setJob({ ...j, stuck: true });
      setJob(null);
      if (["sold_out", "not_for_sale", "shop_on_vacation", "cart_empty"].includes(why) && !pending) return setStep("sold-out");
      // Something else about the cart is different now: the buyer looks at it first.
      if (why === "cart_changed" || why === "code_used" || why === "code_gone") { await act(async () => { throw e; }); return leave(`${MARKET_LINKS.shop}/checkout`); }
      await act(async () => { throw e; });
    }
  };
  /** Is the money there? Everything on the screen follows the answer. */
  const look = async () => {
    const said = m.stripe ? await m.sync(me, id) : null;
    if (!alive.current) return said;
    setWait(said === "wait");
    const [x] = await m.q(me, "checkout", [id]);
    if (alive.current && x && sign(x) !== sign(now.current)) await refresh();
    return said;
  };
  const getQr = async () => {
    try { const v = await m.pay(me, id); if (!alive.current) return; setLost(false); setWait(v?.state === "wait"); setCode(v?.state ? null : v); if (v?.state) await refresh(); } catch (e) { if (alive.current) { setLost(true); console.error(e); await look().catch(() => undefined); } }
  };
  useEffect(() => { mark(open); setStep((s) => (s === "switch" ? "" : s)); setCode(null); setLooked(null); setUsed(sessionStorage.getItem(memo) === "1"); if (pending && open === "qr" && m.stripe) void getQr(); }, [c.status, open, turn]);
  useEffect(() => {
    if (c.status === "paid") { sessionStorage.removeItem("mk-pay"); sessionStorage.removeItem(memo); return; }
    const peek = () => void look().catch(() => undefined);
    // Ended? Then make sure at once that it can't be paid any more, or that it was.
    if (c.status !== "pending" && m.stripe) peek();
    const t = setInterval(() => document.hidden || peek(), 5000);
    // A refresh hides the page too, but says so first; only going to another app or tab counts as leaving for the bank.
    let going = false;
    const gone = () => { going = true; };
    const back = () => { if (document.hidden) { if (!going && now.current?.status === "pending" && now.current.method !== "card" && m.stripe) markUsed(); } else peek(); };
    // Back from Stripe's card page with the browser's own Back button: the page comes as it was left.
    const shown = (e: PageTransitionEvent) => { going = false; if (e.persisted) void ask(CHECK); };
    document.addEventListener("visibilitychange", back);
    addEventListener("pageshow", shown); addEventListener("pagehide", gone);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", back); removeEventListener("pageshow", shown); removeEventListener("pagehide", gone); };
  }, [c.status, turn]);
  const CHECK: Job = { words: ["Checking your payment", "กำลังถาม Stripe ว่าเงินเข้าหรือยัง", "Asking Stripe if your money has arrived"], run: look };
  // Coming back from Stripe's card page: ask before showing anything to pay with.
  useEffect(() => { if (pending && open === "card" && c.intent_id && m.stripe) void ask(CHECK); }, []);

  const openCard = async () => {
    const v = await m.pay(me, id);
    if (v?.state) return refresh();
    if (!v?.cardUrl) throw new Error("stripe_failed");
    // Closed in the meantime? Then the buyer stays where they are; the card page waits in the popup.
    if (alive.current) { location.assign(v.cardUrl); await new Promise(() => undefined); }
  };
  const change = (to: How) => ask({
    words: to === "card" ? ["Opening the card page", "กำลังปิด QR เดิมกับ Stripe ก่อน จะได้ไม่จ่ายซ้ำ", "Closing the QR with Stripe first, so you can't pay twice"] : ["Getting a new QR", "กำลังปิดหน้าจ่ายบัตรก่อน แล้วจะออก QR ใหม่ให้", "Closing the card page first, then you get a new QR"],
    run: async () => {
      const said = now.current?.method === to ? null : await m.change(me, id, to);
      if (to === "qr") setFresh(true);
      if (said !== "paid" && to === "card" && m.stripe && alive.current) return openCard();
      await refresh();
    },
  });
  const payCard = () => (open === "card" ? ask({ words: ["Opening the card page", "กำลังเปิดหน้าของ Stripe", "Opening Stripe's page"], run: openCard }) : used ? setStep("switch") : change("card"));
  const cancel = () => ask({ ...CHECK, run: async () => { await m.cancel(me, id); setStep(""); await refresh(); } });
  const again = () => ask({ ...CHECK, run: async () => { const to = await m.again(me, id, request); if (to === id) return refresh(); leave(`${MARKET_LINKS.shop}/pay/${to}`); } });
  const check = () => ask({ ...CHECK, run: async () => { if (!["paid", "wait"].includes(String(await look()))) { setLooked(new Date()); if (pending && open === "qr" && m.stripe) await getQr(); } } });
  const simulate = () => act(() => m.pay(me, id), tx("จ่ายสำเร็จ (จำลอง)", "Paid (simulated)"));

  /* ---- what is on the screen ---- */
  const back = orders.filter((o) => o.back), paid = c.status === "paid";
  const due = extra.filter((x) => x.status === "pending" || x.status === "sent");
  const many = orders.length > 1, nos = orders.map((o) => o.no);
  const screen = job ? (job.stuck ? "stuck" : "busy") : wait && !paid ? "wait" : paid ? (due.length ? "twice" : back.length ? "sold" : "paid") : step === "sold-out" ? step : pending ? step || "pay" : c.status;
  const over = ["paid", "twice", "sold"].includes(screen);
  const toOrder = () => leave(`${MARKET_LINKS.my}/orders${many ? "" : `/${orders[0].id}`}`);
  close.current = () => { if (step === "switch" && !job) return setStep(""); if (step === "cancel" && !job) return setStep(""); if (over) return toOrder(); toCart(); };
  // A new screen is read out from its title.
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; if (screen !== "switch") title.current?.focus({ preventScroll: true }); else document.getElementById("pay-sw")?.focus({ preventScroll: true }); title.current?.closest(".pay")?.scrollTo(0, 0); }, [screen]);

  const price = prices.find((p) => p.method === (paid || !pending ? open : marked));
  const qr = prices.find((p) => p.method === "qr"), cardPrice = prices.find((p) => p.method === "card");
  // Before 022_pay_popup.sql there is one price: the one this payment was made with.
  const bill = price && !paid ? price : { base: c.total_satang - c.bill.fee + c.bill.help, fee: c.bill.fee, help: c.bill.help, total: c.total_satang };
  const card = (paid || !pending ? open : price ? marked : open) === "card";
  const part = shares(orders, bill as Row), more = bill.fee - bill.help;
  const pct = (p: Row) => (((p.total - p.base) / Math.max(1, p.base)) * 100).toFixed(1);
  const orderList = (
    <div className="p-orders">
      <div className="p-lab"><span lang="en">{many ? "Order numbers" : "Order number"}</span><button type="button" className="p-tap" lang="en" aria-label={`${copied ? "Copied" : "Copy"} order number ${nos.join(", ")}`} onClick={async () => { if (await act(() => navigator.clipboard.writeText(nos.join(" ")))) { setCopied(true); setTimeout(() => setCopied(false), 2500); } }}><Ic name={copied ? "check" : "copy"} />{copied ? "Copied" : "Copy"}</button></div>
      {orders.map((o) => <div className="p-item" key={o.id}><img className="p-art" src={o.image} alt="" /><div><strong>{o.no}</strong><span>{o.works} · {o.shop}</span></div>{many && <b>{baht(paid ? o.paid_satang : part[o.id])}</b>}</div>)}
    </div>
  );
  const ref = <Row_ a="Payment ref." b={refOf(id)} look="p-ref" />;
  const billList = (
    <details className="p-bill"><summary lang="en">{paid ? "What you paid for" : "What you pay for"}</summary><dl>
      {items.length > 1 ? items.map((i) => <Row_ key={i.id} a={`${i.title}${i.qty > 1 ? ` × ${i.qty}` : ""}`} b={baht(i.unit * i.qty)} />) : <Row_ a={`${items[0].title}${items[0].qty > 1 ? ` × ${items[0].qty}` : ""}`} b={baht(items[0].unit * items[0].qty)} />}
      {!!c.bill.ship && <Row_ a="Shipping" b={baht(c.bill.ship)} />}
      {!!c.bill.off && <Row_ a={`Code ${c.code}`} sub={tx("SAMECOR ออกให้", "Paid by SAMECOR")} b={`−${baht(c.bill.off)}`} look="p-less" />}
      {!!bill.fee && (card
        ? <Row_ a="Payment fee" sub={<>{!!bill.help && <>{tx(`ค่าบัตร ${baht(bill.fee)} SAMECOR ช่วยออก ${baht(bill.help)}`, `Card fee ${baht(bill.fee)}, SAMECOR pays ${baht(bill.help)}`)}<br /></>}{tx(`ส่วนที่คุณจ่าย ${pct(bill as Row)}% ของ ${baht(bill.base)}`, `Your part is ${pct(bill as Row)}% of ${baht(bill.base)}`)}</>} b={baht(more)} />
        : <Row_ a="Payment fee" sub={tx(`ค่าพร้อมเพย์ ${baht(bill.fee)} ส่วนลด −${baht(bill.help)}`, `PromptPay fee ${baht(bill.fee)}, discount −${baht(bill.help)}`)} b={tx("ฟรี", "Free")} look="p-less" />)}
      <Row_ a="Total" b={baht(bill.total)} look="p-total" />{ref}
    </dl></details>
  );
  const hold = <Note icon="lock">{tx("เราพักเงินไว้จนกว่าคุณจะได้รับงาน", "We hold the money until your artwork arrives")}</Note>;
  const help = <Note icon="chat">{tx("ติดปัญหา ส่งเลขออเดอร์มาที่", "Need help? Send your order number to")}<br /><US /></Note>;
  const wrap = (name: string, body: ReactNode, full?: boolean) => (
    <section className={full ? "pay p-full" : "pay p-slim"} lang={lang === "th" ? "th" : "en"}>
      <header><h2 id="pay-title" ref={title} tabIndex={-1} lang="en">{name}</h2><button type="button" className="p-close" aria-label={pending ? tx("ปิด แล้วจ่ายต่อทีหลังได้", "Close. You can pay later") : tx("ปิด", "Close")} onClick={() => (pending && (step === "switch" || step === "cancel") ? toCart() : close.current())}><Ic name="close" /></button></header>
      {body}
    </section>
  );
  const busy = (w: Job["words"]) => wrap(w[0], <><p className="p-say" role="status">{tx(w[1], w[2])}</p><div className="p-bar" aria-hidden="true"><i /></div>{orderList}</>);

  switch (screen) {
    case "busy": return busy(job!.words);
    case "wait": return busy(["Checking your payment", "Stripe ได้รับแล้ว กำลังยืนยันให้ ไม่ต้องจ่ายซ้ำ", "Stripe has it and is confirming it. Don't pay again"]);
    case "stuck": return wrap("Still checking", <>
      <p className="p-say" role="alert">{tx("Stripe ตอบช้ากว่าปกติ ยังไม่มีอะไรเปลี่ยน", "Stripe is taking longer than usual. Nothing has changed yet.")} <b className="p-nw">{tx("อย่าเพิ่งจ่ายซ้ำ", "Don't pay again")}</b></p>
      {orderList}<div className="p-acts"><B onClick={() => ask({ words: job!.words, run: job!.run })}>Try again</B></div>{help}</>);
    case "paid": return wrap("Payment received", <>
      <div className="p-done"><span className="p-tick"><Ic name="check" /></span><div><p className="p-big">{baht(c.total_satang)}</p><p className="p-mu">{card ? "Visa / Mastercard" : "PromptPay"} · {dayTime(c.paid_at)}{tx(" น.", "")}</p></div></div>
      {orderList}{billList}{hold}
      <Note icon="mail">{tx("ใบเสร็จส่งทางอีเมลแล้ว แยกตามออเดอร์", "Receipts are in your email, one per order")}{!card && <><br />{tx("ลบรูป QR ที่เซฟไว้ได้เลย สแกนซ้ำจะถูกตัดเงินอีก", "Delete the saved QR: scanning it again can charge you again")}</>}</Note>
      <Download items={items} /><div className="p-acts"><B onClick={toOrder}>{many ? "View orders" : "View order"}</B></div></>);
    case "twice": { const sum = due.reduce((n, x) => n + x.amount_satang, 0); return wrap("You paid twice", <>
      <p className="p-say">{tx("เราเก็บไว้ครั้งเดียว อีกครั้งคืนให้เต็มจำนวน", "We keep one payment and refund the other in full")}</p>{orderList}
      <dl><Row_ a={card ? "Paid by card" : "Paid by QR"} b={baht(c.total_satang)} />{due.map((x) => <Row_ key={x.id} a="Paid again" b={baht(x.amount_satang)} />)}<Row_ a="Coming back to you" b={baht(sum)} look="p-total" />{ref}</dl>
      <Note icon="bank">{due.every((x) => x.status === "sent") ? tx("โอนคืนแล้ว", "We have sent it back") : tx("ใส่บัญชีที่ใช้จ่ายในหน้าออเดอร์ เราโอนภายใน 3 วันทำการหลังได้เลขบัญชี", "Add the account you paid from on the order page. We transfer within 3 business days after that")}</Note>
      <div className="p-acts"><B onClick={() => leave(`${MARKET_LINKS.my}/orders/${orders[0].id}`)}>{due.some((x) => x.status === "pending" && !x.to_account) ? "Add refund account" : "View order"}</B></div>{help}</>); }
    case "sold": { const sum = back.reduce((n, o) => n + o.paid_satang, 0), some = back.length < orders.length; return wrap(`Refund ${baht(sum)}`, <>
      <p className="p-say">{some ? tx(`เงินเข้าหลังหมดเวลา งานจาก ${back.map((o) => o.shop).join(", ")} ขายไปแล้ว เราคืนเฉพาะออเดอร์นั้นเต็มจำนวน ที่เหลือยืนยันแล้ว`, `Your payment came after the time was up. The work from ${back.map((o) => o.shop).join(", ")} had sold, so we refund that in full. The rest is confirmed`) : tx("เงินเข้าหลังหมดเวลา และงานขายไปแล้ว คุณได้เงินคืนเต็มจำนวน", "Your payment came after the time was up and the work had sold. You get all of it back")}</p>{orderList}
      <dl><Row_ a="You paid" b={baht(c.total_satang)} /><Row_ a="Refund" sub={some && back.map((o) => o.no).join(" · ")} b={baht(sum)} look="p-total" />{ref}</dl>
      <Note icon={card ? "card" : "bank"}>{card ? tx("คืนเข้าบัตรใบเดิม ไม่ต้องทำอะไร ธนาคารใช้เวลาราว 5–10 วันทำการ", "It goes back to the same card, nothing for you to do. Banks take about 5 to 10 business days") : tx("ใส่บัญชีที่ใช้จ่ายในหน้าออเดอร์ เราโอนภายใน 3 วันทำการหลังได้เลขบัญชี", "Add the account you paid from on the order page. We transfer within 3 business days after that")}</Note>
      <div className="p-acts"><B onClick={() => leave(`${MARKET_LINKS.my}/orders/${back[0].id}`)}>{card ? "View order" : "Add refund account"}</B></div>{help}</>); }
    case "sold-out": return wrap("This work has sold", <>
      <p className="p-say">{many ? tx("มีคนซื้องานบางชิ้นไปก่อน คุณยังไม่ถูกตัดเงิน งานที่เหลือยังอยู่ในตะกร้า", "Someone bought one of these first. You have not been charged, and the rest is still in your cart") : tx("มีคนซื้อไปก่อนระหว่างที่หมดเวลา คุณยังไม่ถูกตัดเงิน", "Someone bought it after your time ran out. You have not been charged")}</p>
      {orderList}<div className="p-acts"><B onClick={toCart}>Back to cart</B></div>{help}</>);
    case "expired": return wrap("Time is up", <>
      <p className="p-say">{tx("เรายังไม่เห็นเงินเข้า งานกลับไปวางขายแล้ว", "We haven't received a payment. The work is back on sale")}</p>
      <Note icon="chat" warn><b>{tx("จ่ายไปแล้ว? อย่าจ่ายซ้ำ", "Already paid? Don't pay again.")}</b> {tx("เงินที่เข้าช้า เราจะยืนยันออเดอร์ หรือคืนให้เต็มถ้างานขายไปแล้ว", "If it arrives late we confirm your order, or refund you in full if the work has sold.")}<br />{card ? tx("ไม่แน่ใจ ดูรายการในแอปบัตรก่อน", "Not sure? Look in your card app first") : tx("ไม่แน่ใจ ดูประวัติในแอปธนาคารก่อน", "Not sure? Look at the history in your bank app first")}</Note>
      {looked && <p className="p-say" role="status"><b>{tx(`เช็กเมื่อ ${timeOnly(looked)} น. ยังไม่พบเงินเข้า เราเช็กต่อให้เอง`, `Checked at ${timeOnly(looked)}: nothing yet. We keep checking`)}</b></p>}
      {orderList}<dl><Row_ a="Total" b={baht(c.total_satang)} look="p-total" />{ref}</dl>
      <div className="p-acts"><B small={tx("จ่ายไปแล้ว", "I have paid")} onClick={check}>Check my payment</B><B line small={tx("ยังไม่ได้จ่าย", "I haven't paid")} onClick={again}>Start a new payment</B></div>{help}
      {!m.stripe && <button type="button" className="p-link" onClick={simulate}>{tx("พรีวิว: ลองเคสเงินเข้าหลังหมดเวลา", "Preview: simulate a late payment")}</button>}</>);
    case "cancelled": return wrap("Payment cancelled", <>
      <p className="p-say">{tx("ของในตะกร้ายังอยู่", "Your cart is still there")}</p>{orderList}
      <Note icon="chat">{tx("ถ้าจ่ายไปก่อนยกเลิก เราจะยืนยันออเดอร์หรือคืนให้เต็ม ติดต่อ", "Paid before you cancelled? We confirm your order or refund you in full. Contact")} <US /></Note>
      <div className="p-acts"><B onClick={toCart}>Back to cart</B></div></>);
    case "cancel": return wrap("Cancel payment?", <>
      <p className="p-say">{open === "card" ? tx("ของจะกลับไปอยู่ในตะกร้า", "The work goes back to your cart") : tx("QR จะปิด และของกลับไปอยู่ในตะกร้า", "The QR closes and the work goes back to your cart")}</p>
      <Note icon="clock" warn>{tx("ถ้าเพิ่งจ่ายไป อย่ากดยกเลิก รอหน้านี้เปลี่ยนเอง", "Just paid? Don't cancel. Wait for this page to change")}</Note>{orderList}
      <div className="p-acts"><B small={tx("ยังไม่ยกเลิก", "Keep this payment")} onClick={() => setStep("")}>Go back</B><B line small={tx("ยังไม่ได้จ่าย", "I haven't paid")} onClick={cancel}>Yes, cancel</B></div></>);
  }

  const data = m.stripe ? code?.data : SAMPLE, image = code?.qr, amount = baht(c.total_satang);
  const picture = data ? <div className="p-qr" role="img" aria-label={tx(`QR พร้อมเพย์ ยอด ${amount}`, `PromptPay QR for ${amount}`)}><QRCodeSVG value={data} level="M" size={260} /></div> : image ? <div className="p-qr"><img src={image} alt={`PromptPay QR ${amount}`} /></div> : null;
  const save = async () => {
    if (!canvas.current) return;
    if (await act(async () => { await saveImage(paint(canvas.current!, c, !m.stripe), `samecor-${refOf(id)}.png`); })) markUsed();
  };
  const demo = (!m.stripe || code?.testUrl) && <p className="p-demo">{m.stripe ? tx("QR ทดสอบ ไม่ตัดเงินจริง", "Test QR, no real money") : tx("QR ตัวอย่าง จ่ายจริงไม่ได้", "Sample QR, it can't be paid")}</p>;
  const payee = <p className="p-payee"><small>{tx("ชื่อผู้รับในแอปธนาคาร รับแทน SAMECOR", "Payee in your bank app, for SAMECOR")}</small><b lang="en">{PAYEE}</b></p>;
  const saver = (look: string) => data ? <button type="button" className={look} lang="en" onClick={() => void save()}><Ic name="save" />Save QR</button> : image ? <a className={look} href={image} target="_blank" rel="noreferrer" onClick={markUsed}><Ic name="save" />Open QR to save</a> : null;
  const test = m.stripe
    ? code?.testUrl && <div className="p-test"><span>{tx("Stripe ทดสอบ", "Stripe test")}</span><a href={code.testUrl} target="_blank" rel="noreferrer" lang="en">Pay on Stripe</a></div>
    : <div className="p-test"><span>{tx("พรีวิว: ข้ามการจ่าย", "Preview: skip paying")}</span><button type="button" lang="en" onClick={() => void simulate()}>Simulate payment</button></div>;
  const no = (x?: Row) => !x?.off_by ? "" : x.off_by === "too_high" ? tx("เกินวงเงิน ฿999,999.99 ต่อครั้ง ทักทีมงาน", "Over ฿999,999.99 at once. Write to us") : x.off_by === "not_yet" ? tx("ยังไม่เปิดรับบัตร", "Cards aren't open yet") : tx(`${x.off_by} รับเฉพาะ PromptPay`, `${x.off_by} takes PromptPay only, so you need a Thai banking app`);
  const stuck = lang !== "th" && !!no(cardPrice) && !no(qr);

  let panel: ReactNode;
  if (screen === "switch") panel = (
    <div className="p-panel p-ask" role="group" aria-labelledby="pay-sw">
      {picture && <div className="p-wide" aria-hidden="true">{picture}</div>}
      <p id="pay-sw" className="p-sw" tabIndex={-1}><b>{tx("สแกน QR จ่ายไปแล้วหรือยัง", "Did you already pay with the QR?")}</b><br />{tx("ถ้าจ่ายแล้ว รอหน้านี้เปลี่ยนเอง อย่าจ่ายบัตรซ้ำ", "If you did, wait for this page to change. Don't pay again by card")}</p>
      <B small={tx("จ่ายแล้ว หรือจะใช้ QR", "I paid, or I'll use it")} onClick={() => { mark("qr"); setStep(""); }}>Keep QR</B>
      <B line small={tx("ยังไม่ได้จ่าย ปิด QR นี้", "I haven't paid. Close the QR")} onClick={() => { setStep(""); return change("card"); }}>Pay {baht(cardPrice?.total ?? 0)} by card</B>
    </div>
  );
  else if (card) panel = (
    <div className="p-panel"><CardArt />
      <p className="p-payee"><b lang="en">Visa · Mastercard</b><small>{tx("กรอกบนหน้าของ Stripe เราไม่เห็นเลขบัตร", "Enter it on Stripe's page. We never see your card")}</small></p>
      {m.stripe || open === "qr" ? <B onClick={payCard}>Pay {baht(bill.total)} by card</B> : test}
      <p className="p-mu">{+pct(bill as Row) >= 4 && <>{tx("ค่าบัตรมีส่วนคงที่ราว ฿10 ออเดอร์เล็กจึง % สูงกว่า", "Card costs include about ฿10 fixed, so small orders show a higher %")}<br /></>}{tx("ถ้าได้เงินคืน ค่าบัตรที่จ่ายเพิ่มคืนตามสัดส่วน", "Charged in Thai baht, your bank may add a conversion fee. If you get a refund, the extra comes back in proportion")}</p>
    </div>
  );
  else if (open === "card") panel = <div className="p-panel p-plain"><p>{tx("หน้าจ่ายบัตรจะปิด รูป QR เก่าใช้ไม่ได้แล้ว", "The card page closes. The old QR picture no longer works")}</p><B onClick={() => change("qr")}>Get a new QR</B></div>;
  else if (no(qr)) panel = <div className="p-panel p-plain"><p>{no(qr)}</p><p className="p-mu"><US /></p></div>;
  else if (!picture) panel = <div className="p-panel p-plain"><p role="status">{lost ? tx("ยังไม่ได้ QR ลองอีกครั้ง", "We didn't get a QR. Try again") : tx("กำลังขอ QR", "Getting your QR")}</p>{lost && <B line onClick={getQr}>Try again</B>}</div>;
  else if (used) panel = (
    <div className="p-panel p-saved">
      <div className="p-mini">{picture}<div>{demo}{payee}{saver("p-tap")}</div></div>
      <ol className="p-next">
        <li><span>{tx("เปิดแอปธนาคาร กดสแกน เลือกรูปที่เซฟ", "Open your bank app, tap scan, pick the saved picture")}</span></li>
        <li><span>{tx(`ชื่อผู้รับกับยอด ${amount} ต้องตรง ไม่ตรงอย่าโอน`, `The payee and ${amount} must match. If not, don't pay`)}</span></li>
        <li><span>{tx("จ่ายแล้วกลับมาหน้านี้", "Pay, then come back here")}</span></li>
      </ol>
      {looked && <p role="status"><b>{tx(`เช็กเมื่อ ${timeOnly(looked)} น. ยังไม่พบเงินเข้า รอได้ อย่าจ่ายซ้ำ`, `Checked at ${timeOnly(looked)}: nothing yet. You can wait. Don't pay again`)}</b></p>}
      <B small={tx("จ่ายแล้ว", "I have paid")} onClick={check}>Check my payment</B>{test}
    </div>
  );
  else panel = (
    <div className="p-panel">{picture}{demo}
      {fresh && <p><b>{tx("QR ใหม่ รูปเก่าใช้ไม่ได้แล้ว", "New QR. The old picture no longer works")}</b></p>}
      {payee}{saver("p-main")}
      <p className="p-mu">{tx("จ่ายครั้งเดียว แล้วหน้านี้เปลี่ยนเอง ไม่ต้องส่งสลิป", "Pay once. This page moves on by itself, no slip needed")}</p>{test}
    </div>
  );
  const option = (how: How, name: string, p: Row, tag: string) => (
    <label className={no(p) ? "p-opt p-dis" : "p-opt"}>
      <input type="radio" name="pay-how" value={how} checked={marked === how} disabled={!!no(p)} onChange={() => { mark(how); setStep(""); }} />
      <span className="p-dot" aria-hidden="true" /><span className="p-what"><b lang="en">{name}</b><span className={how === "qr" && !no(p) ? "p-tag p-free" : "p-tag"}>{no(p) || tag}</span></span>{!no(p) && <span className="p-sum">{baht(p.total)}</span>}
    </label>
  );
  return wrap("Payment", <div className="p-cols">
    <div className="p-a">
      <p className="p-big">{baht(bill.total)}</p><Due c={c} done={() => void look().catch(() => undefined)} />
      {qr && cardPrice && <fieldset><legend lang="en">Pay with</legend><div className="p-opts">
        {option("qr", "PromptPay QR", qr, tx("ไม่มีค่าธรรมเนียม", no(cardPrice) ? "No fee" : "No fee, needs a Thai banking app"))}
        {option("card", "Credit / debit card", cardPrice, tx(`จ่ายเพิ่ม ${baht(cardPrice.total - cardPrice.base)} (${pct(cardPrice)}%)`, `You pay ${baht(cardPrice.total - cardPrice.base)} more (${pct(cardPrice)}%)`))}
      </div></fieldset>}
    </div>
    <div className="p-b">{panel}</div>
    <div className="p-c">{orderList}{billList}{hold}
      <Note icon="chat">{tx("จ่ายแล้วหน้านี้ไม่เปลี่ยนใน 5 นาที", "Paid, but nothing changed after 5 minutes?")} <b className="p-nw">{tx("อย่าจ่ายซ้ำ", "Don't pay again.")}</b><br />{tx("ส่งเลขออเดอร์มาที่", "Send your order number to")} <US /></Note>
      {stuck && <B line small="I can't use PromptPay" onClick={cancel}>Back to cart</B>}
      <button type="button" className="p-link" lang="en" onClick={() => setStep("cancel")}>Cancel payment</button>
    </div>
    {data && <QRCodeCanvas ref={canvas} value={data} level="M" marginSize={2} size={760} style={{ display: "none" }} />}
  </div>, true);
}

/** A payment somebody left open: the way back to it. In the cart it also notices when the money arrives. */
export function Unpaid({ watch }: { watch?: boolean }) {
  const { m, me, go } = useApp();
  const navigate = useNavigate();
  const c = useRows(me ? "openCheckout" : null, [me])?.[0];
  const to = c && `${MARKET_LINKS.shop}/pay/${c.id}`;
  useEffect(() => {
    if (!watch || !c || !m.stripe) return;
    const t = setInterval(() => document.hidden || void m.sync(me, c.id).then((s) => { if (s === "paid") navigate(to!, { state: OVER }); }, () => undefined), 8000);
    return () => clearInterval(t);
  }, [watch, c?.id]);
  if (!c) return null;
  return (
    <div className="banner pay-wait">
      <span>Payment waiting · {baht(c.total_satang)}{c.nos && <small>{c.nos}</small>}<small>{tx(`จองงานไว้ให้ถึง ${timeOnly(c.expires_at)} น.`, `Held until ${timeOnly(c.expires_at)} Bangkok time`)}</small><small>{tx("จ่ายแล้ว? อย่าจ่ายซ้ำ รอหน้านี้เปลี่ยนเอง", "Already paid? Don't pay again. This page moves on by itself")}</small></span>
      <button type="button" className="btn main" onClick={() => (watch ? navigate(to!, { state: OVER }) : go(to!))}>Continue</button>
    </div>
  );
}

/** Pay by, and how long is left, on the server's clock. Said aloud at five minutes and at one. */
function Due({ c, done }: { c: Row; done: () => void }) {
  const left = useLeft(c.expires_at, done), soon = left <= 300;
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return <>
    <p className={soon ? "p-due p-soon" : "p-due"}>{soon && <><b>{tx("ใกล้หมดเวลา", "Almost out of time")}</b> · </>}{tx(`จ่ายภายใน ${timeOnly(c.expires_at)} น. · เหลือ ${time}`, `Pay by ${timeOnly(c.expires_at)} Bangkok time · ${time} left`)}</p>
    <p className="unseen" role="status">{left <= 60 ? tx("เหลือ 1 นาที", "1 minute left") : soon ? tx("เหลือ 5 นาที", "5 minutes left") : ""}</p>
  </>;
}
function useLeft(until: string, done: () => void): number {
  const { m, now, act } = useApp();
  const seen = useMemo(() => Date.now(), [now]);
  const [, beat] = useState(0);
  const left = Math.max(0, Math.ceil((+new Date(until) - +now - (Date.now() - seen)) / 1000));
  useEffect(() => { const t = setInterval(() => beat((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  // At zero our server asks Stripe one last time, then frees the works.
  useEffect(() => { if (!left) { if (m.stripe) done(); else void act(() => m.tick()); } }, [!left]);
  return left;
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
export async function saveImage(pic: HTMLCanvasElement, name: string): Promise<"shared" | "file"> {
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
