import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import logoUrl from "@/redesign/assets/logo.svg";
import { setLang, useLang } from "@/lib/i18n";
import { usePageSeo } from "@/redesign/lib/usePageSeo";
import TabBarGlass from "@/redesign/shell/TabBarGlass";
import { WHO } from "../../api/_market/people.js";
import { AdminApp } from "./admin";
import { BuyerApp } from "./buyer";
import { Door, Install, linkKey } from "./door";
import { Categories, HeaderTools, LangLink } from "./home";
import { setFind, useFind } from "./find";
import { guestCart, useCartCount } from "./cart";
import { Face } from "./face";
import { MARKET_LINKS } from "./flag";
import { GuideSheet, type Topic } from "./guide";
import { Remote } from "./market";
import { MyApp } from "./my";
import { Notices, usePush } from "./notify";
import { SellerApp } from "./seller";
import "./market.css";
import "./market-tablet.css";
import { AppContext, Btn, Empty, errorText, Icon, Sheet, useApp, useRows, type App } from "./ui";
import { dayTime, tx } from "./words";

/** Made-up people to be in the preview. The real site uses the SAMECOR account that is signed in. */
type Person = { id: string; who: string | null; name: string; role: string; about: [string, string] };
const PEOPLE: Person[] = [
  { id: "guest", who: null, name: "Guest", role: "Not logged in", about: ["ดูและใส่ตะกร้าได้ จ่ายไม่ได้", "Can look and fill a cart, can't pay"] },
  { id: "buyer", who: WHO.buyer, name: "Mina", role: "Member", about: ["สมาชิกทั่วไป ซื้อได้", "Buys, has no shop"] },
  { id: "ploy", who: WHO.ploy, name: "Ploy", role: "Member", about: ["สมาชิกที่อยากเปิดร้าน", "Wants to open a shop"] },
  { id: "nok", who: WHO.nok, name: "Nok Studio", role: "Artist", about: ["ศิลปิน มีร้านแล้ว", "Has a shop"] },
  { id: "ton", who: WHO.ton, name: "Ton Press", role: "Artist", about: ["ศิลปิน ร้านที่สอง", "The second shop"] },
  { id: "admin", who: WHO.admin, name: "SAMECOR", role: "Admin", about: ["หลังบ้านของเรา", "Our back office"] },
];
/** A tester is only ever their own buyer or their own artist. */
const castOf = (m: Remote): Person[] => !m.you ? PEOPLE : [
  { id: "buyer", who: m.you.buyer, name: m.you.name, role: "Buyer", about: ["ซื้องาน คุยกับร้าน รับของ", "Buy, chat, receive"] },
  { id: "artist", who: m.you.artist, name: m.you.shop, role: "Artist", about: ["ร้านของคุณ ลงงาน ส่งของ ถอนเงิน", "Your shop: list, ship, withdraw"] },
  PEOPLE[0],
];
type Area = "shop" | "my" | "studio" | "admin";
/** Address, name, icon (computers only). */
const TABS: Record<Area, [string, string, string][]> = {
  shop: [],
  my: [["", "Overview", "home"], ["orders", "Orders", "box"], ["likes", "Likes", "heart"], ["messages", "Messages", "chat"]],
  studio: [["", "Overview", "home"], ["orders", "Orders", "box"], ["messages", "Messages", "chat"], ["works", "Works", "image"], ["page", "Shop page", "shop"], ["discounts", "Discounts", "tag"], ["numbers", "Numbers", "chart"], ["wallet", "Wallet", "wallet"]],
  admin: [["", "To do", "list"], ["orders", "Orders", "box"], ["shops", "Shops", "shop"], ["slides", "Slides", "image"], ["money", "Money", "wallet"]],
};
const TITLE: Record<Area, string> = { shop: "Marketplace", my: "My Shopping", studio: "My Store", admin: "Back office" };
const areaOf = (pathname: string): Area =>
  (["studio", "admin", "my"] as const).find((a) => pathname === MARKET_LINKS[a] || pathname.startsWith(`${MARKET_LINKS[a]}/`)) ?? "shop";

