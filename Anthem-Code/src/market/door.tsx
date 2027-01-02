import { useEffect, useState } from "react";
import { PASS } from "./flag";
import type { Remote } from "./market";
import { Btn, errorText, Field, Sheet } from "./ui";
import { tx } from "./words";

const KEY = "mk-try";
/** The key in the link that was opened. Taken out of the address, so a screenshot or a copied link doesn't carry it. */
export function linkKey(): { key?: string; pass?: string; fresh?: boolean } {
  const q = new URLSearchParams(location.search);
  const key = q.get("key") ?? q.get("try"), pass = q.get("pass");
  if (key === null && pass === null) {
    const kept = localStorage.getItem(KEY) ?? undefined, waiting = localStorage.getItem(PASS);
    localStorage.removeItem(PASS);
    return waiting ? { key: kept, pass: waiting, fresh: true } : { key: kept };
  }
  // The owner's key is used once; the testers' one is kept for when everything has been cleared.
  if (q.get("try")) localStorage.setItem(KEY, q.get("try")!);
  for (const k of ["key", "try", "pass"]) q.delete(k);
  history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
  return { key: key ?? undefined, pass: pass ?? undefined, fresh: true };
}

/** First visit by the testers' link: a name, and in. */
export function Door({ m, tryKey, onIn }: { m: Remote; tryKey?: string; onIn: () => void }) {
  const [name, setName] = useState("");
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const enter = async () => {
    if (name.trim().length < 2) return setBad(tx("ใส่ชื่อเล่น 2 ตัวขึ้นไป", "At least 2 letters"));
    setBusy(true);
    await m.enter({ key: tryKey, name }).then(onIn, (e) => { setBad(errorText(e)); setBusy(false); });
  };
  return (
    <main className="sc-main mk"><form className="door" onSubmit={(e) => { e.preventDefault(); void enter(); }}>
      <img src="/icons/market-192.png" alt="" width="72" height="72" />
      <h1>Marketplace trial</h1>
      {tryKey ? <>
        <p>{tx("ลองซื้อและลองขายงานศิลปะ เงินจำลองทั้งหมด", "Try buying and selling art. The money is pretend")}</p>
        <Field label="Your nickname" bad={bad}><input value={name} maxLength={30} autoComplete="off" onChange={(e) => { setName(e.target.value); setBad(""); }} /></Field>
        <Btn type="submit" disabled={busy}>{busy ? "Setting up" : "Start"}</Btn>
        <small>{tx("ผู้ทดลองคนอื่นเห็นสิ่งที่คุณใส่ อย่าใช้ชื่อจริง ที่อยู่ หรือบัตรจริง", "Other testers can see what you enter. No real names, addresses or cards")}</small>
      </> : <p>{tx("เปิดจากลิงก์ทดลองที่ได้รับ", "Open it with the trial link you were given")}</p>}
    </form></main>
  );
}

type Prompt = Event & { prompt: () => Promise<unknown> };
let ready: Prompt | null = null;
if (typeof window !== "undefined") window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ready = e as Prompt; window.dispatchEvent(new Event("mk-install")); });

/** The trial app: the same pages, from an icon of their own on the home screen. */
export function Install() {
  const [open, setOpen] = useState(false);
  const [can, setCan] = useState(!!ready);
  useEffect(() => { const on = () => setCan(true); window.addEventListener("mk-install", on); return () => window.removeEventListener("mk-install", on); }, []);
  if (matchMedia("(display-mode: standalone)").matches) return null;
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return (
    <>
      <span className="lab">Trial app</span>
      <Btn kind="line" onClick={() => { if (can && ready) { void ready.prompt(); ready = null; setCan(false); } else setOpen(true); }}>Add to home screen</Btn>
      {open && (
        <Sheet title="Add to home screen" onClose={() => setOpen(false)}>
          <ol className="how">{(apple ? [tx("เปิดหน้านี้ใน Safari", "Open this page in Safari"), tx("กดปุ่มแชร์", "Tap Share"), tx("เลือก “เพิ่มไปยังหน้าจอโฮม”", "Choose “Add to Home Screen”")]
            : [tx("เปิดหน้านี้ใน Chrome", "Open this page in Chrome"), tx("กดเมนู ⋮ มุมขวาบน", "Open the ⋮ menu"), tx("เลือก “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก”", "Choose “Install app” or “Add to home screen”")]).map((s) => <li key={s}>{s}</li>)}</ol>
        </Sheet>
      )}
    </>
  );
}
