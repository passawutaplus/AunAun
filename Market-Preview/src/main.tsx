import { PGlite } from "@electric-sql/pglite";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import shim from "../sql/000_browser_shim.sql?raw";
import schema from "../sql/001_market.sql?raw";
import { AdminApp } from "./admin";
import { BuyerApp } from "./buyer";
import { Market } from "./market";
import { seed, WHO } from "./seed";
import { SellerApp } from "./seller";
import "./style.css";
import { AppContext, Btn, errorText, Icon, Sheet, useApp, useRows, type App } from "./ui";
import { dayTime } from "./words";

const ROLES = [
  { id: "buyer", who: WHO.buyer, name: "Mina", role: "Buyer", th: "ลูกค้า" },
  { id: "nok", who: WHO.nok, name: "Nok Studio", role: "Artist", th: "ศิลปิน ร้านเปิดแล้ว" },
  { id: "ton", who: WHO.ton, name: "Ton Press", role: "Artist", th: "ศิลปิน ร้านที่สอง" },
  { id: "ploy", who: WHO.ploy, name: "Ploy", role: "New artist", th: "เพิ่งได้รับเชิญ ยังไม่ยืนยันตัวตน" },
  { id: "admin", who: WHO.admin, name: "SAMECOR", role: "Admin", th: "หลังบ้านของเรา" },
];
const TABS: Record<string, [string, string, string][]> = {
  buyer: [["", "Shop", "shop"], ["cart", "Cart", "cart"], ["orders", "Orders", "box"]],
  seller: [["", "Overview", "home"], ["orders", "Orders", "box"], ["works", "Works", "image"], ["wallet", "Wallet", "wallet"], ["settings", "Settings", "gear"]],
  admin: [["", "To do", "home"], ["orders", "Orders", "box"], ["shops", "Shops", "people"], ["books", "Books", "book"]],
};
const kindOf = (role: string) => (role === "buyer" || role === "admin" ? role : "seller");

/** Bump when the SQL or the sample data changes: browsers then start from a fresh copy. */
const DB = "samecor-market-1";

async function open(): Promise<Market> {
  // Two tabs on one saved database would overwrite each other: only the first tab saves.
  const first = await new Promise<boolean>((res) => {
    if (!navigator.locks) return res(false);
    void navigator.locks.request(DB, { ifAvailable: true }, (l) => { res(!!l); return l ? new Promise(() => {}) : undefined; });
  });
  let db: PGlite;
  try {
    db = await PGlite.create(first ? `idb://${DB}` : "memory://");
  } catch {
    db = await PGlite.create("memory://");
  }
  const m = new Market(db);
  const { rows } = await db.query<{ ok: boolean }>("select to_regclass('mkt_preview.settings') is not null as ok");
  if (!rows[0].ok || !(await m.q("service", "select 1 from listings limit 1")).length) {
    await db.exec("drop schema if exists mkt_preview cascade; drop schema if exists auth cascade;");
    await db.exec(shim);
    await db.exec(schema);
    await seed(m);
  }
  await m.call("service", "tick");
  return m;
}

function PreviewBar({ role, setRole }: { role: string; setRole: (r: string) => void }) {
  const { m, now, act } = useApp();
  const [open, setOpen] = useState(false);
  const r = ROLES.find((x) => x.id === role)!;
  return (
    <div className="pv">
      <span><i />Preview · เงินจำลอง</span>
      <button type="button" onClick={() => setOpen(true)}>{r.role}: {r.name}<Icon name="down" /></button>
      {open && (
        <Sheet title="Preview tools" sub="สลับบทบาทเพื่อลองทั้งโฟลว์ ทุกอย่างอยู่ในเครื่องนี้ ไม่มีเงินจริง" onClose={() => setOpen(false)}>
          <span className="lab">View as</span>
          <div className="roles">
            {ROLES.map((x) => (
              <button type="button" key={x.id} aria-pressed={x.id === role} onClick={() => { setRole(x.id); setOpen(false); }}>
                <b>{x.role}: {x.name}</b><small>{x.th}</small>
              </button>
            ))}
          </div>
          <span className="lab">Time in the preview</span>
          <p className="now">{dayTime(now)}</p>
          <div className="acts">
            {[["+1 hour", 1], ["+1 day", 24], ["+7 days", 168]].map(([l, h]) => (
              <Btn key={l} kind="line" onClick={() => act(() => m.skip(h as number), `ข้ามเวลา ${l}`)}>{l}</Btn>
            ))}
          </div>
          <span className="lab">Start over</span>
          <Btn kind="line" onClick={async () => {
            await m.db.exec("drop schema mkt_preview cascade; drop schema auth cascade;");
            await m.db.exec(shim);
            await m.db.exec(schema);
            await seed(m);
            location.hash = "";
            location.reload();
          }}>Clear everything</Btn>
        </Sheet>
      )}
    </div>
  );
}