/** Who the visitor is, kept for this tab; a link can say so with ?as=ton. */
const PERSON = "mk-person";
function personNow(cast: Person[], search: string) {
  const id = new URLSearchParams(search).get("as") ?? sessionStorage.getItem(PERSON);
  const p = cast.find((x) => x.id === id) ?? cast[0];
  sessionStorage.setItem(PERSON, p.id);
  return p;
}

function PreviewBar({ person, become }: { person: Person; become: (id: string) => void }) {
  const { m, now, act } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div className="pv">
      <span><i />Preview · {m.stripe ? tx("Stripe ทดสอบ", "Stripe test") : tx("เงินจำลอง", "Pretend money")}</span>
      <button type="button" onClick={() => setOpen(true)}>{person.name}<Icon name="down" /></button>
      {open && (
        <Sheet title="Preview tools" sub={m.you ? tx("สลับเป็นคนซื้อหรือคนขายของคุณเอง ไม่มีเงินจริง", "Switch between your buyer and your shop. No real money") : tx("สลับบทบาทเพื่อลองทั้งโฟลว์ ไม่มีเงินจริง", "Switch roles to try every side. No real money")} onClose={() => setOpen(false)}>
          <span className="lab">View as</span>
          <div className="roles">
            {castOf(m).map((x) => (
              <button type="button" key={x.id} aria-pressed={x.id === person.id} onClick={() => { become(x.id); setOpen(false); }}>
                <b>{x.name} · {x.role}</b><small>{tx(x.about[0], x.about[1])}</small>
              </button>
            ))}
          </div>
          <Install />
          {!m.you && <><span className="lab">Time in the preview</span>
          <p className="now">{dayTime(now)}</p>
          <div className="acts">
            {[["+1 hour", 1], ["+1 day", 24], ["+7 days", 168]].map(([l, h]) => (
              <Btn key={l} kind="line" onClick={() => act(() => m.skip(h as number), tx(`ข้ามเวลา ${l}`, `Moved ${l}`))}>{l}</Btn>
            ))}
          </div>
          <span className="lab">Mock works</span>
          <p className="now">{tx("สินค้าจำลอง 48 งาน 8 ร้าน ทุกหมวด กดซ้ำได้ ไม่ลงซ้ำ", "48 made-up works in 8 shops, every kind. Press again safely")}</p>
          <Btn kind="line" onClick={async () => {
            if (await act(() => m.mock(), tx("เติมสินค้าจำลองแล้ว", "Mock works added"))) location.assign(MARKET_LINKS.shop);
          }}>Add mock works</Btn>
          <span className="lab">Start over</span>
          <Btn kind="line" onClick={async () => {
            if (!(await act(() => m.reset()))) return;
            guestCart.clear();
            location.assign(MARKET_LINKS.shop);
          }}>Clear everything</Btn></>}
        </Sheet>
      )}
    </div>
  );
}

/** Stands in for the site's own login page. What a guest put in the cart comes along. */
function Login({ cast, onPick, onClose }: { cast: Person[]; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Log in" sub={tx("พรีวิว: เลือกคนสมมติ เว็บจริงใช้บัญชี SAMECOR เดิม", "Preview: pick a made-up person. The real site uses your SAMECOR account")} onClose={onClose}>
      <div className="roles">
        {cast.filter((p) => p.who && p.id !== "admin").map((p) => <button type="button" key={p.id} onClick={() => onPick(p.id)}><b>{p.name}</b><small>{tx(p.about[0], p.about[1])}</small></button>)}
      </div>
    </Sheet>
  );
}

const NAV: { area: string; to: string; label: string; icon: string }[] = [
  { area: "shop", to: MARKET_LINKS.shop, label: "Shop", icon: "shop" },
  { area: "cart", to: `${MARKET_LINKS.shop}/cart`, label: "Cart", icon: "cart" },
  { area: "my", to: MARKET_LINKS.my, label: "My Shopping", icon: "box" },
  { area: "studio", to: MARKET_LINKS.studio, label: "My Store", icon: "image" },
];

