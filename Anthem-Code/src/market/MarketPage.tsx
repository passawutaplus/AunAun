import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import logoUrl from "@/redesign/assets/logo.svg";
import { usePageSeo } from "@/redesign/lib/usePageSeo";
import TabBarGlass from "@/redesign/shell/TabBarGlass";
import { WHO } from "../../api/_market/people.js";
import { AdminApp } from "./admin";
import { BuyerApp } from "./buyer";
import { guestCart, useCartCount } from "./cart";
import { MARKET_LINKS } from "./flag";
import { Remote, type Row } from "./market";
import { MyApp } from "./my";
import { SellerApp } from "./seller";
import "./market.css";
import { AppContext, Btn, Empty, errorText, Icon, Sheet, useApp, useRows, type App } from "./ui";
import { dayTime } from "./words";

/** Made-up people to be in the preview. The real site uses the SAMECOR account that is signed in. */
const PEOPLE = [
  { id: "guest", who: null, name: "Guest", role: "Not logged in", th: "ดูและใส่ตะกร้าได้ จ่ายไม่ได้" },
  { id: "buyer", who: WHO.buyer, name: "Mina", role: "Member", th: "สมาชิกทั่วไป ซื้อได้ ยังไม่มีร้าน" },
  { id: "ploy", who: WHO.ploy, name: "Ploy", role: "Member", th: "สมาชิกที่อยากสมัครเปิดร้าน" },
  { id: "nok", who: WHO.nok, name: "Nok Studio", role: "Artist", th: "ศิลปิน ร้านเปิดแล้ว ซื้อของร้านอื่นได้ด้วย" },
  { id: "ton", who: WHO.ton, name: "Ton Press", role: "Artist", th: "ศิลปิน ร้านที่สอง" },
  { id: "admin", who: WHO.admin, name: "SAMECOR", role: "Admin", th: "หลังบ้านของเรา" },
];
type Area = "shop" | "my" | "studio" | "admin";
/** Address, name, icon (computers only). */
const TABS: Record<Area, [string, string, string][]> = {
  shop: [],
  my: [["", "Overview", "home"], ["orders", "Orders", "box"], ["messages", "Messages", "chat"], ["receipts", "Receipts", "book"], ["certificates", "Certificates", "badge"]],
  studio: [["", "Overview", "home"], ["orders", "Orders", "box"], ["messages", "Messages", "chat"], ["works", "Works", "image"], ["wallet", "Wallet", "wallet"], ["settings", "Settings", "gear"]],
  admin: [["", "To do", "list"], ["orders", "Orders", "box"], ["shops", "Shops", "shop"], ["books", "Books", "wallet"], ["tax", "Reports & tax", "chart"], ["receipts", "Receipts", "book"]],
};
const TITLE: Record<Area, string> = { shop: "Marketplace", my: "My Shopping", studio: "My Shop", admin: "Back office" };
const areaOf = (pathname: string): Area =>
  (["studio", "admin", "my"] as const).find((a) => pathname === MARKET_LINKS[a] || pathname.startsWith(`${MARKET_LINKS[a]}/`)) ?? "shop";

/** Who the visitor is, kept for this tab; a link can say so with ?as=ton. */
const PERSON = "mk-person";
function personNow(search: string) {
  const id = new URLSearchParams(search).get("as") ?? sessionStorage.getItem(PERSON);
  const p = PEOPLE.find((x) => x.id === id) ?? PEOPLE[0];
  sessionStorage.setItem(PERSON, p.id);
  return p;
}

function PreviewBar({ person, become }: { person: (typeof PEOPLE)[number]; become: (id: string) => void }) {
  const { m, now, act } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div className="pv">
      <span><i />Preview · {m.stripe ? "Stripe ทดสอบ" : "เงินจำลอง"}</span>
      <button type="button" onClick={() => setOpen(true)}>{person.name}<Icon name="down" /></button>
      {open && (
        <Sheet title="Preview tools" sub="สลับบทบาทเพื่อลองทั้งโฟลว์ ทุกคนที่เปิดพรีวิวเห็นข้อมูลชุดเดียวกัน ไม่มีเงินจริง" onClose={() => setOpen(false)}>
          <span className="lab">View as</span>
          <div className="roles">
            {PEOPLE.map((x) => (
              <button type="button" key={x.id} aria-pressed={x.id === person.id} onClick={() => { become(x.id); setOpen(false); }}>
                <b>{x.name} · {x.role}</b><small>{x.th}</small>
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
            guestCart.clear();
            location.assign(MARKET_LINKS.shop);
          }}>Clear everything</Btn>
        </Sheet>
      )}
    </div>
  );
}

