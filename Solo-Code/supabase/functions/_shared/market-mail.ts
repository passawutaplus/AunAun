// The mail that carries a marketplace receipt. The same document is in the person's back office.
import { blocks, esc, layoutV2, V2 } from "./samecor-email-v2.ts";
import { baht } from "./market-line.ts";

export type MarketDoc = {
  no: string;
  kind: "receipt" | "fee" | "payout" | "refund" | "statement";
  total_satang: number;
  issued_at: string;
  data: {
    from: { name: string; tax_id: string; address: string };
    to: string;
    lines: [string, number][];
    order?: string;
    seller?: string;
    reference?: string;
    bank?: string;
    cancels?: string;
    from_day?: string;
    to_day?: string;
  };
};
const KINDS: Record<MarketDoc["kind"], [string, string, string]> = {
  receipt: ["Receipt", "ใบเสร็จรับเงิน เก็บไว้เป็นหลักฐานการซื้อ", "orders"],
  fee: ["Commission receipt", "ใบเสร็จค่าคอมมิชชัน ใช้เป็นค่าใช้จ่ายของร้านได้", "wallet"],
  payout: ["Transfer note", "เราโอนเงินให้แล้ว", "wallet"],
  refund: ["Refund note", "เราคืนเงินให้แล้ว", "orders"],
  statement: ["Monthly statement", "สรุปเงินของร้านทั้งเดือน", "wallet"],
};
const day = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

export function documentMail(
  d: MarketDoc,
  site: string,
): { subject: string; html: string; text: string } {
  const [title, about, tab] = KINDS[d.kind];
  const amount = (n: number) => (n < 0 ? `−${baht(-n)}` : baht(n));
  const total = d.kind === "statement" ? "Balance" : "Total";
  const facts: [string, string][] = [
    ["No.", d.no],
    ["Date", day(d.issued_at)],
    ["For", d.data.to],
    ...(d.data.seller ? [["Sold by", d.data.seller] as [string, string]] : []),
    ...(d.data.order ? [["Order", d.data.order] as [string, string]] : []),
    ...(d.data.from_day && d.data.to_day
      ? [["Period", `${day(d.data.from_day)} – ${day(d.data.to_day)}`] as [string, string]]
      : []),
    ...(d.data.bank ? [["To account", d.data.bank] as [string, string]] : []),
    ...(d.data.reference ? [["Bank reference", d.data.reference] as [string, string]] : []),
    ...(d.data.cancels ? [["Refers to", d.data.cancels] as [string, string]] : []),
  ];
  const tr = ([k, v]: [string, string], strong = false) =>
    `<tr><td style="padding:8px 0;border-top:1px solid ${V2.line};font-size:14px;color:${strong ? V2.ink : V2.mute}">${esc(k)}</td>` +
    `<td align="right" style="padding:8px 0;border-top:1px solid ${V2.line};font-size:14px;color:${V2.ink};${strong ? "font-weight:500" : ""}">${esc(v)}</td></tr>`;
  const table = (rows: string) =>
    blocks.raw(
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows}</table>`,
    );
  const lines = d.data.lines.map(([k, n]) => [k, amount(n)] as [string, string]);
  const href = `${site}/market${tab === "wallet" ? "/my-shop/wallet" : "/my/orders"}`;
  const issuer = [
    d.data.from.name,
    d.data.from.tax_id && `Tax ID ${d.data.from.tax_id}`,
    d.data.from.address,
  ]
    .filter(Boolean)
    .join(" · ");
  const bodyRows =
    blocks.overline("Preview · test money") +
    blocks.title(title) +
    blocks.p(esc(about)) +
    table(facts.map((f) => tr(f)).join("")) +
    table(lines.map((l) => tr(l)).join("") + tr([total, amount(d.total_satang)], true)) +
    blocks.button("Open in your account", href) +
    blocks.small(`${esc(issuer)}<br/>เอกสารทดสอบ ไม่ใช่ใบกำกับภาษี`);
  const plain = [
    title,
    about,
    ...facts.map((f) => f.join(": ")),
    ...lines.map((l) => l.join(": ")),
    `${total}: ${amount(d.total_satang)}`,
    href,
    issuer,
    "เอกสารทดสอบ ไม่ใช่ใบกำกับภาษี",
  ].join("\n");
  return {
    subject: `[Preview] ${title} ${d.no}`,
    ...layoutV2({ preview: `${title} ${d.no} · ${amount(d.total_satang)}`, bodyRows, text: plain }),
  };
}
