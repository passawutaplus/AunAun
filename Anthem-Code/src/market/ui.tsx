import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { broken, type Query, type Remote, type Row } from "./market";
import { ERRORS, STATUS } from "./words";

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
  login: (next: string) => void;
};
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

export const errorText = (e: unknown) => {
  const code = e instanceof Error ? e.message : String(e);
  if (!ERRORS[code]) console.error(e);
  return ERRORS[code] ?? "ทำรายการไม่สำเร็จ ลองอีกครั้ง";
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

const PATHS: Record<string, string> = {
  shop: "M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2",
  cart: "M3 4h3l2 12h10l2-8H7M9 20h.01M17 20h.01",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01",
  wallet: "M4 7h15v12H4zM4 7l11-3v3M15 13h4",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6",
  book: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h3",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c.6-4 3.800-6 8-6s7.400 2 8 6",
  down: "M6 9l6 6 6-6",
  chat: "M4 5h16v11H10l-4 4v-4H4z",
  badge: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  chart: "M5 20V10M12 20V4M19 20v-7",
  list: "M4 7l1.5 1.5L8 6M4 14l1.500 1.500L8 13M11 7.500h9M11 14.500h9",
  filter: "M4 7h16M7 12h10M10 17h4",
  check: "M5 12.500l4.500 4.500L19 7.500",
  save: "M12 4v11M7 10.500l5 5 5-5M5 20h14",
};
export const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export function Btn({ children, onClick, kind = "main", disabled, type }: { children: ReactNode; onClick?: () => unknown; kind?: "main" | "line"; disabled?: boolean; type?: "submit" }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type={type ?? "button"}
      className={kind === "line" ? "btn ghost" : "btn main"}
      disabled={disabled || busy}
      onClick={onClick && (async () => {
        setBusy(true);
        try { await onClick(); } finally { setBusy(false); }
      })}
    >
      {children}
    </button>
  );
}

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="field">
    <span className="lab">{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

export const Card = ({ title, sub, children, side, look }: { title?: string; sub?: string; children?: ReactNode; side?: ReactNode; look?: string }) => (
  <section className={look ? `card ${look}` : "card"}>
    {(title || side) && (
      <header>
        <div>
          {title && <h2>{title}</h2>}
          {sub && <p className="th">{sub}</p>}
        </div>
        {side}
      </header>
    )}
    {children}
  </section>
);

export const Empty = ({ text, action }: { text: string; action?: ReactNode }) => (
  <div className="empty">
    <p>{text}</p>
    {action}
  </div>
);

export const Status = ({ s }: { s: string }) => <span className={`tag s-${s}`}>{STATUS[s][0]}</span>;

export const KV = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="kv">
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

/** `look` changes it on computers only: "wide" = a two column form, "drop" = hangs under the bell. */
export function Sheet({ title, sub, onClose, children, look }: { title: string; sub?: string; onClose: () => void; children: ReactNode; look?: "wide" | "drop" }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className={look ? `sheet ${look}` : "sheet"} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="sheet-in">
        <header>
          <div>
            <h2>{title}</h2>
            {sub && <p className="th">{sub}</p>}
          </div>
          <button type="button" className="round" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export const LoginFirst = ({ title, text }: { title: string; text: string }) => {
  const { login } = useApp();
  return (
    <div className="narrow"><Card title={title} sub={text}><div className="acts"><Btn onClick={() => login(location.pathname)}>Log in</Btn></div></Card></div>
  );
};

export function BankFields({ f, setF }: { f: Row; setF: (f: any) => void }) {
  return (
    <>
      <Field label="Bank"><select value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })}>{["KBank", "SCB", "Bangkok Bank", "Krungthai", "Krungsri", "ttb"].map((b) => <option key={b}>{b}</option>)}</select></Field>
      <Field label="Account name" hint="ต้องตรงกับชื่อที่ยืนยันตัวตน"><input value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} /></Field>
      <Field label="Last 4 digits" hint="พรีวิวไม่เก็บเลขบัญชีเต็ม ใส่เลขสมมติได้"><input inputMode="numeric" maxLength={4} value={f.last4} onChange={(e) => setF({ ...f, last4: e.target.value.replace(/\D/g, "") })} /></Field>
    </>
  );
}

/** A button that asks first, with an optional line to write. */
export function Ask({ label, title, sub, field, run, done, kind = "line", ok = "Confirm", link }: {
  label: string; title: string; sub?: string; field?: string; run: (text: string) => Promise<unknown>; done?: string; kind?: "main" | "line"; ok?: string; link?: boolean;
}) {
  const { act } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <>
      {link ? <button type="button" className="link" onClick={() => setOpen(true)}>{label}</button> : <Btn kind={kind} onClick={() => setOpen(true)}>{label}</Btn>}
      {open && (
        <Sheet title={title} sub={sub} onClose={() => setOpen(false)}>
          {field && <Field label={field}><input value={text} onChange={(e) => setText(e.target.value)} autoFocus /></Field>}
          <div className="acts">
            <Btn kind="line" onClick={() => setOpen(false)}>Back</Btn>
            <Btn onClick={async () => { if (await act(() => run(text), done)) setOpen(false); }}>{ok}</Btn>
          </div>
        </Sheet>
      )}
    </>
  );
}
