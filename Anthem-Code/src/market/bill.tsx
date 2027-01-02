import type { ReactNode } from "react";
import type { Row } from "./market";
import type { Topic } from "./guide";
import { Icon, Info } from "./ui";
import { baht, tx } from "./words";

const signed = (n: number) => (n < 0 ? `−${baht(-n)}` : baht(n));
export type BillGroup = { title: string; sum: number; lines?: [label: string, satang: number][]; note?: string; info?: Topic; free?: boolean; less?: boolean; open?: boolean };

/** A bill in a few big lines; each opens to show what it is made of. `open` = everything shown, for papers. */
export function Bill({ groups, total, label = "Total", open, children }: { groups: BillGroup[]; total: number; label?: string; open?: boolean; children?: ReactNode }) {
  return (
    <div className="bill">
      {groups.map((g) => {
        const sum = <b className={g.less ? "minus" : ""}>{g.free ? tx("ฟรี", "Free") : signed(g.sum)}</b>;
        if (!g.lines?.length && !g.note) return <div className="bill-row" key={g.title}><span>{g.title}</span>{sum}</div>;
        return (
          <details key={g.title} open={open || g.open}>
            <summary><span>{g.title}<Icon name="down" /></span>{sum}</summary>
            <dl>{g.lines?.map(([k, n], i) => <div key={k + i}><dt>{k}</dt><dd className={n < 0 ? "minus" : ""}>{signed(n)}</dd></div>)}</dl>
            {g.note && <p className="th">{g.note}{g.info && <Info about={g.info} />}</p>}
          </details>
        );
      })}
      <div className="total"><span>{label}</span><b>{baht(total)}</b></div>
      {children}
    </div>
  );
}

const times = (i: Row) => `${i.title}${i.qty > 1 ? ` × ${i.qty}` : ""}`;
/** At the full price; what a shop's code took off has its own line. */
export const worksGroup = (items: Row[]): BillGroup => ({ title: "Works", sum: items.reduce((n, i) => n + (i.list ?? i.unit) * i.qty, 0), lines: items.map((i) => [times(i), (i.list ?? i.unit) * i.qty]) });
export const saleGroup = (code: string, off: number): BillGroup[] => off ? [{ title: `Shop coupon ${code}`, sum: -off, less: true }] : [];
/** `off` = what our code pays of it, `sale` = what the shop's coupon does. Each has a line of its own, so it shows without opening anything. */
export function shippingGroup(items: Row[], ship: number, off = 0, code = "", sale = 0, saleCode = ""): BillGroup[] {
  const lines = items.filter((i) => i.ship).map((i) => [times(i), i.ship] as [string, number]);
  return ship ? [
    { title: "Shipping", sum: ship, lines: lines.reduce((n, l) => n + l[1], 0) === ship ? lines : undefined },
    ...(sale ? [{ title: `Shipping coupon ${saleCode}`, sum: -sale, less: true }] : []), ...(off ? [{ title: `Code ${code}`, sum: -off, less: true }] : []),
  ] : [];
}
/** PromptPay costs the buyer nothing: we pay it. A card's fee is theirs; `help` is what we paid of it on orders from before 024_first_free.sql. */
export const feeGroup = (fee: number, help: number, card: boolean): BillGroup[] => fee ? [{
  title: "Payment fee", sum: fee - help, free: fee === help, lines: [[card ? "Card payment fee" : "PromptPay payment fee", fee], ...(help ? [[card ? "Paid by SAMECOR" : "PromptPay discount", -help] as [string, number]] : [])],
}] : [];

/** By card: what comes back of the buyer's fee when `satang` of the order is refunded. The same sum as part_pay() in 022_pay_popup.sql. */
export const feeBack = (o: Row, satang: number) => o.method !== "card" ? 0 : o.back_fee || Math.round(((o.fee_satang - o.help_satang) * satang) / Math.max(1, o.goods_satang + o.shipping_satang - o.off_satang));

/** One order, as its buyer, its artist or our team sees it. An order's own amounts are what is left after a part refund, so that is added back first. */
export function OrderBill({ o, as }: { o: Row; as: "buyer" | "shop" | "admin" }) {
  const cut = o.ship_sale ?? 0, fee = o.back_fee ?? 0, ship = o.shipping_satang + o.back_ship_satang + cut;
  const back: BillGroup[] = o.back_satang ? [{ title: "Refund to the buyer", sum: -o.back_satang, ...(o.back_ship_satang ? { lines: [["Works", o.back_ship_satang - o.back_satang], ["Shipping", -o.back_ship_satang]] as [string, number][] } : {}) }] : [];
  if (as === "shop") {
    const [s, ...less] = shippingGroup(o.items, ship, 0, "", cut, o.ship_code);
    return (
      <Bill label="You get" total={o.net_satang} groups={[
        worksGroup(o.items), ...saleGroup(o.sale_code, o.sale ?? 0),
        ...(s ? [{ ...s, note: o.off_satang ? tx(`ลูกค้าใช้โค้ดลดค่าส่ง ${baht(o.off_satang)} เราออกให้ คุณได้เต็ม`, `The buyer used a code for ${baht(o.off_satang)}. We pay it, you get all of it`)  : undefined }, ...less] : []),
        ...back,
        { title: "SAMECOR fee", sum: -o.commission_satang, note: o.commission_satang ? tx("รวมค่ารับชำระเงินแล้ว ไม่มีค่าอื่น", "Payment costs included, nothing else to pay") : tx("ฟรี อยู่ในยอดขายส่วนแรกของร้าน", "Free: part of your shop's first sales"), info: "commission" },
      ]} />
    );
  }
  const card = o.method === "card";
  // By card, the fee on what is refunded goes back too. That part is ours, not the artist's.
  if (back[0] && fee) Object.assign(back[0], { sum: back[0].sum - fee, lines: [...(back[0].lines ?? [["Works", back[0].sum]]), ["Card fee, its share", -fee]] });
  const bill = <Bill label={o.back_satang ? "Paid, after refund" : "Total"} total={o.paid_satang} groups={[worksGroup(o.items), ...saleGroup(o.sale_code, o.sale ?? 0), ...shippingGroup(o.items, ship, o.off_satang, o.code, cut, o.ship_code), ...feeGroup(o.fee_satang + fee, o.help_satang, card), ...back]} />;
  if (as === "buyer" || o.money === "refunded" || o.money === "none") return bill;
  return <>{bill}<Bill label="Left for us" total={o.commission_satang - o.help_satang - o.off_satang - fee} groups={[
    { title: "Our fee", sum: o.commission_satang }, ...(o.help_satang ? [{ title: card ? "Our part of the card fee" : "PromptPay fee", sum: -o.help_satang }] : []), ...(fee ? [{ title: "Card fee given back", sum: -fee }] : []), ...(o.off_satang ? [{ title: `Code ${o.code}`, sum: -o.off_satang }] : []),
  ]} /><Bill label="Artist gets" total={o.net_satang} groups={[]} /></>;
}