/** The marketplace's own header, in the main site's look. The logo leads back to samecor.com. */
function Header({ on, person, home, onBell }: { on: string; person: Person; home: boolean; onBell: () => void }) {
  const { login, explain } = useApp();
  // Going to the shop from here is a new look around: old search words would hide most of it.
  const f = useFind();
  const anew = () => { if (f.words) setFind({ ...f, words: "" }); };
  const { pathname } = useLocation();
  const cart = useCartCount().n;
  const thai = useLang() === "th";
  const unread = useRows(person.who ? "notices" : null)?.filter((n) => !n.read).length;
  return (
    <header className="sc-hd mk-hd">
      <div className="sc-hd-in">
        <div className="mk-brand">
          <Link to="/" aria-label="SAMECOR home" className="sc-hd-logo"><img src={logoUrl} alt="samecor." /></Link>
          <Link to={MARKET_LINKS.shop} className="mk-name" onClick={anew}>Marketplace</Link>
          <button type="button" className="mk-safe" aria-label="Buying safely" title="Buying safely" onClick={() => explain("protection")}><Icon name="badge" /></button>
        </div>
        <nav className="sc-hd-nav" aria-label="Marketplace">
          {[...NAV.filter((n) => n.area !== "cart"), ...(person.id === "admin" ? [{ area: "admin", to: MARKET_LINKS.admin, label: "Back office" }] : [])].map((n) => (
            <Link key={n.area} to={n.to} className="sc-hd-text" aria-current={on === n.area ? "page" : undefined} onClick={n.area === "shop" ? anew : undefined}>{n.label}</Link>
          ))}
          <button type="button" className="sc-hd-text mk-lang" lang={thai ? "en" : "th"} aria-label={thai ? "English" : "ภาษาไทย"} onClick={() => setLang(thai ? "en" : "th")}>{thai ? "EN" : "ไทย"}</button>
          {on === "shop" && <HeaderTools home={home} />}
          <Link to={`${MARKET_LINKS.shop}/cart`} className="sc-ib mk-cart" aria-label={cart ? `Cart, ${cart}` : "Cart"} aria-current={on === "cart" ? "page" : undefined}><Icon name="cart" />{!!cart && <span className="sc-hd-bd" aria-hidden="true">{cart}</span>}</Link>
          {(on === "my" || on === "studio") && <Gear area={on} />}
          {person.who
            ? <button type="button" className="sc-ib" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} onClick={onBell}><Icon name="bell" />{!!unread && <i className="mk-dot" />}</button>
            : <><button type="button" className="sc-hd-text sc-hd-login" onClick={() => login(pathname)}>Log In</button>
              <button type="button" className="sc-ib mk-bell" aria-label="Notifications" onClick={() => login(pathname)}><Icon name="bell" /></button></>}
        </nav>
        {home && <Categories />}
      </div>
    </header>
  );
}

/** Settings of this part, beside the bell. An artist has them once the shop is open. */
function Gear({ area }: { area: "my" | "studio" }) {
  const { me } = useApp();
  const { pathname } = useLocation();
  const shop = useRows(me && area === "studio" ? "shop" : null, [me])?.[0];
  const to = `${MARKET_LINKS[area]}/settings`;
  if (!me || (area === "studio" && shop?.status !== "approved")) return null;
  return <Link to={to} className="sc-ib mk-gear" aria-label={`${TITLE[area]} settings`} title="Settings" aria-current={pathname.startsWith(to) ? "page" : undefined}><Icon name="gear" /></Link>;
}

