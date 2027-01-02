import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Topic } from "./guide";
import { Link } from "react-router-dom";
import { SC_LINKS } from "@/redesign/routes";
import { useBackCloses } from "@/redesign/shell/panels";
import { broken, type Query, type Remote, type Row } from "./market";
import { ERRORS, pick, STATUS, tx } from "./words";

export type App = {
  m: Remote;
  /** null = nobody signed in */
  me: string | null;
  now: Date;
  version: number;
  path: string[];
  /** Inside this part of the marketplace; an address that starts with / goes anywhere. */
  go: (path: string) => void;
  /** Run a change, refresh every list, say what happened. Answers false when it was refused. */
  act: (work: () => Promise<unknown>, done?: string) => Promise<boolean>;
  toast: (text: string) => void;
  /** Something could not be read; the page says so instead of showing an empty list. */
  lost: () => void;
  /** Ask to sign in, then go on to `next`. */
  login: (next: string, then?: (who: string) => Promise<unknown>) => void;
  /** Open the picture and the full words about something. */
  explain: (topic: Topic) => void;
  lang: string;
};
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

export const errorText = (e: unknown) => {
  const code = e instanceof Error ? e.message : String(e);
  if (!ERRORS[code]) console.error(e);
  return pick(ERRORS[code]) || tx("ทำรายการไม่สำเร็จ ลองอีกครั้ง", "That didn't work. Try again");
};

/** Read again after every change. No name = nothing to read now. */
export function useRows(name: Query | null, params: unknown[] = []): Row[] | null {
  const { m, me, version, lost } = useApp();
  const key = `${me}|${name}|${JSON.stringify(params)}`;
  const [state, setState] = useState<{ key: string; rows: Row[] } | null>(null);
  useEffect(() => {
    if (!name) return;
    let live = true;
    m.q(me, name, params).then((rows) => live && setState({ key, rows }), (e) => {
      if (!live) return;
      console.error(e);
      if (broken(e)) lost();
      else setState({ key, rows: [] });
    });
    return () => void (live = false);
  }, [key, version]);
  return state?.key === key ? state.rows : null;
}

/** This page, with what is open on it, but not who was looking. */
export const here = () => { const q = new URLSearchParams(location.search); q.delete("as"); return `${location.pathname}${q.size ? `?${q}` : ""}`; };
/** Inside a popup, until its list is here. The page's own message about a lost connection is behind it. */
export function Wait() {
  const { act } = useApp();
  const [long, setLong] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLong(true), 5000); return () => clearTimeout(t); }, [long]);
  return <div className="send-none" role="status"><p>{long ? tx("โหลดไม่สำเร็จ", "We couldn't load this") : tx("กำลังโหลด", "Loading")}</p>{long && <Btn kind="line" onClick={async () => { await act(async () => undefined); setLong(false); }}>Try again</Btn>}</div>;
}