function Bell() {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const rows = useRows("select * from notices order by id desc limit 40");
  const unread = rows?.some((n) => !n.read);
  return (
    <>
      <button type="button" className="round" aria-label={unread ? "Notifications, new" : "Notifications"} onClick={() => setOpen(true)}>
        <Icon name="bell" />{unread && <i className="dot" />}
      </button>
      {open && (
        <Sheet title="Notifications" onClose={() => { setOpen(false); if (unread) void act(() => m.call(me, "notices_read")); }}>
          {!rows?.length && <p className="th">ยังไม่มีแจ้งเตือน</p>}
          <ul className="notes">
            {rows?.map((n) => (
              <li key={n.id} className={n.read ? "" : "new"}><b>{n.title}</b><span>{n.body}</span><small>{dayTime(n.at)}</small></li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}

const readHash = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);

function Shell({ m }: { m: Market }) {
  const [role, setRoleState] = useState(() => ROLES.find((r) => r.id === readHash()[0])?.id ?? "buyer");
  const [path, setPath] = useState(() => readHash().slice(1));
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(new Date());
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const me = ROLES.find((r) => r.id === role)!.who;

  useEffect(() => {
    const on = () => {
      const [r, ...rest] = readHash();
      setRoleState(ROLES.some((x) => x.id === r) ? r : "buyer");
      setPath(rest);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    void m.q<{ t: Date }>("service", "select clock() t").then(([r]) => setNow(r.t));
  }, [m, version]);
  useEffect(() => {
    // The timer a server will run: expired carts, automatic receiving, clearing.
    const t = setInterval(() => void m.call("service", "tick").then(() => setVersion((v) => v + 1)), 60000);
    return () => clearInterval(t);
  }, [m]);
  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(null), 3200);
    return () => clearTimeout(t);
  }, [say]);

  const toast = useCallback((text: string) => setSay({ text, n: Date.now() }), []);
  const go = useCallback((p: string) => { location.hash = `/${role}${p ? `/${p}` : ""}`; }, [role]);
  const act = useCallback<App["act"]>(async (work, done) => {
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(errorText(e));
      return false;
    } finally {
      setVersion((v) => v + 1);
    }
  }, [toast]);
  const app = useMemo<App>(() => ({ m, me, now, version, path, go, act, toast }), [m, me, now, version, path, go, act, toast]);
  const kind = kindOf(role);
  const inDetail = path.length > 1 || path[0] === "pay" || path[0] === "checkout";

  return (
    <AppContext.Provider value={app}>
      <PreviewBar role={role} setRole={(r) => { location.hash = `/${r}`; }} />
      <div className={inDetail ? "app detail" : "app"} key={role}>
        <header className="top">
          <a href={`#/${role}`} aria-label="SAMECOR Shops"><img src="/logo.svg" alt="" /></a>
          <Bell />
        </header>
        <Tabs kind={kind} role={role} here={path[0] ?? ""} />
        <main>{kind === "buyer" ? <BuyerApp /> : kind === "admin" ? <AdminApp /> : <SellerApp />}</main>
      </div>
      <div className="toast" role="status">{say && <span key={say.n}>{say.text}</span>}</div>
    </AppContext.Provider>
  );
}

function Tabs({ kind, role, here }: { kind: string; role: string; here: string }) {
  const cart = useRows("select count(*)::int n from cart_items");
  const map: Record<string, string> = { work: "", shop: "", certificate: "orders", checkout: "cart", pay: "cart" };
  const on = map[here] ?? here;
  return (
    <nav className="tabs" aria-label="Main">
      {TABS[kind].map(([p, label, icon]) => (
        <a key={p} href={`#/${role}${p && `/${p}`}`} aria-current={on === p ? "page" : undefined}>
          <Icon name={icon} /><span>{label}</span>{p === "cart" && !!cart?.[0]?.n && <i className="count">{cart[0].n}</i>}
        </a>
      ))}
    </nav>
  );
}

function Root() {
  const [m, setM] = useState<Market | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { open().then(setM, (e) => { console.error(e); setFailed(true); }); }, []);
  if (failed) return <div className="boot"><img src="/logo.svg" alt="SAMECOR" /><p>เปิดพรีวิวไม่สำเร็จ ลองรีเฟรชหรือเปิดด้วยเบราว์เซอร์รุ่นใหม่</p></div>;
  if (!m) return <div className="boot"><img src="/logo.svg" alt="SAMECOR" /><p>กำลังเตรียมร้านจำลองในเครื่องคุณ</p></div>;
  return <Shell m={m} />;
}

// One root even when the dev server reloads this file.
const host = document.getElementById("root") as HTMLElement & { root?: ReturnType<typeof createRoot> };
(host.root ??= createRoot(host)).render(<Root />);