/** Phones: takes the place of the main site's tab bar while in the marketplace. The round button goes back to the main site. */
function TabBar({ on, admin }: { on: string; admin: boolean }) {
  const cart = useCartCount().n;
  const f = useFind();
  return (
    <nav className="sc-tb mk-tb" data-look="light" aria-label="Marketplace menu">
      <TabBarGlass />
      <div className="sc-tb-pill">
        {NAV.map((n) => (admin && n.area === "studio" ? { area: "admin", to: MARKET_LINKS.admin, label: "Back office", icon: "list" } : n)).map((n) => (
          <Link key={n.area} to={n.to} data-k={n.area} aria-label={n.area === "cart" && cart ? `Cart, ${cart}` : n.label} aria-current={on === n.area ? "page" : undefined} onClick={() => { if (n.area === "shop" && f.words) setFind({ ...f, words: "" }); }}>
            <Icon name={n.icon} /><span className="sc-tb-lb" aria-hidden="true">{n.label}</span>
            {n.area === "cart" && !!cart && <span className="sc-tb-bd" aria-hidden="true">{cart}</span>}
          </Link>
        ))}
      </div>
      <Link to="/" data-k="add" aria-label="Back to SAMECOR"><img src="/brand/symbol-black.svg" alt="" width="24" height="24" /></Link>
    </nav>
  );
}

/** Where each page in the history was scrolled to. */
const spots = new Map<string, number>();
/** A new page starts at its top. Back and Forward return to where that page was, once its works are here again. */
function useScrollBack() {
  const { key, pathname } = useLocation();
  const how = useNavigationType();
  useEffect(() => {
    const to = how === "POP" ? spots.get(key) ?? 0 : 0;
    window.scrollTo(0, to);
    let tries = to ? 30 : 0;
    const t = setInterval(() => { if (tries-- <= 0 || Math.abs(scrollY - to) < 2) return clearInterval(t); window.scrollTo(0, to); }, 100);
    // Whoever scrolls by hand goes where they want.
    const stop = () => { tries = 0; };
    addEventListener("wheel", stop, { passive: true, once: true }); addEventListener("touchstart", stop, { passive: true, once: true });
    return () => { clearInterval(t); removeEventListener("wheel", stop); removeEventListener("touchstart", stop); };
  }, [pathname]);
  useEffect(() => {
    const keep = () => { spots.set(key, scrollY); };
    addEventListener("scroll", keep, { passive: true });
    return () => removeEventListener("scroll", keep);
  }, [key]);
}