const PATHS: Record<string, string> = {
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-4 0-5-4-2.500-4S12 7 12 7zM12 7c4 0 5-4 2.500-4S12 7 12 7z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  forever: "M12 12c-2-3-3.500-4-5.500-4a4 4 0 0 0 0 8c2 0 3.500-1 5.500-4zM12 12c2-3 3.500-4 5.500-4a4 4 0 0 1 0 8c-2 0-3.500-1-5.500-4z",
  shop: "M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2",
  cart: "M3 4h3l2 12h10l2-8H7M9 20h.01M17 20h.01",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01",
  wallet: "M4 7h15v12H4zM4 7l11-3v3M15 13h4",
  gear: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM15 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0z",
  right: "M9 6l6 6-6 6",
  arrow: "M19 12H5M11 6l-6 6 6 6",
  send: "M5 12h14M13 6l6 6-6 6",
  more: "M5 11.500h.01v1H5zM12 11.500h.01v1H12zM19 11.500h.01v1H19z",
  tag: "M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6",
  book: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h3",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  trash: "M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500",
  plus: "M12 5v14M5 12h14",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c.6-4 3.8-6 8-6s7.4 2 8 6",
  down: "M6 9l6 6 6-6",
  chat: "M4 5h16v11H10l-4 4v-4H4z",
  badge: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  chart: "M5 20V10M12 20V4M19 20v-7",
  list: "M4 7l1.5 1.5L8 6M4 14l1.5 1.500L8 13M11 7.500h9M11 14.500h9",
  search: "M11 17.500a6.500 6.500 0 1 0 0-13a6.500 6.500 0 0 0 0 13zM16 16l4 4",
  filter: "M4 7h16M7 12h10M10 17h4",
  check: "M5 12.500l4.5 4.500L19 7.5",
  video: "M4 7h11v10H4zM15 11l5-3v8l-5-3z",
  camera: "M4 8h4l1.5-3h5L16 8h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  pin: "M12 21c-4-5-7-8-7-11a7 7 0 0 1 14 0c0 3-3 6-7 11zM12 12.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5z",
  print: "M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z",
  truck: "M3 6h11v10H3zM14 9h4l3 4v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  phone: "M8 3h8v18H8zM11 18h2",
  bank: "M4 10l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16",
  turn: "M4 10.500a1.500 1.500 0 0 1 1.500-1.500h7a1.500 1.500 0 0 1 1.500 1.500v7a1.500 1.500 0 0 1-1.500 1.500h-7a1.500 1.500 0 0 1-1.500-1.500zM11 4h3a5 5 0 0 1 5 5v3M16 9.500l3 3 3-3",
  ruler: "M4 15.500L15.500 4 20 8.500 8.500 20zM7 12.500l2 2M10 9.500l3 3M13 6.500l2 2",
  spin: "M12 4c4.500 0 8 2 8 4.500S16.500 13 12 13 4 11 4 8.500 7.500 4 12 4zM4 8.500v7C4 18 7.500 20 12 20M9.500 17.500L12 20l-2.500 2.500",
  undo: "M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  star: "M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z",
  globe: "M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17zM3.500 12h17M12 3.500c5 5 5 12 0 17c-5-5-5-12 0-17",
  heart: "M12 20C5 15.500 3.500 12 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 3-1.500 6.500-8.500 11z",
  share: "M20.5 5.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20.5 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1",
  room: "M8 3.5h8v6H8zM4 13v5.5h16V13M4 15.5h16M5.5 18.5v2M18.5 18.5v2",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.600L7 7M17 17l1.4 1.400M5.6 18.400L7 17M17 7l1.4-1.4",
  save: "M12 4v11M7 10.500l5 5 5-5M5 20h14",
};
export const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export function Btn({ children, onClick, kind = "main", disabled, type, label }: { label?: string; children: ReactNode; onClick?: () => unknown; kind?: "main" | "line"; disabled?: boolean; type?: "submit" }) {
  const [busy, setBusy] = useState(false);
  // The state shows a moment later; a second tap can come before that.
  const running = useRef(false);
  return (
    <button
      type={type ?? "button"}
      aria-label={label}
      className={kind === "line" ? "btn ghost" : "btn main"}
      disabled={disabled || busy}
      onClick={onClick && (async () => {
        if (running.current) return;
        const work = onClick();
        if (!(work instanceof Promise)) return;
        running.current = true;
        setBusy(true);
        try { await work; } finally { running.current = false; setBusy(false); }
      })}
    >
      {children}
    </button>
  );
}

/** The small i: everything we could say about this, behind one tap. */
export const Info = ({ about, label }: { about: Topic; label?: string }) => {
  const { explain } = useApp();
  return (
    <button type="button" className={label ? "info named" : "info"} aria-label={label ? undefined : tx("อธิบายเพิ่ม", "More about this")} onClick={(e) => { e.preventDefault(); explain(about); }}>
      <i aria-hidden="true">i</i>{label}
    </button>
  );
};

/** `bad` = what is wrong with it, shown in red. */
export const Field = ({ label, hint, children, info, bad }: { label: string; hint?: string; children: ReactNode; info?: Topic; bad?: string | false }) => (
  <div className={bad ? "field bad" : "field"}>
    <label><span className="lab">{label}</span>{children}</label>
    {info && <Info about={info} />}
    {bad ? <small role="alert">{bad}</small> : hint && <small>{hint}</small>}
  </div>
);

export const Card = ({ title, sub, children, side, look, info }: { title?: string; sub?: string; children?: ReactNode; side?: ReactNode; look?: string; info?: Topic }) => (
  <section className={look ? `card ${look}` : "card"}>
    {(title || side) && (
      <header>
        <div>
          {title && <h2>{title}{info && <Info about={info} />}</h2>}
          {sub && <p className="th">{sub}</p>}
        </div>
        {side}
      </header>
    )}
    {children}
  </section>
);

/** An address that leads nowhere: taken down, mistyped, or somebody else's. */
export const Gone = ({ to = "" }: { to?: string }) => { const { go } = useApp(); return <Empty text={tx("ไม่พบหน้านี้ หรือบัญชีนี้เปิดดูไม่ได้", "This isn't here, or not for this account")} action={<Btn onClick={() => go(to)}>Back</Btn>} />; };

