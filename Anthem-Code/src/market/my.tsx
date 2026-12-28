import { useState } from "react";
import { Certificates, OrderPage, OrderRow, OrderTable } from "./buyer";
import { Latest, Messages } from "./chat";
import { Docs } from "./docs";
import { Unpaid } from "./pay";
import { MARKET_LINKS } from "./flag";
import { Btn, Card, Empty, LoginFirst, useApp, useRows } from "./ui";

/** My Shopping: everything a buyer comes back to. Apart from My Studio (posting works) and My Shop (selling). */
export function MyApp() {
  const { me, path } = useApp();
  if (!me) return <LoginFirst title="Log in first" text="ล็อกอินเพื่อดูออเดอร์ ข้อความ ใบเสร็จ และใบรับรองของคุณ" />;
  switch (path[0]) {
    case "orders": return path[1] ? <OrderPage id={path[1]} /> : <Orders />;
    case "receipts": return <Docs name="myDocs" args={[me, "buyer"]} title="Receipts" sub="ส่งให้ทางอีเมลด้วย" empty="ยังไม่มีใบเสร็จ จะออกให้ทันทีที่จ่ายเงิน" />;
    case "certificates": return <Certificates />;
    case "messages": return <Messages side="buyer" />;
    default: return <Overview />;
  }
}

const GROUPS: [string, string, string[]][] = [
  ["packing", "Preparing", ["paid", "preparing"]],
  ["way", "On the way", ["shipped"]],
  ["receive", "To receive", ["delivered"]],
  ["done", "Finished", ["received", "completed", "cancelled", "refunded"]],
  ["problem", "Problems", ["disputed"]],
];
const inGroup = (key: string, status: string) => !key || !!GROUPS.find((g) => g[0] === key)?.[2].includes(status);

function Overview() {
  const { me, go } = useApp();
  const rows = useRows("buyerOrders", [me]);
  if (!rows) return null;
  const open = rows.filter((o) => !inGroup("done", o.status));
  return (
    <div className="stack">
      <Unpaid />
      <section className="card three">
        {GROUPS.slice(0, 3).map(([k, l]) => <button type="button" key={k} onClick={() => go(`orders?show=${k}`)}><b>{rows.filter((o) => inGroup(k, o.status)).length}</b><small>{l}</small></button>)}
      </section>
      <Card title="Orders in progress" sub="ของถึงแล้วค่อยกดรับ เงินถึงจะเป็นของศิลปิน">
        {!!open.length && <OrderTable>{open.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</OrderTable>}
        {!open.length && <><p className="th">ไม่มีออเดอร์ค้าง</p><div className="acts"><Btn kind="line" onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn></div></>}
      </Card>
      <Latest side="buyer" />
    </div>
  );
}

function Orders() {
  const { me, go } = useApp();
  const [show, setShow] = useState(() => new URLSearchParams(location.search).get("show") ?? "");
  const rows = useRows("buyerOrders", [me]);
  if (!rows) return null;
  if (!rows.length) return <Empty text="ยังไม่มีออเดอร์" action={<Btn onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn>} />;
  const shown = rows.filter((o) => inGroup(show, o.status));
  return (
    <Card title="Orders">
      <div className="chips">{[["", "All"], ...GROUPS].map(([k, l]) => <button type="button" key={k as string} aria-pressed={show === k} onClick={() => setShow(k as string)}>{l}</button>)}</div>
      {!!shown.length && <OrderTable>{shown.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</OrderTable>}
      {!shown.length && <p className="th">ไม่มีออเดอร์ในกลุ่มนี้</p>}
    </Card>
  );
}
