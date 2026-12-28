import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { usePageSeo } from "@/redesign/lib/usePageSeo";
import { WHO } from "../../api/_market/people.js";
import { AdminApp } from "./admin";
import { BuyerApp } from "./buyer";
import { MARKET_LINKS } from "./flag";
import { Remote } from "./market";
import { SellerApp } from "./seller";
import "./market.css";
import { AppContext, Btn, errorText, Icon, Sheet, useApp, useRows, type App } from "./ui";
import { dayTime } from "./words";

const ROLES = [
  { id: "buyer", who: WHO.buyer, name: "Mina", role: "Buyer", th: "ลูกค้า" },
  { id: "nok", who: WHO.nok, name: "Nok Studio", role: "Artist", th: "ศิลปิน ร้านเปิดแล้ว" },
  { id: "ton", who: WHO.ton, name: "Ton Press", role: "Artist", th: "ศิลปิน ร้านที่สอง" },
  { id: "ploy", who: WHO.ploy, name: "Ploy", role: "New artist", th: "เพิ่งได้รับเชิญ ยังไม่ยืนยันตัวตน" },
  { id: "admin", who: WHO.admin, name: "SAMECOR", role: "Admin", th: "หลังบ้านของเรา" },
];
const TABS: Record<string, [string, string][]> = {
  buyer: [["", "Shop"], ["cart", "Cart"], ["orders", "Orders"]],
  seller: [["", "Overview"], ["orders", "Orders"], ["works", "Works"], ["wallet", "Wallet"], ["settings", "Settings"]],
  admin: [["", "To do"], ["orders", "Orders"], ["shops", "Shops"], ["books", "Books"], ["tax", "Reports & tax"], ["receipts", "Receipts"]],
};
/** The shop is /market, an artist's side /market/studio, ours /market/admin. */
const BASE: Record<string, string> = { buyer: MARKET_LINKS.shop, seller: MARKET_LINKS.studio, admin: MARKET_LINKS.admin };
const kindOf = (role: string) => (role === "buyer" || role === "admin" ? role : "seller");
/** Which made-up artist /market/studio belongs to; a link can say so with ?as=ton. */
const ARTIST = "mk-artist";
function roleAt(pathname: string, search: string) {
  if (pathname.startsWith(MARKET_LINKS.admin)) return "admin";
  if (!pathname.startsWith(MARKET_LINKS.studio)) return "buyer";
  const asked = new URLSearchParams(search).get("as") ?? sessionStorage.getItem(ARTIST);
  const role = ROLES.some((r) => r.id === asked && kindOf(r.id) === "seller") ? asked : "nok";
  sessionStorage.setItem(ARTIST, role);
  return role;
}

function PreviewBar({ role, setRole }: { role: string; setRole: (r: string) => void }) {
  const { m, now, act } = useApp();
  const [open, setOpen] = useState(false);
  const r = ROLES.find((x) => x.id === role)!;
  return (
    <div className="pv">
      <span><i />Preview · {m.stripe ? "Stripe ทดสอบ" : "เงินจำลอง"}</span>
      <button type="button" onClick={() => setOpen(true)}>{r.role}: {r.name}<Icon name="down" /></button>
      {open && (
        <Sheet title="Preview tools" sub="สลับบทบาทเพื่อลองทั้งโฟลว์ ทุกคนที่เปิดพรีวิวเห็นข้อมูลชุดเดียวกัน ไม่มีเงินจริง" onClose={() => setOpen(false)}>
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
            if (!(await act(() => m.reset()))) return;
            location.assign(MARKET_LINKS.shop);
          }}>Clear everything</Btn>
        </Sheet>
      )}
    </div>
  );
}

function Bell() {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const rows = useRows("notices");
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

function Shell({ m }: { m: Remote }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const role = roleAt(pathname, search);
  const kind = kindOf(role);
  const base = BASE[kind];
  const path = useMemo(() => pathname.slice(base.length).split("/").filter(Boolean), [pathname, base]);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(new Date());
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const me = ROLES.find((r) => r.id === role)!.who;

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    void m.q(null, "clock").then(([r]) => setNow(new Date(r.t)), console.error);
  }, [m, version]);
  useEffect(() => {
    // Expired carts, automatic receiving, clearing: the server does its rounds when someone is here.
    const t = setInterval(() => void m.tick().then(() => setVersion((v) => v + 1), console.error), 60000);
    return () => clearInterval(t);
  }, [m]);
  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(null), 3200);
    return () => clearTimeout(t);
  }, [say]);

  const toast = useCallback((text: string) => setSay({ text, n: Date.now() }), []);
  const go = useCallback((p: string) => navigate(p ? `${base}/${p}` : base), [navigate, base]);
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

  const inDetail = path.length > 1 || path[0] === "checkout";

  return (
    <AppContext.Provider value={app}>
      <PreviewBar role={role} setRole={(r) => navigate(kindOf(r) === "seller" ? `${MARKET_LINKS.studio}?as=${r}` : BASE[r])} />
      <Tabs kind={kind} here={path[0] ?? ""} key={`tabs-${role}`} />
      <div className={inDetail ? "mk-page detail" : "mk-page"} key={role}>{kind === "buyer" ? <BuyerApp /> : kind === "admin" ? <AdminApp /> : <SellerApp />}</div>
      <div className="toast" role="status">{say && <span key={say.n}>{say.text}</span>}</div>
    </AppContext.Provider>
  );
}

function Tabs({ kind, here }: { kind: string; here: string }) {
  const cart = useRows("cartCount");
  const map: Record<string, string> = { work: "", shop: "", certificate: "orders", checkout: "cart", pay: "cart" };
  const on = map[here] ?? here;
  return (
    <div className="bar">
      <nav className="tabs" aria-label="Shop">
        {TABS[kind].map(([p, label]) => (
          <Link key={p} to={p ? `${BASE[kind]}/${p}` : BASE[kind]} aria-current={on === p ? "page" : undefined}>
            {label}{p === "cart" && !!cart?.[0]?.n && <i className="count">{cart[0].n}</i>}
          </Link>
        ))}
      </nav>
      <Bell />
    </div>
  );
}

/** Marketplace (preview): shop, an artist's studio and our back office, all under /market. */
export default function MarketPage() {
  const [m, setM] = useState<Remote | null>(null);
  const [failed, setFailed] = useState(false);
  usePageSeo({ title: "Shop", path: MARKET_LINKS.shop, noindex: true });
  useEffect(() => { new Remote().start().then(setM, (e) => { console.error(e); setFailed(true); }); }, []);
  return (
    <main className="sc-main mk">
      {m ? <Shell m={m} /> : <p className="empty">{failed ? "เปิดร้านทดสอบไม่สำเร็จ ลองรีเฟรชอีกครั้ง" : "กำลังเปิดร้านทดสอบ"}</p>}
    </main>
  );
}