export const Empty = ({ text, action }: { text: string; action?: ReactNode }) => (
  <div className="empty">
    <p>{text}</p>
    {action}
  </div>
);

export const Status = ({ s }: { s: string }) => <span className={`tag s-${s}`}>{STATUS[s][0]}</span>;

export const KV = ({ rows }: { rows: [string, ReactNode, Topic?][] }) => (
  <dl className="kv">
    {rows.map(([k, v, about]) => (
      <div key={k}>
        <dt>{k}{about && <Info about={about} />}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

const Close = createContext<() => void>(() => undefined);
/** Closes the sheet it is in, asking first when something was typed. */
/** Closes the dialog it is in, then does the rest on the page. */
export function LeaveBtn({ children, then }: { children: ReactNode; then: () => void }) { const close = useContext(Close); return <Btn onClick={() => { close(); setTimeout(then, 60); }}>{children}</Btn>; }
export const BackBtn = ({ label = "Back" }: { label?: string }) => <Btn kind="line" onClick={useContext(Close)}>{label}</Btn>;

/**
 * `look` changes it on computers only: "wide" = room for two columns, "drop" = hangs under the bell.
 * "page" = fills the screen. `onBack` = Esc and the phone's back button go one step back inside it first.
 * `dirty` = something was typed: Esc, × and a tap outside ask before throwing it away. `onDraft` = or keep it for later.
 */
export function Sheet({ title, sub, onClose, children, look, dirty, info, onBack, onDraft }: { onDraft?: () => void; title: string; sub?: string; onClose: () => void; children: ReactNode; look?: "wide" | "drop" | "guide" | "photo" | "page"; onBack?: () => void; dirty?: boolean; info?: Topic }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sure, setSure] = useState(false);
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    ref.current?.showModal();
    (ref.current?.querySelector<HTMLElement>("[data-first]") ?? ref.current)?.focus();
    // However it goes away, the keyboard is back where it was.
    return () => void setTimeout(() => { if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); });
  }, []);
  const close = () => (dirty && !sure ? setSure(true) : ref.current?.close());
  // The phone's Back button goes one step back inside it, or closes it; never the page under it.
  const page = look === "page";
  const [armed, setArmed] = useState(true);
  useBackCloses(armed, () => {
    if (onBack) onBack(); else close();
    // Still here, because something typed is waiting for an answer: Back is needed again.
    if (ref.current?.open) { setArmed(false); setTimeout(() => setArmed(true)); }
  });
  const closed = () => {
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    if (!page || !history.state?.scLayer) return onClose();
    // A page of its own often leads on to another address: its step in the browser's history goes first.
    addEventListener("popstate", () => onClose(), { once: true });
    setArmed(false);
  };
  return (
    <dialog ref={ref} tabIndex={-1} className={look ? `sheet ${look}` : "sheet"} aria-label={title} onClose={(e) => e.target === ref.current && closed()}
      onCancel={(e) => { if (onBack && e.target === ref.current) { e.preventDefault(); onBack(); } else if (dirty) { e.preventDefault(); setSure(true); } }} onClick={(e) => e.target === ref.current && close()}>
      <div className="sheet-in">
        <header>
          <div>
            <h2>{title}{info && <Info about={info} />}</h2>
            {sub && <p className="th">{sub}</p>}
          </div>
          <button type="button" className="round" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </header>
        <Close.Provider value={close}>{children}</Close.Provider>
        {/* While a dialog is open nothing outside it is read aloud, so what the page says is said in here too. */}
        <p className="unseen said" role="status" />
        {sure && (
          <div className="sure" role="alertdialog" aria-label="Leave without saving?">
            <span>{tx("ยังไม่ได้บันทึก ทิ้งที่พิมพ์ไว้ไหม", "Not saved yet. Throw it away?")}</span>
            <Btn kind="line" onClick={() => ref.current?.close()}>Discard</Btn>{onDraft && <Btn kind="line" onClick={onDraft}>Save draft</Btn>}<Btn onClick={() => setSure(false)}>Keep editing</Btn>
          </div>
        )}
      </div>
    </dialog>
  );
}

export const Back = ({ to, label }: { to: string; label: string }) => {
  const { go } = useApp();
  return <button type="button" className="back" onClick={() => go(to)}><Icon name="back" />{label}</button>;
};

