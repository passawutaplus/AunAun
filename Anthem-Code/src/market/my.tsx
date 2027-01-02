import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AddressBook } from "./address";
import { Grid } from "./buyer";
import { Latest, Messages } from "./chat";
import { Docs, ReceiptName } from "./docs";
import { Waits } from "./extra";
import { MARKET_LINKS } from "./flag";
import { NotifySettings } from "./notify";
import { SettingsPage } from "./settings";
import { OrderPage, OrderRow, OrderTable } from "./order";
import { Unpaid } from "./pay";
import { MyCoupons } from "./deals";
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
    case "likes": return <div className="stack"><MyCoupons /><Waits grid={(rows) => <Grid rows={rows} />} /><Likes grid={(rows) => <Grid rows={rows} />} /></div>;
    case "messages": return <Messages side="buyer" />;
    case "settings": return <Settings />;
    // Pages of their own until 30 Dec 2026; mails sent before that still point there.
    case "receipts": case "addresses": case "notifications": return <Moved to={`settings/${path[0]}`} />;
    case "certificates": return <Moved to="orders?view=certificates" />;
    default: return <Overview />;
  }
}

const Moved = ({ to }: { to: string }) => {
  const navigate = useNavigate();
  useEffect(() => navigate(`${MARKET_LINKS.my}/${to}`, { replace: true }), [to]);
  return null;
};

function Settings() {
  const { me } = useApp();
  return <SettingsPage rows={[
    { key: "receipts", icon: "book", label: "Receipts", say: tx("ใบเสร็จทุกใบ และชื่อที่ใช้ออก", "Every receipt, and the name on them"), body: <Docs name="myDocs" args={[me, "buyer"]} title="Receipts" tools={<NameOnReceipts />} empty={tx("ยังไม่มีใบเสร็จ", "No receipts yet")} /> },
    { key: "addresses", icon: "pin", label: "Addresses", say: tx("ที่อยู่รับของ เซฟได้ 3 ที่", "Where works are sent, up to 3"), body: <AddressBook side="buyer" /> },
    { key: "notifications", icon: "bell", label: "Notifications", say: tx("แจ้งเตือน เมล และภาษา", "Push, e-mail and language"), body: <NotifySettings /> },
  ]} />;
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
  const certs = new URLSearchParams(useLocation().search).get("view") === "certificates";
  if (!rows) return null;
  const views = <div className="chips views"><button type="button" aria-pressed={!certs} onClick={() => go("orders")}>Orders</button><button type="button" aria-pressed={certs} onClick={() => go("orders?view=certificates")}>Certificates</button></div>;
  if (certs) return <Certificates views={views} />;
  if (!rows.length) return <div className="stack"><Unpaid /><Empty text={tx("ยังไม่มีออเดอร์", "No orders yet")} action={<Btn onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn>} /></div>;
  const shown = rows.filter((o) => inGroup(show, o.status));
  return (
    <div className="stack">
    <Unpaid />
    <Owed rows={rows} />
    <Card title="Orders">
      {views}
      <div className="chips">{[["", "All"], ...GROUPS].map(([k, l]) => <button type="button" key={k as string} aria-pressed={show === k} onClick={() => setShow(k as string)}>{l}</button>)}</div>
      {shown.length ? <OrderTable>{shown.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</OrderTable> : <p className="th">{tx("ไม่มีออเดอร์ในกลุ่มนี้", "None here")}</p>}
    </Card>
    </div>
  );
}

function Certificates({ views }: { views: React.ReactNode }) {
  const { me, go } = useApp();
  // An open edition has no number to vouch for.
  const rows = useRows("myCertificates", [me])?.filter((c) => c.edition_size || c.kind === "original");
  if (!rows) return null;
  return (
    <Card title="Certificates" info="certificate" side={<button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/certificate`)}>Check a code</button>}>
      {views}
      {rows.map((c) => (
        <button type="button" className="line order" key={c.code} onClick={() => go(`${MARKET_LINKS.shop}/certificate/${c.code}`)}>
          <img src={c.image} alt="" /><div><b>{[c.title, copyNo(c)].filter(Boolean).join(" · ")}</b><small className="num">{c.code}</small></div><span className="tag">{c.status === "valid" ? "Valid" : "Pending"}</span>
        </button>
      ))}
      {!rows.length && <p className="th">{tx("ได้พร้อมงานต้นฉบับและงานที่จำกัดจำนวน", "Comes with every original and limited edition")}</p>}
    </Card>
  );
}
