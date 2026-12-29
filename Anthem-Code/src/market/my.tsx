import { useState } from "react";
import { AddressBook } from "./address";
import { Grid } from "./buyer";
import { Latest, Messages } from "./chat";
import { Docs, ReceiptName } from "./docs";
import { MARKET_LINKS } from "./flag";
import { NotifySettings } from "./notify";
import { OrderPage, OrderRow, OrderTable } from "./order";
import { Unpaid } from "./pay";
import { Likes } from "./social";
import { Btn, Card, Elsewhere, Empty, LoginFirst, useApp, useRows } from "./ui";
import type { Row } from "./market";
import { baht, copyNo, tx } from "./words";

/** My Shopping: everything a buyer comes back to. Apart from My Studio (posting works) and My Store (selling). */
export function MyApp() {
  const { me, path } = useApp();
  if (!me) return <LoginFirst title="Log in first" text={tx("ดูออเดอร์ ข้อความ และใบเสร็จของคุณ", "To see your orders, messages and receipts")} />;
  switch (path[0]) {
    case "orders": return path[1] ? <OrderPage id={path[1]} /> : <Orders />;
    case "receipts": return <Docs name="myDocs" args={[me, "buyer"]} title="Receipts" tools={<NameOnReceipts />} empty={tx("ยังไม่มีใบเสร็จ", "No receipts yet")} />;
    case "certificates": return <Certificates />;
    case "likes": return <Likes grid={(rows) => <Grid rows={rows} />} />;
    case "messages": return <Messages side="buyer" />;
    case "addresses": return <AddressBook side="buyer" />;
    case "notifications": return <NotifySettings />;
    default: return <Overview />;
  }
}

const NameOnReceipts = () => {
  const [open, setOpen] = useState(false);
  return <p><button type="button" className="link" onClick={() => setOpen(true)}>Name on receipts</button>{open && <ReceiptName onClose={() => setOpen(false)} />}</p>;
};

const GROUPS: [string, string, string[]][] = [
  ["packing", "Preparing", ["paid", "preparing"]],
  ["way", "On the way", ["shipped"]],
  ["receive", "To receive", ["delivered"]],
  ["problem", "Problems", ["disputed"]],
  ["done", "Finished", ["received", "completed", "cancelled", "refunded"]],
];
const inGroup = (key: string, status: string) => !key || !!GROUPS.find((g) => g[0] === key)?.[2].includes(status);

/** Money we can't send back until the buyer says where to. */
const Owed = ({ rows }: { rows: Row[] }) => {
  const { go } = useApp();
  const o = rows.find((r) => r.owed);
  if (!o) return null;
  const sum = rows.reduce((n, r) => n + (r.owed ?? 0), 0);
  return <div className="banner"><span>{tx(`ใส่บัญชีเพื่อรับเงินคืน ${baht(sum)}`, `Add your account to get ${baht(sum)} back`)}<small>{o.no}</small></span><Btn onClick={() => go(`orders/${o.id}`)}>Add account</Btn></div>;
};

function Overview() {
  const { me, go } = useApp();
  const rows = useRows("buyerOrders", [me]);
  if (!rows) return null;
  const open = rows.filter((o) => !inGroup("done", o.status));
  return (
    <div className="stack">
      <Unpaid />
      <Owed rows={rows} />
      <section className="card tiles">
        {GROUPS.slice(0, 4).map(([k, l]) => <button type="button" key={k} onClick={() => go(`orders?show=${k}`)}><b>{rows.filter((o) => inGroup(k, o.status)).length}</b><small>{l}</small></button>)}
      </section>
      <Card title="Orders in progress" info="receiving">
        {open.length ? <OrderTable>{open.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</OrderTable>
          : <div className="quiet"><p className="th">{tx("ไม่มีออเดอร์ค้าง", "Nothing on its way")}</p><Btn kind="line" onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn></div>}
      </Card>
      <Latest side="buyer" />
      <Elsewhere />
    </div>
  );
}

function Orders() {
  const { me, go } = useApp();
  const [show, setShow] = useState(() => new URLSearchParams(location.search).get("show") ?? "");
  const rows = useRows("buyerOrders", [me]);
  if (!rows) return null;
  if (!rows.length) return <Empty text={tx("ยังไม่มีออเดอร์", "No orders yet")} action={<Btn onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn>} />;
  const shown = rows.filter((o) => inGroup(show, o.status));
  return (
    <div className="stack">
    <Unpaid />
    <Owed rows={rows} />
    <Card title="Orders">
      <div className="chips">{[["", "All"], ...GROUPS].map(([k, l]) => <button type="button" key={k as string} aria-pressed={show === k} onClick={() => setShow(k as string)}>{l}</button>)}</div>
      {shown.length ? <OrderTable>{shown.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</OrderTable> : <p className="th">{tx("ไม่มีออเดอร์ในกลุ่มนี้", "None here")}</p>}
    </Card>
    </div>
  );
}

function Certificates() {
  const { me, go } = useApp();
  const rows = useRows("myCertificates", [me]);
  if (!rows) return null;
  return (
    <Card title="Certificates" info="certificate" side={<button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/certificate`)}>Check a code</button>}>
      {rows.map((c) => (
        <button type="button" className="line order" key={c.code} onClick={() => go(`${MARKET_LINKS.shop}/certificate/${c.code}`)}>
          <img src={c.image} alt="" /><div><b>{[c.title, copyNo(c)].filter(Boolean).join(" · ")}</b><small className="num">{c.code}</small></div><span className="tag">{c.status === "valid" ? "Valid" : "Pending"}</span>
        </button>
      ))}
      {!rows.length && <p className="th">{tx("ได้พร้อมงานต้นฉบับและพริ้นท์ทุกชิ้น", "Comes with every original and print")}</p>}
    </Card>
  );
}
