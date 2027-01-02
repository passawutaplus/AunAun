import { Card, Icon, Info, useRows } from "./ui";
import { baht, dayYear, tx } from "./words";

/** What we take, and how much a shop can still sell for nothing. In satang; 100 bps = 1 %. */
export type Fee = { free: number; days: number | null; free_left: number; until: string | null; bps: number; later: { at: string; bps: number }[] };
/** Until 024_first_free.sql is installed: 10 % of everything. */
const OLD: Fee = { free: 0, days: null, free_left: 0, until: null, bps: 1000, later: [] };

/** Rates change on 1 January, Bangkok time. */
export const year = (d: string) => new Date(d).toLocaleDateString(tx("th-TH", "en-GB"), { year: "numeric", timeZone: "Asia/Bangkok" }).replace(/^\D+/, tx("ปี ", ""));
export const feeOn = (price: number, fee: Fee) => Math.round((Math.max(price - fee.free_left, 0) * fee.bps) / 10000);
export function useFee(): Fee {
  return (useRows("feeNow")?.[0] as Fee | undefined) ?? OLD;
}

/** For a page that says nothing else about our fee: a link to the popup below. */
export function FeeInfo() {
  const fee = useFee();
  return <Info about="commission" label={fee.free && fee.days === 365 ? "No fee in your first year" : "What SAMECOR takes"} />;
}

/** In the wallet and on My Store's first page: how far this shop is through its free part. */
export function FreePart() {
  const fee = useFee();
  if (!fee.free) return null;
  const sold = fee.free - fee.free_left, after = `${fee.bps / 100}%`;
  const left = fee.until ? Math.max(Math.ceil((+new Date(fee.until) - Date.now()) / 864e5), 0) : 0;
  return (
    <Card title={fee.free_left ? `Your first ${baht(fee.free)} is free` : `SAMECOR fee ${after}`} info="commission">
      {fee.free_left > 0 && <><progress className="free-part" value={sold} max={fee.free} aria-label={`${baht(sold)} of ${baht(fee.free)} sold`} />
        <p>{tx(`เหลืออีก ${baht(fee.free_left)} ที่ไม่มีค่าธรรมเนียม`, `${baht(fee.free_left)} more without a fee`)}</p>
        {fee.days && <p>{fee.until ? tx(`เหลือเวลา ${left} วัน ถึง ${dayYear(fee.until)}`, `${left} ${left === 1 ? "day" : "days"} left, until ${dayYear(fee.until)}`) : tx(`เริ่มนับ ${fee.days} วันเมื่อขายได้ชิ้นแรก`, `Your ${fee.days} days start with your first sale`)}</p>}</>}
      <p className="th">{fee.free_left > 0 ? tx(`หลังจากนั้นคิด ${after}`, `After that ${after}`) : tx("ใช้สิทธิ์ฟรีครบแล้ว", "Your free part is used up")}{fee.later.map((r) => ` · ${year(r.at)}: ${r.bps / 100}%`)}</p>
    </Card>
  );
}

/** The popup behind every i next to our fee: when the free part ends, and what each year costs. */
export function FeeRule() {
  const fee = useFee();
  const ends: [icon: string, what: string, how: string][] = [["shop", tx(`ขายครบ ${baht(fee.free)}`, `${baht(fee.free)} sold`), tx("นับเฉพาะราคางาน", "Only the works count")]];
  if (fee.days) ends.unshift(["calendar", tx(`ครบ ${fee.days} วัน`, `${fee.days} days`), tx("นับจากขายชิ้นแรก", "From your first sale")]);
  else ends.push(["forever", tx("ไม่จำกัดเวลา", "No time limit"), tx("กี่ปีก็ได้", "However long it takes")]);
  const rates = [{ at: new Date().toISOString(), bps: fee.bps }, ...fee.later];
  return (
    <div className="g-fee">
      {fee.free > 0 && <>
        <p>{fee.days === 365 ? tx("ขายปีแรก ไม่มีค่าธรรมเนียม", "No fee in your first year of sales") : tx("ช่วงแรก ไม่มีค่าธรรมเนียม", "No fee to begin with")}</p>
        <ul data-or={fee.days ? tx("หรือ", "or") : ""}>{ends.map(([icon, what, how]) => <li key={icon}><span><Icon name={icon} /></span>{what}<small>{how}</small></li>)}</ul>
        <small>{fee.days ? tx("ถึงอันไหนก่อน ช่วงฟรีจบตรงนั้น", "Whichever comes first ends the free part") : tx("ช่วงฟรีจบเมื่อขายครบเท่านั้น", "Only selling that much ends the free part")}</small>
      </>}
      <table>
        <thead><tr><th scope="col">{tx("ช่วง", "When")}</th><th scope="col">{tx("เราเก็บ", "We take")}</th><th scope="col">{tx("ขาย ฿1,000 ได้", "฿1,000 gives")}</th></tr></thead>
        <tbody>
          {fee.free > 0 && <tr className="free"><th scope="row"><Icon name="gift" />{tx("ช่วงฟรี", "Free")}</th><td>{tx("ฟรี", "Free")}</td><td>{baht(100000)}</td></tr>}
          {rates.map((r, i) => <tr key={r.at}><th scope="row">{i === rates.length - 1 ? tx(`${year(r.at)} ขึ้นไป`, `${year(r.at)} on`) : year(r.at)}</th><td>{r.bps / 100}%</td><td>{baht(100000 - r.bps * 10)}</td></tr>)}
        </tbody>
      </table>
      <ul className="how-paid">
        <li><Icon name="qr" /><span>QR<small>{tx("ฟรี", "Free")}</small></span></li>
        <li><Icon name="card" /><span>Card<small>{tx("ลูกค้าจ่าย", "Buyer pays")}</small></span></li>
      </ul>
    </div>
  );
}