function Shell({ m }: { m: Remote }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  // My Store was called My Shop until 29 Dec 2026; mails and notices sent before that still point there.
  useEffect(() => { if (/^\/market\/my-shop(\/|$)/.test(pathname)) navigate(pathname.replace("my-shop", "my-store") + search, { replace: true }); }, [pathname]);
  const cast = castOf(m);
  const person = personNow(cast, search);
  const me = person.who;
  const area = areaOf(pathname);
  const base: string = MARKET_LINKS[area];
  const path = useMemo(() => pathname.slice(base.length).split("/").filter(Boolean), [pathname, base]);
  const [next, setNext] = useState<string | null>(null);
  const lang = useLang();
  const [bell, setBell] = useState(false);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(new Date());
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const [down, setDown] = useState(false);
  const toastBox = useRef<HTMLDivElement>(null);

  useScrollBack();
  useEffect(() => {
    void m.q(null, "clock").then(([r]) => setNow(new Date(r.t)), console.error);
  }, [m, version]);
  useEffect(() => {
    // Expired carts, automatic receiving, clearing: the server does its rounds when someone is here.
    const t = setInterval(() => void m.tick().then(() => setVersion((v) => v + 1), console.error), 30000);
    return () => clearInterval(t);
  }, [m]);
  useEffect(() => {
    if (!say) return;
    // Shown again each time, so it lies above a sheet that is open.
    toastBox.current?.hidePopover();
    toastBox.current?.showPopover();
    const inside = [...document.querySelectorAll("dialog[open] .said")].pop();
    if (inside) inside.textContent = say.text;
    const t = setTimeout(() => { setSay(null); if (inside) inside.textContent = ""; }, 3200);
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
  const after = useRef<((who: string) => Promise<unknown>) | null>(null);
  const login = useCallback((to: string, then?: (who: string) => Promise<unknown>) => { after.current = then ?? null; setNext(to); }, []);
  // Screen readers and translators go by this.
  useEffect(() => { const el = document.documentElement, was = el.lang; el.lang = lang === "th" ? "th" : "en"; return () => void (el.lang = was); }, [lang]);
  // `lang` is there so every page is drawn again in the other language.
  const app = useMemo<App>(() => ({ m, me, now, version, path, go, act, toast, lost, login, explain: setTopic, lang }), [m, me, now, version, path, go, act, toast, lost, login, lang]);
  // Letters and receipts are written in the language this person reads.
  useEffect(() => { if (me) void m.call(me, "lang_set", lang === "th" ? "th" : "en").catch(console.error); }, [m, me, lang]);

  const become = (id: string) => {
    const here = area === "admin" ? id === "admin" : area === "shop" || id !== "admin";
    navigate(`${here ? pathname : id === "admin" ? MARKET_LINKS.admin : MARKET_LINKS.shop}?as=${id}`);
  };
  const signIn = async (id: string) => {
    const who = cast.find((p) => p.id === id)!.who;
    // Own works and sold out ones stay behind.
    for (const [listing, qty] of Object.entries(guestCart.read())) await m.call(who, "cart_set", listing, qty).catch((e: Error) => { if (e.message === "own_work") toast(tx("งานของคุณเองซื้อไม่ได้ เอาออกจากตะกร้าให้แล้ว", "We took your own work out of the cart")); });
    for (const [listing, text] of Object.entries(guestCart.texts())) if (text) await m.call(who, "cart_text", listing, text).catch(() => undefined);
    guestCart.clear();
    // The heart, the follow or the coupon they pressed before they were asked who they are.
    const then = after.current; after.current = null;
    if (then) await then(who).catch((e) => toast(errorText(e)));
    setNext(null);
    navigate(`${next}${next?.includes("?") ? "&" : "?"}as=${id}`);
  };
  const inDetail = (path.length > 1 && !(area === "shop" && path[0] === "pay")) || path[0] === "checkout";
  const on = area === "shop" && ["cart", "checkout", "pay"].includes(path[0]) ? "cart" : area;
  const allowed = area !== "admin" || person.id === "admin";

  return (
    <AppContext.Provider value={app}>
      <Header on={on} person={person} home={area === "shop" && !path[0]} onBell={() => setBell(true)} />
      <main className="sc-main mk">
        <PreviewBar person={person} become={become} />
        {down && <div className="banner" role="alert"><span>{tx("โหลดข้อมูลไม่สำเร็จ", "We couldn't load this")}<small>{tx("ของและเงินของคุณยังอยู่ครบ", "Your orders and money are safe")}</small></span><Btn kind="line" onClick={() => { setDown(false); setVersion((v) => v + 1); }}>Try again</Btn></div>}
        <div className={area !== "shop" && allowed && me ? "lay" : undefined}>
          {area !== "shop" && allowed && me ? <Side area={area} here={path[0] ?? ""} name={person.name} detail={inDetail} />
            : !inDetail && !path[0] && <h1 className={area === "shop" ? "area shop-h1" : "area"}>{TITLE[area]}</h1>}
          <div className={inDetail ? "mk-page detail" : "mk-page"} key={`${person.id}-${area}`}>
            {!allowed ? <Empty text={tx("ส่วนนี้สำหรับทีม SAMECOR เท่านั้น", "This part is for the SAMECOR team")} />
              : area === "shop" ? <BuyerApp /> : area === "my" ? <MyApp /> : area === "admin" ? <AdminApp /> : <SellerApp />}
          </div>
        </div>
        <LangLink />
        {bell && <Notices onClose={() => setBell(false)} admin={person.id === "admin"} />}
        {topic && <GuideSheet about={topic} onClose={() => setTopic(null)} />}
        <Push as={person.id} />
        {next && <Login cast={cast} onPick={(id) => void signIn(id)} onClose={() => setNext(null)} />}
        <div className="toast" role="status" ref={toastBox} {...({ popover: "manual" } as object)}>{say && <span key={say.n}>{say.text}</span>}</div>
      </main>
      <TabBar on={on} admin={person.id === "admin"} />
    </AppContext.Provider>
  );
}

const Push = ({ as }: { as: string }) => { usePush(as); return null; };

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
  const paused = selling && shop?.status === "suspended";
  const ready = !selling || shop?.status === "approved" || paused;
  const self = useRows(area === "my" && me ? "person" : null, [me])?.[0];
  const strip = useRef<HTMLElement>(null);
  // On phones the strip is wider than the screen: bring the open section into view.
  useEffect(() => {
    const on = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (on) strip.current!.scrollLeft = on.offsetLeft - 40;
  }, [here, ready]);
  return (
    <aside className={detail ? "side in-detail" : "side"} data-store={selling && ready && !paused ? (here ? "part" : "home") : undefined}>
      {selling && ready && !paused && !!here && <Link to={MARKET_LINKS.studio} className="back to-store"><Icon name="back" />My Store</Link>}
      {selling && ready && !paused && ["wallet", "numbers", "page", "discounts"].includes(here) && <h2 className="part-name">{TABS.studio.find(([p]) => p === here)![1]}</h2>}
      <Face src={(shop ?? self)?.avatar} name={shop?.name ?? name} />
      <h1 className="area">{TITLE[area]}</h1>
      <p className="handle">{shop?.name ?? name}</p>
      {area !== "admin" && ready && !paused && (
        <div className="side-do">
          {selling ? <><Btn onClick={() => go("works?new")}>Add a work</Btn><Btn kind="line" onClick={() => go(`${MARKET_LINKS.shop}/shop/${me}`)}>View shop</Btn></>
            : <Btn onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn>}
        </div>
      )}
      {ready && (
        <nav className="tabs" ref={strip} aria-label={TITLE[area]}>
          {TABS[area].filter(([p]) => !paused || ["orders", "messages", "wallet"].includes(p)).map(([p, label, icon]) => (
            <Link key={p} to={p ? `${MARKET_LINKS[area]}/${p}` : MARKET_LINKS[area]} aria-current={here === p ? "page" : undefined}>
              <Icon name={icon} />{label}{p === "messages" && !!chats && <i className="count" aria-label={`${chats} unread`}>{chats}</i>}
            </Link>
          ))}
        </nav>
      )}
    </aside>
  );
}

/** Marketplace (preview), a place of its own under /market: shop, My Shopping, My Store and our back office. */
export default function MarketPage() {
  const [m] = useState(() => new Remote());
  const [at, setAt] = useState<"" | "door" | "in" | "failed">("");
  const [key, setKey] = useState<string>();
  usePageSeo({ title: "Marketplace", path: MARKET_LINKS.shop, noindex: true });
  const start = useCallback(() => m.start().then(() => {
    setAt("in");
    // The home screen icon opens as the same person.
    document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.setAttribute("href", `/api/market?app=${encodeURIComponent(m.app)}`);
  }), [m]);
  useEffect(() => {
    const by = linkKey();
    const out = (e: Error) => { if (e.message === "need_link" || e.message === "need_name") { setKey(by.key); setAt("door"); } else { console.error(e); setAt("failed"); } };
    // Somebody who is in already stays who they are, unless the link is the owner's.
    const first = by.fresh ? m.enter({ pass: by.pass, key: by.key }).catch((e: Error) => { if (!["need_name", "need_link"].includes(e.message)) throw e; }) : Promise.resolve();
    void first.then(start).catch(out);
  }, [m, start]);
  return at === "in" ? <Shell m={m} /> : at === "door" ? <Door m={m} tryKey={key} onIn={() => void start().catch(() => setAt("failed"))} />
    : <main className="sc-main mk"><p className="empty">{at ? tx("เปิดร้านทดสอบไม่สำเร็จ ลองรีเฟรชอีกครั้ง", "The preview didn't open. Refresh the page") : tx("กำลังเปิดร้านทดสอบ", "Opening the preview")}</p></main>;
}