/** The ways back to the rest of SAMECOR. `profile` = the shop's own handle. */
export const Elsewhere = ({ profile }: { profile?: string }) => {
  const links: [icon: string, label: string, to: string][] = [["image", "My Studio", SC_LINKS.myStudio], ["user", profile ? `@${profile}` : "My profile", profile ? `/@${profile}` : SC_LINKS.myProfile], ["plus", "Post a work", SC_LINKS.upload], ["home", "Explore", SC_LINKS.home]];
  return <Card title="On SAMECOR"><nav className="else" aria-label="On SAMECOR">{links.map(([icon, label, to]) => <Link key={to} to={to}><Icon name={icon} />{label}</Link>)}</nav></Card>;
};

/** A person to ask, on every page where something can go wrong. */
export const Help = ({ about }: { about?: string }) => (
  <Card title="Need help?" sub={tx("ทีมงานตอบภายใน 1 วันทำการ", "Our team answers within a business day")}>
    <div className="acts"><a className="btn ghost" href="https://lin.ee/SsLcqdK" target="_blank" rel="noreferrer">LINE @samecor</a><a className="btn ghost" href={`mailto:support@samecor.com${about ? `?subject=${encodeURIComponent(about)}` : ""}`}>E-mail</a></div>
  </Card>
);

export const LoginFirst = ({ title, text }: { title: string; text: string }) => {
  const { login } = useApp();
  return (
    <div className="narrow"><Card title={title} sub={text}><div className="acts"><Btn onClick={() => login(here())}>Log in</Btn></div></Card></div>
  );
};

export const BANKS = ["KBank", "SCB", "Bangkok Bank", "Krungthai", "Krungsri", "ttb", "GSB", "UOB"];
/** The database wants the same: a name, and 10 to 15 digits. */
export const wrongBank = (f: Row) => ({
  holder: String(f.holder ?? "").trim().length < 2 && tx("ใส่ชื่อบัญชีตามสมุดบัญชี", "The name as in the bank book"),
  account: !/^\d{10,15}$/.test(String(f.account ?? "").replace(/\D/g, "")) && tx("เลขบัญชี 10–15 หลัก", "10 to 15 digits"),
});
/** Where money goes: an artist's income, a buyer's refund. */
export function BankFields({ f, setF, info, tried }: { f: Row; setF: (f: any) => void; info?: Topic; tried?: boolean }) {
  const bad = tried ? wrongBank(f) : { holder: false as const, account: false as const };
  return (
    <>
      <Field label="Bank"><select value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })}>{BANKS.map((b) => <option key={b}>{b}</option>)}</select></Field>
      <Field label="Account name" info={info} bad={bad.holder}><input value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} autoComplete="off" /></Field>
      <Field label="Account number" bad={bad.account} hint={tx("พรีวิว: ใส่เลขสมมติ 10 หลัก", "Preview: make up 10 digits")}><input inputMode="numeric" maxLength={18} value={f.account} onChange={(e) => setF({ ...f, account: e.target.value.replace(/[^\d-]/g, "") })} placeholder="012-3-45678-9" autoComplete="off" /></Field>
    </>
  );
}

/** Tap to copy: a tracking number, an account. */
export function Copy({ text }: { text: string }) {
  const { act } = useApp();
  return <button type="button" className="copy" aria-label={`Copy ${text}`} onClick={() => act(() => navigator.clipboard.writeText(text), tx("คัดลอกแล้ว", "Copied"))}><b className="num">{text}</b><Icon name="copy" /></button>;
}

/** A button that asks first. With `field` there is a line to write, `least` letters long. */
export function Ask({ label, title, sub, field, least = 3, run, done, kind = "line", ok = "Confirm", link, info, children }: {
  label: string; title: string; sub?: string; field?: string; children?: ReactNode; least?: number; run: (text: string) => Promise<unknown>; done?: string; kind?: "main" | "line"; ok?: string; link?: boolean; info?: Topic;
}) {
  const { act } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <>
      {link ? <button type="button" className="link" onClick={() => setOpen(true)}>{label}</button> : <Btn kind={kind} onClick={() => setOpen(true)}>{label}</Btn>}
      {open && (
        <Sheet title={title} sub={sub} info={info} onClose={() => setOpen(false)}>
          {field && <Field label={field}><input value={text} onChange={(e) => setText(e.target.value)} data-first="" /></Field>}
          {children}
          <div className="acts">
            <BackBtn />
            <Btn disabled={!!field && text.trim().length < least} onClick={async () => { if (await act(() => run(text), done)) setOpen(false); }}>{ok}</Btn>
          </div>
        </Sheet>
      )}
    </>
  );
}
