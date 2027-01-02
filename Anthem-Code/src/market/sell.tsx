import { useEffect, useRef, useState, type ReactNode } from "react";
import { MARKET_LINKS } from "./flag";
import { FeeInfo, feeOn, useFee, year } from "./fee";
import { Btn, Icon, Info, useApp } from "./ui";
import { baht, tx } from "./words";
import "./sell.css";

const pic = (n: string) => `/images/market/${n}.webp`;

/** One part of the page: big words, one line under them, a picture. It comes in once it is on the screen. */
function Part({ words, strong, text, children, className = "", h1 }: { words: string; strong: string; text: string; children: ReactNode; className?: string; h1?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  const H = h1 ? "h1" : "h2";
  return <section ref={ref} className={`si ${className}${on ? " on" : ""}`}><div className="si-say"><H>{words}<br /><b>{strong}</b></H><p>{text}</p></div>{children}</section>;
}

/** My Store before there is a store: what selling here is, on one page to scroll, in the look of the app's first-open intro (shell/AppIntro). */
export function SellIntro({ onApply }: { onApply: () => void }) {
  const { me, go } = useApp();
  const start = <div className="acts"><Btn onClick={onApply}>{me ? "Apply to sell" : "Log in to apply"}<Icon name="right" /></Btn><FeeInfo /></div>;
  const price = 129000, ship = 8000;
  // Before there is a shop, all of the free part is left.
  const fee = useFee(), takes = feeOn(price, fee), pct = (bps: number) => `${bps / 100}%`;
  return (
    <div className="sell-intro">
      <Part h1 className="si-hero" words="Your art deserves" strong="a new home." text={tx("เปิดร้านขายต้นฉบับและพริ้นท์ของคุณ เราดูแลเรื่องเงินให้", "Open a store for your originals and prints. We take care of the money")}>
        <div className="si-wall" aria-hidden="true">
          {[["mock-11", "suns", "mock-33"], ["mock-52", "vessel", "mock-24"], ["tide", "mock-72", "mock-41"]].map((col, i) => <div key={i}>{col.map((n) => <img key={n} src={pic(n)} alt="" />)}</div>)}
          <span className="si-chip a"><i />Sold {baht(price)}</span>
          <span className="si-chip b"><Icon name="heart" />128</span>
        </div>
        {start}
      </Part>

      <Part words={fee.free ? "Keep all of" : "You keep"} strong={fee.free ? `your first ${baht(fee.free)}.` : `${pct(10000 - fee.bps)}.`} text={fee.free
        ? tx(`${fee.days ? `ใช้ได้ ${fee.days} วันนับจากขายชิ้นแรก` : "ไม่มีวันหมดอายุ"} หลังจากนั้นคิด ${pct(fee.bps)}${fee.later.map((r) => ` ปี ${year(r.at).replace(/\D/g, "")} ${pct(r.bps)}`).join("")} ค่าส่งเป็นของคุณเต็มจำนวน`, `${fee.days ? `For ${fee.days} days from your first sale` : "It never runs out"}. After that we take ${pct(fee.bps)}${fee.later.map((r) => `, ${pct(r.bps)} from ${year(r.at)}`).join("")}. All of the shipping is yours`)
        : tx(`เราหัก ${pct(fee.bps)} รวมค่ารับชำระเงินแล้ว ค่าส่งเป็นของคุณเต็มจำนวน`, `Our ${pct(fee.bps)} includes the payment costs. All of the shipping is yours`)}>
        <div className="si-card si-money">
          <div className="si-row"><img src={pic("suns")} alt="" /><span><b>Suns, A3 print</b><small>{baht(price)} + {tx("ค่าส่ง", "shipping")} {baht(ship)}</small></span></div>
          <div className="si-bar" aria-hidden="true"><i />{takes > 0 && <i />}</div>
          <dl><div><dt>You get</dt><dd>{baht(price - takes + ship)}</dd></div><div><dt>SAMECOR fee<Info about="commission" /></dt><dd>{baht(takes)}</dd></div></dl>
        </div>
      </Part>

      <Part words="List it once," strong="sell every size." text={tx("ใส่รูป ราคา ขนาด สี ระบบนับสต๊อกและออกใบรับรองให้", "Pictures, price, sizes, colours. We count the stock and issue the certificates")}>
        <div className="si-card si-list">
          <img src={pic("tide")} alt="" />
          <div><b>Tide</b><small>Edition of 50 · 12 left</small>
            <span className="si-sizes" aria-hidden="true"><i>A4</i><i className="sel">A3</i><i>A2</i></span>
            <strong>{baht(89000)}</strong></div>
          <span className="si-cert"><Icon name="badge" />Certificate No. 38 / 50</span>
        </div>
      </Part>

      <Part words="Ship it," strong="get paid." text={tx("ลูกค้าจ่ายก่อนเสมอ ของถึงแล้วเงินเข้ากระเป๋า กดถอนแล้วโอนให้ใน 3 วัน", "Buyers always pay first. Once it arrives the money is in your wallet, and we transfer it within 3 days")}>
        <ol className="si-steps">
          {([["wallet", tx("ลูกค้าจ่ายแล้ว", "Paid by the buyer"), "Order"], ["truck", tx("แพ็กแล้วใส่เลขพัสดุ", "Pack it, add the number"), "Ship"], ["bank", tx("เงินเข้าบัญชีคุณ", "Money in your account"), "Paid"]] as const).map(([icon, say, name]) => <li key={name}><i><Icon name={icon} /></i><b>{name}</b><small>{say}</small></li>)}
        </ol>
      </Part>

      <Part className="si-end" words="Open" strong="your store." text={tx("ใช้บัตรประชาชนและบัญชีธนาคาร รู้ผลภายใน 2 วันทำการ", "With your ID and a bank account. You hear from us within 2 business days")}>
        <div className="si-foot">{start}<button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/rules/selling`)}>Selling rules</button></div>
      </Part>
    </div>
  );
}
