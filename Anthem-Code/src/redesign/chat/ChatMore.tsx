/**
 * More of the new chat (owner 2026-11-29): event invites and meetups (card + RSVP + calendar), sharing an event,
 * quick replies, the away auto-reply, private room labels and comments pinned on a picture.
 * Styles: styles/chat-extras.css (.cx-*), boxes through ChatSheet (chat-sheet.css).
 */
import { useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { useSignedStorageUrl } from "@/hooks/useSignedStorageUrl";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { formatEventDates } from "@/lib/exhibitionEvents";
import { ROOM_LABELS, type Annotation, type Away, type QuickReply, type RoomLabel, type UpcomingEvent } from "@/server/queries/chatExtras";
import ChatSheet from "./ChatSheet";
import { downloadIcs, eventStatus, googleCalUrl, LABEL_WORDS, useUpcomingEvents, whenWords, type CalItem, type PlanRow, type Rsvp } from "./useChatExtras";
import "../styles/chat-extras.css";

const bg = (url: string | null | undefined): CSSProperties | undefined => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/* ───────────── calendar buttons ───────────── */

export function CalendarLinks({ item }: { item: CalItem }) {
  return (
    <span className="cx-cal" lang="en">
      <a href={googleCalUrl(item)} target="_blank" rel="noopener noreferrer" className="cx-calb">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        </svg>
        Google
      </a>
      <button type="button" className="cx-calb" onClick={() => downloadIcs(item)} aria-label="ลงปฏิทิน Apple หรือ Outlook (ไฟล์ .ics)">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4v10M8 10l4 4 4-4M5 19h14" />
        </svg>
        Apple / Outlook
      </button>
    </span>
  );
}

const eventCal = (e: { title: string; startsOn?: string | null; endsOn?: string | null; place?: string | null; id: string }): CalItem | null => {
  if (!e.startsOn) return null;
  const start = new Date(`${e.startsOn}T00:00:00`);
  const end = new Date(`${e.endsOn || e.startsOn}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return { title: e.title, start, end, allDay: true, place: e.place, url: `https://samecor.com/exhibition/${e.id}` };
};

/** Under an event card: "อีก 3 วัน" and Add to calendar. */
export function EventExtras({ event }: { event: { id: string; title: string; startsOn?: string | null; endsOn?: string | null; place?: string | null } }) {
  const status = eventStatus(event.startsOn, event.endsOn);
  const cal = status && status !== "จบแล้ว" ? eventCal(event) : null;
  if (!status) return null;
  return (
    <span className="cx-evx">
      <span className="cx-st" data-past={status === "จบแล้ว" || undefined}>
        {status}
      </span>
      {cal ? <CalendarLinks item={cal} /> : null}
    </span>
  );
}

/* ───────────── event invite / meetup card ───────────── */

const RSVP: ReadonlyArray<readonly [Rsvp, string]> = [
  ["going", "ไป"],
  ["maybe", "ไม่แน่ใจ"],
  ["no", "ไม่ไป"],
];

export function MeetCard({
  plan,
  fallbackTitle,
  kind,
  uid,
  otherName,
  people,
  canAnswer,
  onRsvp,
  onCancel,
}: {
  plan: PlanRow | undefined;
  fallbackTitle: string;
  kind: "event" | "meetup";
  uid: string | undefined;
  otherName: string;
  /** Group room: the other members (the card then counts answers and shows who is going). */
  people?: ReadonlyArray<{ id: string; name: string; avatar: string }>;
  canAnswer: boolean;
  onRsvp: (s: Rsvp) => void;
  onCancel: () => void;
}) {
  const mine = plan?.rsvps.find((r) => r.user_id === uid)?.status ?? null;
  const theirs = plan?.rsvps.find((r) => r.user_id !== uid)?.status ?? null;
  const past = !!plan?.starts_at && new Date(plan.starts_at).getTime() < Date.now() - 3 * 3_600_000;
  const cancelled = !!plan?.cancelled_at;
  const cal: CalItem | null =
    plan?.starts_at && !cancelled && !past
      ? plan.kind === "event"
        ? { title: plan.title, start: new Date(plan.starts_at), allDay: true, end: new Date(new Date(plan.starts_at).getTime() + 86_400_000), place: plan.place, note: plan.note, url: plan.event_id ? `https://samecor.com/exhibition/${plan.event_id}` : undefined }
        : { title: plan.title, start: new Date(plan.starts_at), place: plan.place, note: plan.note }
      : null;
  const word = (s: Rsvp | null) => (s === "going" ? "ไป" : s === "maybe" ? "ยังไม่แน่ใจ" : s === "no" ? "ไปไม่ได้" : "ยังไม่ตอบ");

  return (
    <span className="cx-meet" data-off={cancelled || past || undefined}>
      {plan?.kind === "event" && plan.cover_url ? <span aria-hidden="true" className="cx-meet-cov" style={bg(proxiedImageUrl(plan.cover_url, 560))} /> : null}
      <span className="cx-meet-k" lang="en">
        {kind === "meetup" ? "Meetup" : "Event invite"}
      </span>
      <span className="cx-meet-t">{plan?.title ?? fallbackTitle}</span>
      {plan?.starts_at ? <span className="cx-meet-s">{whenWords(plan.starts_at, plan.kind === "meetup")}</span> : null}
      {plan?.place ? <span className="cx-meet-s">{plan.place}</span> : null}
      {plan?.note ? <span className="cx-meet-n">{plan.note}</span> : null}
      {cancelled ? (
        <span className="cx-meet-s">ยกเลิกนัดแล้ว</span>
      ) : plan ? (
        <>
          {people ? (
            <GroupTally plan={plan} people={people} uid={uid} />
          ) : (
            <span className="cx-meet-who">
              คุณ: <b>{word(mine)}</b> · {otherName}: <b>{word(theirs)}</b>
            </span>
          )}
          {canAnswer && !past ? (
            <span role="group" aria-label="ตอบนัด" className="cx-rsvp">
              {RSVP.map(([k, label]) => (
                <button key={k} type="button" aria-pressed={mine === k} onClick={() => onRsvp(k)}>
                  {label}
                </button>
              ))}
            </span>
          ) : null}
          {cal ? <CalendarLinks item={cal} /> : null}
          {plan.event_id ? (
            <a className="cx-meet-l" href={`/exhibition/${plan.event_id}`}>
              ดูรายละเอียดอีเวนต์
            </a>
          ) : null}
          {plan.created_by === uid && !past ? (
            <button type="button" className="cx-meet-x" onClick={onCancel}>
              ยกเลิกนัด
            </button>
          ) : null}
        </>
      ) : (
        <span className="cx-meet-s">กำลังโหลด…</span>
      )}
    </span>
  );
}

/** Group invite: "ไป 3 · ไม่แน่ใจ 1" and the faces of who is going (owner 2026-12-06). */
function GroupTally({ plan, people, uid }: { plan: PlanRow; people: ReadonlyArray<{ id: string; name: string; avatar: string }>; uid: string | undefined }) {
  const count = (s: Rsvp) => plan.rsvps.filter((r) => r.status === s).length;
  const byId = new Map(people.map((p) => [p.id, p]));
  const going = plan.rsvps.filter((r) => r.status === "going");
  const faces = going.slice(0, 5);
  const names = going.map((r) => (r.user_id === uid ? "คุณ" : byId.get(r.user_id)?.name ?? "สมาชิก"));
  return (
    <span className="cx-tally">
      {faces.length ? (
        <span className="cx-faces" aria-label={`คนที่ไป: ${names.join(", ")}`} title={names.join(", ")}>
          {faces.map((r) => {
            const p = byId.get(r.user_id);
            return (
              <span key={r.user_id} aria-hidden="true" className="cx-face1" style={bg(p?.avatar)}>
                {p?.avatar ? null : (r.user_id === uid ? "คุณ" : p?.name ?? "?").slice(0, 1).toUpperCase()}
              </span>
            );
          })}
          {going.length > faces.length ? <span className="cx-face1 cx-more">+{going.length - faces.length}</span> : null}
        </span>
      ) : null}
      <span className="cx-meet-who">
        ไป <b>{count("going")}</b> · ไม่แน่ใจ <b>{count("maybe")}</b> · ไม่ไป <b>{count("no")}</b>
      </span>
    </span>
  );
}

/* ───────────── pick an event to invite the other person to ───────────── */

export function EventPickSheet({
  onInvite,
  onClose,
}: {
  onInvite: (e: UpcomingEvent) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const list = useUpcomingEvents(q, true);
  return (
    <ChatSheet label={{ id: "cx-ev-h" }} onClose={onClose}>
      <div className="cs-doc-hd">
        <div>
          <p id="cx-ev-h" className="cs-h" lang="en">
            Events
          </p>
        </div>
        <button type="button" className="cs-x" aria-label="ปิด" title="ปิด" onClick={onClose}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <label htmlFor="cx-ev-q" className="sc-sr">
        ค้นหาอีเวนต์
      </label>
      <input id="cx-ev-q" type="search" className="cx-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาอีเวนต์" />
      <div className="cx-rooms">
        {(list.data ?? []).map((e) => (
          <div key={e.id} className="cx-evrow">
            <span aria-hidden="true" className="cx-evth" style={bg(proxiedImageUrl(e.cover_url, 120))} />
            <span className="cx-evt">
              <span>{e.title}</span>
              <span>
                {[eventStatus(e.starts_on, e.ends_on), e.starts_on ? formatEventDates(e.starts_on, e.ends_on) : "", e.location_name].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="cx-evb" lang="en">
              <button type="button" data-main="" onClick={() => onInvite(e)} aria-label={`ชวนไป ${e.title} ด้วยกัน`}>
                Invite
              </button>
            </span>
          </div>
        ))}
        {list.isLoading ? <p className="cs-state">กำลังโหลด…</p> : null}
        {!list.isLoading && !(list.data ?? []).length ? <p className="cs-state">{q.trim() ? "ไม่เจออีเวนต์ที่ตรงกัน" : "ยังไม่มีอีเวนต์ที่กำลังจะมาถึง"}</p> : null}
      </div>
    </ChatSheet>
  );
}

/* ───────────── meetup form ───────────── */

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function MeetupSheet({ busy, onSend, onClose }: { busy: boolean; onSend: (m: { title: string; startsAt: string; place: string; note: string }) => void; onClose: () => void }) {
  const tomorrow = new Date(Date.now() + 86_400_000);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(localDate(tomorrow));
  const [time, setTime] = useState("14:00");
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const at = date && time ? new Date(`${date}T${time}:00`) : null;
  const ok = !!title.trim() && !!at && !Number.isNaN(at.getTime()) && at.getTime() > Date.now();
  return (
    <ChatSheet label={{ id: "cx-mt-h" }} onClose={onClose}>
      <p id="cx-mt-h" className="cs-h" lang="en">
        Meetup
      </p>
      <p className="cs-sub">ชวนนัดเจอ อีกฝ่ายกดยืนยันได้ และทั้งคู่จะได้รับการแจ้งเตือนก่อน 1 วัน และก่อน 1 ชั่วโมง</p>
      <div className="cx-form">
        <label>
          <span>เรื่อง</span>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น คุยงานโปสเตอร์ / ไปดูนิทรรศการ" />
        </label>
        <div className="cx-form-2">
          <label>
            <span>วันที่</span>
            <input type="date" value={date} min={localDate(new Date())} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            <span>เวลา</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <label>
          <span>สถานที่</span>
          <input value={place} maxLength={200} onChange={(e) => setPlace(e.target.value)} placeholder="ร้าน / แกลเลอรี / ลิงก์ Meet" />
        </label>
        <label>
          <span>หมายเหตุ (ไม่ใส่ก็ได้)</span>
          <textarea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          ยกเลิก
        </button>
        <button
          type="button"
          className="cx-ok"
          disabled={!ok || busy}
          onClick={() => at && onSend({ title: title.trim(), startsAt: at.toISOString(), place: place.trim(), note: note.trim() })}
        >
          ส่งคำชวน
        </button>
      </div>
    </ChatSheet>
  );
}

/* ───────────── composer "+" menu ───────────── */

export type MoreTool = "event" | "meetup" | "poll" | "quick";

/** [tool, English name, Thai line, icon path]. 1:1 rooms show these in the header's handshake menu (owner 2026-12-11). */
export const MORE_ITEMS: ReadonlyArray<readonly [MoreTool, string, string, string]> = [
  ["event", "Event", "ชวนไปอีเวนต์ด้วยกัน", "M4 5.5h16v14H4zM4 10h16M8.5 3.5v4M15.5 3.5v4"],
  ["meetup", "Meetup", "ชวนนัดเจอ วัน เวลา สถานที่", "M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  ["poll", "Poll", "ถามความเห็น ให้ทุกคนโหวต", "M5 20V11M12 20V4M19 20v-6"],
  ["quick", "Quick replies", "ข้อความสำเร็จรูป (พิมพ์ / ก็ได้)", "M13 3L5 13.5h6L10 21l8-10.5h-6z"],
];

export function ComposerMoreMenu({ onPick, poll = false }: { onPick: (t: MoreTool) => void; poll?: boolean }) {
  const items = MORE_ITEMS.filter(([k]) => poll || k !== "poll");
  return (
    <div role="menu" className="ch-shm cx-more" aria-label="เพิ่มเติม">
      {items.map(([k, en, th, d]) => (
        <button key={k} type="button" role="menuitem" className="ch-row" onClick={() => onPick(k)}>
          <span aria-hidden="true" className="cx-more-ic">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d={d} />
            </svg>
          </span>
          <span className="cx-more-t">
            <span lang="en">{en}</span>
            <span>{th}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Quick replies over the composer: tap one to put it in the text box. */
export function QuickMenu({ list, filter, onPick, onManage }: { list: QuickReply[]; filter: string; onPick: (r: QuickReply) => void; onManage: () => void }) {
  const f = filter.trim().toLowerCase();
  const shown = f ? list.filter((r) => r.title.toLowerCase().includes(f) || r.body.toLowerCase().includes(f)) : list;
  return (
    <div role="menu" className="ch-shm cx-more" aria-label="ข้อความสำเร็จรูป">
      <p lang="en">Quick replies</p>
      {shown.map((r) => (
        <button key={r.id} type="button" role="menuitem" className="ch-row cx-qr" onClick={() => onPick(r)}>
          <span className="cx-more-t">
            <span>{r.title}</span>
            <span>{r.body}</span>
          </span>
        </button>
      ))}
      {!list.length ? <p className="ch-none">ยังไม่มีข้อความสำเร็จรูป บันทึกคำตอบที่ใช้บ่อยไว้ได้เลย</p> : !shown.length ? <p className="ch-none">ไม่มีที่ตรงกัน</p> : null}
      <button type="button" role="menuitem" className="ch-row cx-manage" onClick={onManage}>
        <span lang="en">Manage</span>
        <span>จัดการข้อความสำเร็จรูป และตอบอัตโนมัติ</span>
      </button>
    </div>
  );
}

/* ───────────── my chat settings: quick replies + away ───────────── */

const UNTIL: ReadonlyArray<readonly [string, number]> = [
  ["ไม่กำหนด", 0],
  ["1 วัน", 1],
  ["3 วัน", 3],
  ["7 วัน", 7],
];

export function ChatSettingsSheet({
  away,
  quick,
  onSaveAway,
  onAddQuick,
  onDeleteQuick,
  onClose,
}: {
  away: Away | null;
  quick: QuickReply[];
  onSaveAway: (a: Away) => Promise<void>;
  onAddQuick: (title: string, body: string) => Promise<void>;
  onDeleteQuick: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"quick" | "away">("quick");
  const [on, setOn] = useState(!!away?.enabled);
  const [msg, setMsg] = useState(away?.message || "ขอบคุณที่ทักมานะ ตอนนี้ยังไม่สะดวกตอบ จะรีบกลับมาตอบเร็วที่สุด");
  const [days, setDays] = useState(0);
  const [t, setT] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    setNote("");
    try {
      await fn();
      setNote(done);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "ทำไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChatSheet label={{ id: "cx-set-h" }} onClose={onClose}>
      <p id="cx-set-h" className="cs-h" lang="en">
        Chat settings
      </p>
      <div role="tablist" aria-label="การตั้งค่าแชท" className="ch-filters cx-tabs" lang="en">
        <button type="button" role="tab" className="ch-chip" aria-selected={tab === "quick"} aria-pressed={tab === "quick"} onClick={() => setTab("quick")}>
          Quick replies
        </button>
        <button type="button" role="tab" className="ch-chip" aria-selected={tab === "away"} aria-pressed={tab === "away"} onClick={() => setTab("away")}>
          Away
        </button>
      </div>
      {tab === "quick" ? (
        <>
          <p className="cs-sub">คำตอบที่ใช้บ่อย เช่น ราคาเริ่มต้น ขั้นตอนการทำงาน กดใช้จากปุ่ม + หรือพิมพ์ / ในช่องข้อความ</p>
          <div className="cx-qlist">
            {quick.map((r) => (
              <div key={r.id} className="cx-qitem">
                <span className="cx-more-t">
                  <span>{r.title}</span>
                  <span>{r.body}</span>
                </span>
                <button type="button" className="cx-pin-x" aria-label={`ลบ ${r.title}`} disabled={busy} onClick={() => void run(() => onDeleteQuick(r.id), "ลบแล้ว")}>
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          <div className="cx-form">
            <label>
              <span>ชื่อสั้นๆ</span>
              <input value={t} maxLength={40} onChange={(e) => setT(e.target.value)} placeholder="เช่น ราคา" />
            </label>
            <label>
              <span>ข้อความ</span>
              <textarea rows={3} value={b} maxLength={1000} onChange={(e) => setB(e.target.value)} placeholder="เช่น ราคาเริ่มต้น 3,000 บาท แก้ได้ 2 ครั้ง ส่งงานภายใน 7 วัน" />
            </label>
          </div>
          <div className="cs-acts">
            <button
              type="button"
              className="cx-ok"
              disabled={busy || !t.trim() || !b.trim()}
              onClick={() =>
                void run(async () => {
                  await onAddQuick(t, b);
                  setT("");
                  setB("");
                }, "บันทึกแล้ว")
              }
            >
              เพิ่มข้อความ
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="cs-sub">เมื่อเปิดไว้ คนที่ทักมาจะได้รับข้อความนี้อัตโนมัติ 1 ครั้งต่อแชท ทุก 12 ชั่วโมง (เฉพาะแชทตัวต่อตัว)</p>
          <label className="cr-opt cx-switch">
            <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
            <span>เปิดตอบกลับอัตโนมัติ</span>
          </label>
          <div className="cx-form">
            <label>
              <span>ข้อความ</span>
              <textarea rows={3} value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} />
            </label>
            <div>
              <span className="cx-lbl">ปิดเองเมื่อครบ</span>
              <div role="radiogroup" aria-label="ปิดเองเมื่อครบ" className="ch-filters cx-days">
                {UNTIL.map(([label, n]) => (
                  <button key={n} type="button" role="radio" className="ch-chip" aria-checked={days === n} aria-pressed={days === n} onClick={() => setDays(n)}>
                    {label}
                  </button>
                ))}
              </div>
              {away?.until && days === 0 && away.enabled ? <p className="cx-hint">ตอนนี้ตั้งไว้ถึง {whenWords(away.until)}</p> : null}
            </div>
          </div>
          <div className="cs-acts">
            <button
              type="button"
              className="cx-ok"
              disabled={busy || (on && !msg.trim())}
              onClick={() =>
                void run(
                  () =>
                    onSaveAway({
                      enabled: on,
                      message: msg,
                      until: days ? new Date(Date.now() + days * 86_400_000).toISOString() : days === 0 && away?.until && on ? away.until : null,
                    }),
                  on ? "เปิดตอบกลับอัตโนมัติแล้ว" : "ปิดตอบกลับอัตโนมัติแล้ว",
                )
              }
            >
              บันทึก
            </button>
          </div>
        </>
      )}
      {note ? (
        <p role="status" className="cx-hint">
          {note}
        </p>
      ) : null}
    </ChatSheet>
  );
}

/* ───────────── private room label ───────────── */

export function LabelChips({ value, onChange }: { value: RoomLabel | null; onChange: (l: RoomLabel | null) => void }) {
  return (
    <div className="cx-labels">
      <p className="cx-lbl">
        <span lang="en">Label</span> · เห็นแค่คุณคนเดียว
      </p>
      <div role="radiogroup" aria-label="ป้ายของแชทนี้" className="ch-filters cx-days">
        {ROOM_LABELS.map((k) => (
          <button key={k} type="button" role="radio" className="ch-chip" data-label={k} aria-checked={value === k} aria-pressed={value === k} onClick={() => onChange(value === k ? null : k)}>
            {LABEL_WORDS[k].th}
          </button>
        ))}
      </div>
    </div>
  );
}

export const LabelTag = ({ label }: { label: RoomLabel }) => (
  <span className="cx-ltag" data-label={label}>
    {LABEL_WORDS[label].th}
  </span>
);

/* ───────────── comments pinned on a picture ───────────── */

export function AnnotateSheet({
  path,
  notes,
  uid,
  nameOf,
  canWrite,
  onAdd,
  onResolve,
  onDelete,
  onClose,
}: {
  path: string;
  notes: Annotation[];
  uid: string | undefined;
  nameOf: (userId: string) => string;
  canWrite: boolean;
  onAdd: (x: number, y: number, body: string) => Promise<void>;
  onResolve: (id: string, done: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const url = useSignedStorageUrl(path);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lit, setLit] = useState<string | null>(null);
  const inRef = useRef<HTMLInputElement>(null);
  const ordered = useMemo(() => [...notes].sort((a, b) => a.created_at.localeCompare(b.created_at)), [notes]);

  const place = (e: MouseEvent<HTMLDivElement>) => {
    if (!canWrite || (e.target as HTMLElement).closest("button")) return;
    const r = e.currentTarget.getBoundingClientRect();
    setSpot({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
    window.setTimeout(() => inRef.current?.focus(), 20);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ทำไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChatSheet label={{ id: "cx-an-h" }} onClose={onClose} wide>
      <div className="cs-doc-hd">
        <div>
          <p id="cx-an-h" className="cs-h" lang="en">
            Comments
          </p>
          <p className="cs-sub">{canWrite ? "แตะตรงจุดบนรูปเพื่อคอมเมนต์ อีกฝ่ายจะเห็นหมุดตรงตำแหน่งนั้น" : "คอมเมนต์บนรูปนี้"}</p>
        </div>
        <button type="button" className="cs-x" aria-label="ปิด" onClick={onClose}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="cx-an">
        <div className="cx-an-pic" onClick={place} data-can={canWrite || undefined}>
          {url ? <img src={url} alt="รูปที่คอมเมนต์" draggable={false} /> : <span className="cx-an-wait" />}
          {ordered.map((a, i) => (
            <button
              key={a.id}
              type="button"
              className="cx-dot"
              data-done={a.resolved_at ? "" : undefined}
              data-lit={lit === a.id || undefined}
              style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}
              aria-label={`คอมเมนต์ ${i + 1}: ${a.body}`}
              onClick={() => setLit(a.id)}
            >
              {i + 1}
            </button>
          ))}
          {spot ? <span className="cx-dot" data-new="" style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }} aria-hidden="true" /> : null}
        </div>
        <div className="cx-an-list">
          {ordered.map((a, i) => (
            <div key={a.id} className="cx-an-item" data-done={a.resolved_at ? "" : undefined} data-lit={lit === a.id || undefined} onMouseEnter={() => setLit(a.id)}>
              <span className="cx-an-n">{i + 1}</span>
              <span className="cx-an-t">
                <span>{a.user_id === uid ? "คุณ" : nameOf(a.user_id)}</span>
                <span>{a.body}</span>
              </span>
              {canWrite ? (
                <button type="button" className="cx-an-b" disabled={busy} onClick={() => void run(() => onResolve(a.id, !a.resolved_at))}>
                  {a.resolved_at ? "เปิดอีกครั้ง" : "แก้แล้ว"}
                </button>
              ) : null}
              {a.user_id === uid ? (
                <button type="button" className="cx-pin-x" aria-label="ลบคอมเมนต์" disabled={busy} onClick={() => void run(() => onDelete(a.id))}>
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              ) : null}
            </div>
          ))}
          {!ordered.length ? <p className="cs-state">ยังไม่มีคอมเมนต์</p> : null}
          {spot && canWrite ? (
            <form
              className="cx-an-new"
              onSubmit={(e) => {
                e.preventDefault();
                if (!text.trim()) return;
                void run(async () => {
                  await onAdd(spot.x, spot.y, text);
                  setText("");
                  setSpot(null);
                });
              }}
            >
              <label htmlFor="cx-an-in" className="sc-sr">
                คอมเมนต์ตรงจุดนี้
              </label>
              <input id="cx-an-in" ref={inRef} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="คอมเมนต์ตรงจุดนี้ เช่น ขยับโลโก้ขึ้นนิดนึง" />
              <button type="submit" className="cx-ok" disabled={busy || !text.trim()}>
                ส่ง
              </button>
            </form>
          ) : null}
          {err ? (
            <p role="status" className="cx-hint">
              {err}
            </p>
          ) : null}
        </div>
      </div>
    </ChatSheet>
  );
}