/** Where a notice leads. */
function placeOf(n: Row): string {
  const { my, studio, admin } = MARKET_LINKS;
  if (n.order_id) return `${n.side === "admin" ? admin : n.side === "shop" ? studio : my}/orders/${n.order_id}`;
  if (n.kind === "chat.shop") return `${studio}/messages/${n.from_id}`;
  if (n.kind === "chat.buyer") return `${my}/messages/${n.from_id}`;
  if (/^(wallet|payout)\./.test(n.kind)) return `${studio}/wallet`;
  if (n.kind === "security.bank") return `${studio}/settings`;
  if (n.kind.startsWith("listing.")) return `${studio}/works`;
  return n.kind === "kyc.review" ? admin : studio;
}

function Notices({ onClose }: { onClose: () => void }) {
  const { m, me, act, go } = useApp();
  const rows = useRows("notices");
  return (
    <Sheet title="Notifications" look="drop" onClose={() => { onClose(); if (rows?.some((n) => !n.read)) void act(() => m.call(me, "notices_read")); }}>
      {rows && !rows.length && <p className="th">ยังไม่มีแจ้งเตือน</p>}
      <ul className="notes">
        {rows?.map((n) => (
          <li key={n.id} className={n.read ? "" : "new"}><button type="button" onClick={(e) => { e.currentTarget.closest("dialog")?.close(); go(placeOf(n)); }}><b>{n.title}</b><span>{n.body}</span><small>{dayTime(n.at)}</small></button></li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Stands in for the site's own login page. What a guest put in the cart comes along. */
function Login({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Log in" sub="เว็บจริงใช้บัญชี SAMECOR เดิม ในพรีวิวเลือกคนสมมติแทน" onClose={onClose}>
      <div className="roles">
        {PEOPLE.filter((p) => p.who && p.id !== "admin").map((p) => <button type="button" key={p.id} onClick={() => onPick(p.id)}><b>{p.name}</b><small>{p.th}</small></button>)}
      </div>
    </Sheet>
  );
}

const NAV: { area: string; to: string; label: string; icon: string }[] = [
  { area: "shop", to: MARKET_LINKS.shop, label: "Shop", icon: "shop" },
  { area: "cart", to: `${MARKET_LINKS.shop}/cart`, label: "Cart", icon: "cart" },
  { area: "my", to: MARKET_LINKS.my, label: "My Shopping", icon: "box" },
  { area: "studio", to: MARKET_LINKS.studio, label: "My Shop", icon: "image" },
];

/** The marketplace's own header, in the main site's look. The logo leads back to samecor.com. */
function Header({ on, person, onBell }: { on: string; person: (typeof PEOPLE)[number]; onBell: () => void }) {
  const { login } = useApp();
  const { pathname } = useLocation();
  const cart = useCartCount();
  const unread = useRows(person.who ? "notices" : null)?.some((n) => !n.read);
  return (
    <header className="sc-hd mk-hd">
      <div className="sc-hd-in">
        <div className="mk-brand">
          <Link to="/" aria-label="SAMECOR home" className="sc-hd-logo"><img src={logoUrl} alt="samecor." /></Link>
          <Link to={MARKET_LINKS.shop} className="mk-name">Marketplace</Link>
        </div>
        <nav className="sc-hd-nav" aria-label="Marketplace">
          {[...NAV.filter((n) => n.area !== "cart"), ...(person.id === "admin" ? [{ area: "admin", to: MARKET_LINKS.admin, label: "Back office" }] : [])].map((n) => (
            <Link key={n.area} to={n.to} className="sc-hd-text" aria-current={on === n.area ? "page" : undefined}>{n.label}</Link>
          ))}
          <Link to={`${MARKET_LINKS.shop}/cart`} className="sc-ib mk-cart" aria-label={cart ? `Cart, ${cart}` : "Cart"} aria-current={on === "cart" ? "page" : undefined}><Icon name="cart" />{!!cart && <span className="sc-hd-bd" aria-hidden="true">{cart}</span>}</Link>
          {person.who
            ? <button type="button" className="sc-ib" aria-label={unread ? "Notifications, new" : "Notifications"} onClick={onBell}><Icon name="bell" />{unread && <i className="mk-dot" />}</button>
            : <button type="button" className="sc-hd-text" onClick={() => login(pathname)}>Log In</button>}
        </nav>
      </div>
    </header>
  );
}

/** Phones: takes the place of the main site's tab bar while in the marketplace. The round button goes back to the main site. */
function TabBar({ on, admin }: { on: string; admin: boolean }) {
  const cart = useCartCount();
  return (
    <nav className="sc-tb mk-tb" data-look="light" aria-label="Marketplace menu">
      <TabBarGlass />
      <div className="sc-tb-pill">
        {NAV.map((n) => (admin && n.area === "studio" ? { area: "admin", to: MARKET_LINKS.admin, label: "Back office", icon: "list" } : n)).map((n) => (
          <Link key={n.area} to={n.to} data-k={n.area} aria-label={n.area === "cart" && cart ? `Cart, ${cart}` : n.label} aria-current={on === n.area ? "page" : undefined}>
            <Icon name={n.icon} /><span className="sc-tb-lb" aria-hidden="true">{n.label}</span>
            {n.area === "cart" && !!cart && <span className="sc-tb-bd" aria-hidden="true">{cart}</span>}
          </Link>
        ))}
      </div>
      <Link to="/" data-k="add" aria-label="Back to SAMECOR"><img src="/brand/symbol-black.svg" alt="" width="24" height="24" /></Link>
    </nav>
  );
}

function Shell({ m }: { m: Remote }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const person = personNow(search);
  const me = person.who;
  const area = areaOf(pathname);
  const base: string = MARKET_LINKS[area];
  const path = useMemo(() => pathname.slice(base.length).split("/").filter(Boolean), [pathname, base]);
  const [next, setNext] = useState<string | null>(null);
  const [bell, setBell] = useState(false);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(new Date());
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const [down, setDown] = useState(false);
  const toastBox = useRef<HTMLDivElement>(null);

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
    // Shown again each time, so it lies above a sheet that is open.
    toastBox.current?.hidePopover();
    toastBox.current?.showPopover();
    const t = setTimeout(() => setSay(null), 3200);
    return () => clearTimeout(t);
  }, [say]);

  const lost = useCallback(() => setDown(true), []);
  const toast = useCallback((text: string) => setSay({ text, n: Date.now() }), []);
  const go = useCallback((p: string) => navigate(p.startsWith("/") ? p : p ? `${base}/${p}` : base), [navigate, base]);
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
  const login = useCallback((to: string) => setNext(to), []);
  const app = useMemo<App>(() => ({ m, me, now, version, path, go, act, toast, lost, login }), [m, me, now, version, path, go, act, toast, lost, login]);

  const become = (id: string) => {
    const here = area === "admin" ? id === "admin" : area === "shop" || id !== "admin";
    navigate(`${here ? pathname : id === "admin" ? MARKET_LINKS.admin : MARKET_LINKS.shop}?as=${id}`);
  };
  const signIn = async (id: string) => {
    const who = PEOPLE.find((p) => p.id === id)!.who;
    // Own works and sold out ones stay behind.
    for (const [listing, qty] of Object.entries(guestCart.read())) await m.call(who, "cart_set", listing, qty).catch(console.info);
    guestCart.clear();
    setNext(null);
    navigate(`${next}${next?.includes("?") ? "&" : "?"}as=${id}`);
  };
  const inDetail = path.length > 1 || path[0] === "checkout";
  const on = area === "shop" && ["cart", "checkout", "pay"].includes(path[0]) ? "cart" : area;
  const allowed = area !== "admin" || person.id === "admin";

  return (
    <AppContext.Provider value={app}>
      <Header on={on} person={person} onBell={() => setBell(true)} />
      <main className="sc-main mk">
        <PreviewBar person={person} become={become} />
        {down && <div className="banner" role="alert"><span>โหลดข้อมูลไม่สำเร็จ<small>ของและเงินของคุณยังอยู่ครบ</small></span><Btn kind="line" onClick={() => { setDown(false); setVersion((v) => v + 1); }}>Try again</Btn></div>}
        <div className={area !== "shop" && allowed && me ? "lay" : undefined}>
          {area !== "shop" && allowed && me ? <Side area={area} here={path[0] ?? ""} name={person.name} detail={inDetail} />
            : !inDetail && !path[0] && <h1 className="area">{TITLE[area]}</h1>}
          <div className={inDetail ? "mk-page detail" : "mk-page"} key={`${person.id}-${area}`}>
            {!allowed ? <Empty text="ส่วนนี้สำหรับทีม SAMECOR เท่านั้น" />
              : area === "shop" ? <BuyerApp /> : area === "my" ? <MyApp /> : area === "admin" ? <AdminApp /> : <SellerApp />}
          </div>
        </div>
        {bell && <Notices onClose={() => setBell(false)} />}
        {next && <Login onPick={(id) => void signIn(id)} onClose={() => setNext(null)} />}
        <div className="toast" role="status" ref={toastBox} {...({ popover: "manual" } as object)}>{say && <span key={say.n}>{say.text}</span>}</div>
      </main>
      <TabBar on={on} admin={person.id === "admin"} />
    </AppContext.Provider>
  );
}

/**
 * Who is here and the sections of this area. Phones: a title and a strip of tabs above the page.
 * Computers: a column on the left with the person, what they do most, and the sections, like a profile on the main site.
 * An artist's tools show only once the shop is approved.
 */
function Side({ area, here, name, detail }: { area: Area; here: string; name: string; detail: boolean }) {
  const { me, go } = useApp();
  const selling = area === "studio";
  const shop = useRows(selling ? "shop" : null, [me])?.[0];
  const chats = useRows(area !== "admin" ? "unreadChats" : null, [me, area === "my"])?.[0]?.n;
  const ready = !selling || shop?.status === "approved";
  const strip = useRef<HTMLElement>(null);
  // On phones the strip is wider than the screen: bring the open section into view.
  useEffect(() => {
    const on = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (on) strip.current!.scrollLeft = on.offsetLeft - 40;
  }, [here, ready]);
  return (
    <aside className={detail ? "side in-detail" : "side"}>
      <span className="face" aria-hidden="true">{(shop?.name ?? name)[0]}</span>
      <h1 className="area">{TITLE[area]}</h1>
      <p className="handle">{shop?.name ?? name}</p>
      {area !== "admin" && ready && (
        <div className="side-do">
          {selling ? <><Btn onClick={() => go("works?new")}>Add a work</Btn><Btn kind="line" onClick={() => go(`${MARKET_LINKS.shop}/shop/${me}`)}>View shop</Btn></>
            : <Btn onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn>}
        </div>
      )}
      {ready && (
        <nav className="tabs" ref={strip} aria-label={TITLE[area]}>
          {TABS[area].map(([p, label, icon]) => (
            <Link key={p} to={p ? `${MARKET_LINKS[area]}/${p}` : MARKET_LINKS[area]} aria-current={here === p ? "page" : undefined}>
              <Icon name={icon} />{label}{p === "messages" && !!chats && <i className="count" aria-label={`${chats} unread`}>{chats}</i>}
            </Link>
          ))}
        </nav>
      )}
    </aside>
  );
}

/** Marketplace (preview), a place of its own under /market: shop, My Shopping, My Shop and our back office. */
export default function MarketPage() {
  const [m, setM] = useState<Remote | null>(null);
  const [failed, setFailed] = useState(false);
  usePageSeo({ title: "Marketplace", path: MARKET_LINKS.shop, noindex: true });
  useEffect(() => { new Remote().start().then(setM, (e) => { console.error(e); setFailed(true); }); }, []);
  return (
    m ? <Shell m={m} /> : <main className="sc-main mk"><p className="empty">{failed ? "เปิดร้านทดสอบไม่สำเร็จ ลองรีเฟรชอีกครั้ง" : "กำลังเปิดร้านทดสอบ"}</p></main>
  );
}
