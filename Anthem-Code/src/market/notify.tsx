import { useEffect, useRef, useState } from "react";
import { getLang, setLang } from "@/lib/i18n";
import type { Row } from "./market";
import { Btn, Card, Icon, Sheet, useApp, useRows } from "./ui";
import { dayTime, tx } from "./words";

/** A notice in the reader's language. */
const wordsOf = (n: Row) => ({ title: tx(n.title, n.title_en || n.title), body: tx(n.body, n.title_en ? n.body_en : n.body) });
const ICON: Record<string, string> = { orders: "box", chat: "chat", money: "wallet", account: "user", tips: "bell" };
const settingsOf = (path: string) => (path.startsWith("/market/my-store") ? "/market/my-store/settings/notifications" : "/market/my/settings/notifications");

/** The bell. Every line goes to the page it is about. */
export function Notices({ onClose, admin }: { onClose: () => void; admin: boolean }) {
  const { m, me, act, go } = useApp();
  const rows = useRows("notices");
  const close = () => { onClose(); if (rows?.some((n) => !n.read)) void act(() => m.call(me, "notices_read")); };
  return (
    <Sheet title="Notifications" look="drop" onClose={close}>
      {rows && !rows.length && <p className="th">{tx("ยังไม่มีแจ้งเตือน", "Nothing yet")}</p>}
      <ul className="notes bells">
        {rows?.map((n) => {
          const w = wordsOf(n);
          return (
            <li key={n.id} className={n.read ? "" : "new"}><button type="button" onClick={(e) => { e.currentTarget.closest("dialog")?.close(); go(n.path || location.pathname); }}>
              <span className="ic"><Icon name={ICON[n.topic] ?? "bell"} /></span><span><b>{w.title}</b>{w.body && <span>{w.body}</span>}<small>{dayTime(n.at)}</small></span>
            </button></li>
          );
        })}
      </ul>
      {!admin && <div className="acts"><Btn kind="line" onClick={() => { close(); go(settingsOf(location.pathname)); }}>Notification settings</Btn></div>}
    </Sheet>
  );
}

const ON = "mk-push";
const lastKey = (me: string) => `mk-push-last-${me}`;
const canPush = () => "Notification" in window && "serviceWorker" in navigator;
export const pushOn = () => canPush() && Notification.permission === "granted" && localStorage.getItem(ON) === "on";

/**
 * Preview: shows new notices on the device while the site is open, through the main site's service worker (public/sw.js), which
 * also handles the tap. On samecor.com notices go through the site's own push instead and arrive with the site closed.
 */
export function usePush(as: string) {
  const { me } = useApp();
  const rows = useRows(me ? "notices" : null);
  useEffect(() => {
    if (!me || !rows) return;
    const top = rows[0]?.id ?? 0;
    const last = Number(localStorage.getItem(lastKey(me)) ?? top);
    localStorage.setItem(lastKey(me), String(top));
    if (!pushOn()) return;
    const fresh = rows.filter((n) => n.id > last && n.push && !n.read).slice(0, 4).reverse();
    if (fresh.length) void navigator.serviceWorker.ready.then((reg) => Promise.all(fresh.map((n) => {
      const w = wordsOf(n);
      return reg.showNotification(w.title, { body: w.body, icon: "/icons/icon-192.png", tag: `market-${n.id}`, data: { url: `${n.path}?as=${as}` } });
    }))).catch(console.error);
  }, [me, rows]);
}

const TOPICS: [string, string, [string, string], boolean][] = [
  ["orders", "Orders", ["ของออก ของถึง ครบกำหนด", "Shipped, arrived, due"], true],
  ["chat", "Messages", ["ข้อความใหม่ ส่งเมลเมื่อไม่ได้อ่านครบวัน", "New ones. By e-mail when unread for a day"], true],
  ["tips", "Reminders", ["รีวิว ร้านกลับมาเปิด", "Reviews, shops opening again"], false],
  ["money", "Money", ["จ่าย คืน ถอน", "Paid, refunded, withdrawn"], true],
  ["account", "Security", ["บัญชีและร้านของคุณ", "Your account and shop"], true],
];
const ALWAYS = ["money", "account"];

/** Which topics reach the phone and the mailbox, and in which language. */
export function NotifySettings() {
  const { m, me, act, toast } = useApp();
  const rows = useRows("prefs", [me]);
  const [on, setOn] = useState(pushOn);
  const off = { push: (rows?.[0]?.push_off ?? []) as string[], mail: (rows?.[0]?.mail_off ?? []) as string[] };
  const busy = useRef(false);
  if (!rows) return null;
  const flip = async (way: "push" | "mail", topic: string) => {
    if (busy.current) return;
    busy.current = true;
    const next = { ...off, [way]: off[way].includes(topic) ? off[way].filter((t) => t !== topic) : [...off[way], topic] };
    await act(() => m.call(me, "prefs_save", next.push, next.mail));
    busy.current = false;
  };
  const device = async () => {
    if (on) { localStorage.setItem(ON, "off"); setOn(false); return; }
    if (!canPush()) return toast(tx("เบราว์เซอร์นี้ไม่รองรับ บน iPhone ต้องเพิ่มเว็บลงหน้าจอโฮมก่อน", "This browser can't. On iPhone add the site to your home screen first"));
    if ((await Notification.requestPermission()) !== "granted") return toast(tx("เบราว์เซอร์ปิดแจ้งเตือนไว้ เปิดในการตั้งค่าเว็บไซต์", "Blocked in this browser. Allow it in the site settings"));
    localStorage.setItem(ON, "on");
    setOn(true);
    await act(async () => (await navigator.serviceWorker.ready).showNotification(tx("เปิดแจ้งเตือนแล้ว", "Notifications are on"), { body: tx("เรื่องใหม่จะขึ้นแบบนี้", "News will show like this"), icon: "/icons/icon-192.png" }));
  };
  return (
    <Card title="Notifications" info="notify" side={<div className="chips" role="group" aria-label="Language">{(["th", "en"] as const).map((l) => <button type="button" key={l} aria-pressed={(getLang() === "th") === (l === "th")} onClick={() => setLang(l)}>{l === "th" ? "ไทย" : "English"}</button>)}</div>}>
      <div className="device"><Icon name="phone" /><b>This device</b><Btn kind={on ? "line" : "main"} onClick={device}>{on ? "Turn off" : "Turn on"}</Btn></div>
      <table className="prefs">
        <thead><tr><th>Topic</th><th>Push</th><th>E-mail</th></tr></thead>
        <tbody>{TOPICS.map(([k, l, sub, mails]) => (
          <tr key={k}><td><b>{l}</b><small>{tx(sub[0], sub[1])}</small></td>
            {(["push", "mail"] as const).map((way) => <td key={way}>{way === "mail" && !mails ? <span className="th">–</span>
              : <button type="button" role="switch" className="switch" aria-label={`${l} ${way}`} aria-checked={ALWAYS.includes(k) || !off[way].includes(k)} disabled={ALWAYS.includes(k)} onClick={() => flip(way, k)}><i /></button>}</td>)}</tr>
        ))}</tbody>
      </table>
    </Card>
  );
}
