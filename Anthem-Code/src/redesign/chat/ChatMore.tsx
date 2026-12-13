/**
 * More of the new chat (owner 2026-11-29): event invites and meetups (card + RSVP + calendar), sharing an event,
 * quick replies, the away auto-reply, private room labels and comments pinned on a picture.
 * Styles: styles/chat-extras.css (.cx-*), boxes through ChatSheet (chat-sheet.css).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { useSignedStorageUrl } from "@/hooks/useSignedStorageUrl";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { formatEventDates } from "@/lib/exhibitionEvents";
import { CUSTOM_LABEL_MAX, NOTE_MAX, ROOM_LABELS, customLabel, isCustomLabel, type Annotation, type Away, type QuickReply, type RoomLabel, type UpcomingEvent } from "@/server/queries/chatExtras";
import { useT } from "@/lib/i18n";
import { CHM, labelWord, type ChatMoreKey } from "../text/chatMore";
import ChatSheet from "./ChatSheet";
import { downloadIcs, eventStatus, googleCalUrl, useUpcomingEvents, whenWords, type CalItem, type PlanRow, type Rsvp } from "./useChatExtras";
import "../styles/chat-extras.css";

const bg = (url: string | null | undefined): CSSProperties | undefined => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/* ───────────── calendar buttons ───────────── */

export function CalendarLinks({ item }: { item: CalItem }) {
  const t = useT(CHM);
  return (
    <span className="cx-cal">
      <a href={googleCalUrl(item)} target="_blank" rel="noopener noreferrer" className="cx-calb">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        </svg>
        Google
      </a>
      <button type="button" className="cx-calb" onClick={() => downloadIcs(item)} aria-label={t("calIcs")}>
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
  // The "ended" word in the current language: any long-past day gives it.
  const ended = eventStatus("2000-01-01", "2000-01-01");
  const cal = status && status !== ended ? eventCal(event) : null;
  if (!status) return null;
  return (
    <span className="cx-evx">
      <span className="cx-st" data-past={status === ended || undefined}>
        {status}
      </span>
      {cal ? <CalendarLinks item={cal} /> : null}
    </span>
  );
}

/* ───────────── event invite / meetup card ───────────── */

const RSVP: ReadonlyArray<readonly [Rsvp, ChatMoreKey]> = [
  ["going", "rsvpGoing"],
  ["maybe", "rsvpMaybe"],
  ["no", "rsvpNo"],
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
  const t = useT(CHM);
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
  const word = (s: Rsvp | null) => t(s === "going" ? "wordGoing" : s === "maybe" ? "wordMaybe" : s === "no" ? "wordNo" : "wordNone");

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
        <span className="cx-meet-s">{t("meetCancelled")}</span>
      ) : plan ? (
        <>
          {people ? (
            <GroupTally plan={plan} people={people} uid={uid} />
          ) : (
            <span className="cx-meet-who">
              {t("you")}: <b>{word(mine)}</b> · {otherName}: <b>{word(theirs)}</b>
            </span>
          )}
          {canAnswer && !past ? (
            <span role="group" aria-label={t("meetAnswer")} className="cx-rsvp">
              {RSVP.map(([k, label]) => (
                <button key={k} type="button" aria-pressed={mine === k} onClick={() => onRsvp(k)}>
                  {t(label)}
                </button>
              ))}
            </span>
          ) : null}
          {cal ? <CalendarLinks item={cal} /> : null}
          {plan.event_id ? (
            <a className="cx-meet-l" href={`/exhibition/${plan.event_id}`}>
              {t("eventDetails")}
            </a>
          ) : null}
          {plan.created_by === uid && !past ? (
            <button type="button" className="cx-meet-x" onClick={onCancel}>
              {t("meetCancel")}
            </button>
          ) : null}
        </>
      ) : (
        <span className="cx-meet-s">{t("loading")}</span>
      )}
    </span>
  );
}

/** Group invite: "ไป 3 · ไม่แน่ใจ 1" and the faces of who is going (owner 2026-12-06). */
function GroupTally({ plan, people, uid }: { plan: PlanRow; people: ReadonlyArray<{ id: string; name: string; avatar: string }>; uid: string | undefined }) {
  const t = useT(CHM);
  const count = (s: Rsvp) => plan.rsvps.filter((r) => r.status === s).length;
  const byId = new Map(people.map((p) => [p.id, p]));
  const going = plan.rsvps.filter((r) => r.status === "going");
  const faces = going.slice(0, 5);
  const names = going.map((r) => (r.user_id === uid ? t("you") : byId.get(r.user_id)?.name ?? t("member")));
  return (
    <span className="cx-tally">
      {faces.length ? (
        <span className="cx-faces" aria-label={t("goingList", { names: names.join(", ") })} title={names.join(", ")}>
          {faces.map((r) => {
            const p = byId.get(r.user_id);
            return (
              <span key={r.user_id} aria-hidden="true" className="cx-face1" style={bg(p?.avatar)}>
                {p?.avatar ? null : (r.user_id === uid ? t("you") : p?.name ?? "?").slice(0, 1).toUpperCase()}
              </span>
            );
          })}
          {going.length > faces.length ? <span className="cx-face1 cx-more">+{going.length - faces.length}</span> : null}
        </span>
      ) : null}
      <span className="cx-meet-who">
        {t("tallyGoing")} <b>{count("going")}</b> · {t("tallyMaybe")} <b>{count("maybe")}</b> · {t("tallyNo")} <b>{count("no")}</b>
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
  const t = useT(CHM);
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
        <button type="button" className="cs-x" aria-label={t("close")} title={t("close")} onClick={onClose}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <label htmlFor="cx-ev-q" className="sc-sr">
        {t("searchEvents")}
      </label>
      <input id="cx-ev-q" type="search" className="cx-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchEvents")} />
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
              <button type="button" data-main="" onClick={() => onInvite(e)} aria-label={t("inviteToEvent", { title: e.title })}>
                Invite
              </button>
            </span>
          </div>
        ))}
        {list.isLoading ? <p className="cs-state">{t("loading")}</p> : null}
        {!list.isLoading && !(list.data ?? []).length ? <p className="cs-state">{q.trim() ? t("noEventMatch") : t("noUpcoming")}</p> : null}
      </div>
    </ChatSheet>
  );
}

/* ───────────── meetup form ───────────── */

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function MeetupSheet({ busy, onSend, onClose }: { busy: boolean; onSend: (m: { title: string; startsAt: string; place: string; note: string }) => void; onClose: () => void }) {
  const t = useT(CHM);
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
      <p className="cs-sub">{t("meetupSub")}</p>
      <div className="cx-form">
        <label>
          <span>{t("meetTopic")}</span>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t("meetTopicPh")} />
        </label>
        <div className="cx-form-2">
          <label>
            <span>{t("meetDate")}</span>
            <input type="date" value={date} min={localDate(new Date())} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            <span>{t("meetTime")}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <label>
          <span>{t("meetPlace")}</span>
          <input value={place} maxLength={200} onChange={(e) => setPlace(e.target.value)} placeholder={t("meetPlacePh")} />
        </label>
        <label>
          <span>{t("meetNote")}</span>
          <textarea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="button"
          className="cx-ok"
          disabled={!ok || busy}
          onClick={() => at && onSend({ title: title.trim(), startsAt: at.toISOString(), place: place.trim(), note: note.trim() })}
        >
          {t("sendInvite")}
        </button>
      </div>
    </ChatSheet>
  );
}

/* ───────────── composer "+" menu ───────────── */

export type MoreTool = "event" | "meetup" | "poll" | "quick";

/** [tool, English name, Thai line, icon path]. 1:1 rooms show these in the header's handshake menu (owner 2026-12-11). */
/** [tool, English title, CHM key of the sub-line, icon path] */
export const MORE_ITEMS: ReadonlyArray<readonly [MoreTool, string, ChatMoreKey, string]> = [
  ["event", "Event", "moreEvent", "M4 5.5h16v14H4zM4 10h16M8.5 3.5v4M15.5 3.5v4"],
  ["meetup", "Meetup", "moreMeetup", "M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  ["poll", "Poll", "morePoll", "M5 20V11M12 20V4M19 20v-6"],
  ["quick", "Quick replies", "moreQuick", "M13 3L5 13.5h6L10 21l8-10.5h-6z"],
];

export function ComposerMoreMenu({ onPick, poll = false }: { onPick: (t: MoreTool) => void; poll?: boolean }) {
  const tx = useT(CHM);
  const items = MORE_ITEMS.filter(([k]) => poll || k !== "poll");
  return (
    <div role="menu" className="ch-shm cx-more" aria-label={tx("more")}>
      {items.map(([k, en, th, d]) => (
        <button key={k} type="button" role="menuitem" className="ch-row" onClick={() => onPick(k)}>
          <span aria-hidden="true" className="cx-more-ic">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d={d} />
            </svg>
          </span>
          <span className="cx-more-t">
            <span lang="en">{en}</span>
            <span>{tx(th)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Quick replies over the composer: tap one to put it in the text box. */
export function QuickMenu({ list, filter, onPick, onManage }: { list: QuickReply[]; filter: string; onPick: (r: QuickReply) => void; onManage: () => void }) {
  const t = useT(CHM);
  const f = filter.trim().toLowerCase();
  const shown = f ? list.filter((r) => r.title.toLowerCase().includes(f) || r.body.toLowerCase().includes(f)) : list;
  return (
    <div role="menu" className="ch-shm cx-more" aria-label={t("quickReplies")}>
      <p lang="en">Quick replies</p>
      {shown.map((r) => (
        <button key={r.id} type="button" role="menuitem" className="ch-row cx-qr" onClick={() => onPick(r)}>
          <span className="cx-more-t">
            <span>{r.title}</span>
            <span>{r.body}</span>
          </span>
        </button>
      ))}
      {!list.length ? <p className="ch-none">{t("quickEmpty")}</p> : !shown.length ? <p className="ch-none">{t("noMatch")}</p> : null}
      <button type="button" role="menuitem" className="ch-row cx-manage" onClick={onManage}>
        <span lang="en">Manage</span>
        <span>{t("quickManage")}</span>
      </button>
    </div>
  );
}

/* ───────────── my chat settings: quick replies + away ───────────── */

const UNTIL: readonly number[] = [0, 1, 3, 7];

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
  const tx = useT(CHM);
  const [tab, setTab] = useState<"quick" | "away">("quick");
  const [on, setOn] = useState(!!away?.enabled);
  const [msg, setMsg] = useState(away?.message || tx("awayDefault"));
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
      setNote(e instanceof Error ? e.message : tx("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChatSheet label={{ id: "cx-set-h" }} onClose={onClose}>
      <p id="cx-set-h" className="cs-h" lang="en">
        Chat settings
      </p>
      <div role="tablist" aria-label={tx("chatSettings")} className="ch-filters cx-tabs" lang="en">
        <button type="button" role="tab" className="ch-chip" aria-selected={tab === "quick"} aria-pressed={tab === "quick"} onClick={() => setTab("quick")}>
          Quick replies
        </button>
        <button type="button" role="tab" className="ch-chip" aria-selected={tab === "away"} aria-pressed={tab === "away"} onClick={() => setTab("away")}>
          Away
        </button>
      </div>
      {tab === "quick" ? (
        <>
          <p className="cs-sub">{tx("quickSub")}</p>
          <div className="cx-qlist">
            {quick.map((r) => (
              <div key={r.id} className="cx-qitem">
                <span className="cx-more-t">
                  <span>{r.title}</span>
                  <span>{r.body}</span>
                </span>
                <button type="button" className="cx-pin-x" aria-label={tx("deleteItem", { title: r.title })} disabled={busy} onClick={() => void run(() => onDeleteQuick(r.id), tx("deleted"))}>
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          <div className="cx-form">
            <label>
              <span>{tx("quickTitle")}</span>
              <input value={t} maxLength={40} onChange={(e) => setT(e.target.value)} placeholder={tx("quickTitlePh")} />
            </label>
            <label>
              <span>{tx("message")}</span>
              <textarea rows={3} value={b} maxLength={1000} onChange={(e) => setB(e.target.value)} placeholder={tx("quickBodyPh")} />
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
                }, tx("saved"))
              }
            >
              {tx("addQuick")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="cs-sub">{tx("awaySub")}</p>
          <label className="cr-opt cx-switch">
            <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
            <span>{tx("awayOn")}</span>
          </label>
          <div className="cx-form">
            <label>
              <span>{tx("message")}</span>
              <textarea rows={3} value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} />
            </label>
            <div>
              <span className="cx-lbl">{tx("awayUntil")}</span>
              <div role="radiogroup" aria-label={tx("awayUntil")} className="ch-filters cx-days">
                {UNTIL.map((n) => (
                  <button key={n} type="button" role="radio" className="ch-chip" aria-checked={days === n} aria-pressed={days === n} onClick={() => setDays(n)}>
                    {n ? tx("untilDays", { n }) : tx("untilNone")}
                  </button>
                ))}
              </div>
              {away?.until && days === 0 && away.enabled ? <p className="cx-hint">{tx("awaySetUntil", { when: whenWords(away.until) })}</p> : null}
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
                  on ? tx("awayTurnedOn") : tx("awayTurnedOff"),
                )
              }
            >
              {tx("save")}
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

/**
 * Three preset labels, the owner's own labels already in use (`custom`), and "+" to type a new one (owner
 * 2026-12-13: at most 10 characters). Tapping the chosen chip again clears it.
 */
export function LabelChips({ value, custom = [], onChange }: { value: RoomLabel | null; custom?: RoomLabel[]; onChange: (l: RoomLabel | null) => void }) {
  const t = useT(CHM);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const own = [...new Set([...custom, ...(value && isCustomLabel(value) ? [value] : [])])].filter(isCustomLabel);
  const chips: RoomLabel[] = [...ROOM_LABELS, ...own];
  const next = customLabel(text);
  const save = () => {
    if (!next) return;
    onChange(next);
    setAdding(false);
    setText("");
  };
  return (
    <div className="cx-labels">
      <p className="cx-lbl">
        <span lang="en">Label</span> · {t("labelPrivate")}
      </p>
      <div role="radiogroup" aria-label={t("labelGroup")} className="ch-filters cx-days">
        {chips.map((k) => (
          <button key={k} type="button" role="radio" className="ch-chip" data-label={isCustomLabel(k) ? "custom" : k} aria-checked={value === k} aria-pressed={value === k} onClick={() => onChange(value === k ? null : k)}>
            {labelWord(k)}
          </button>
        ))}
        {adding ? (
          <form
            className="cx-ladd"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input
              autoFocus
              type="text"
              className="cx-ladd-in"
              value={text}
              maxLength={CUSTOM_LABEL_MAX * 2}
              aria-label={t("labelAdd")}
              placeholder={t("labelCustomPh")}
              onChange={(e) => setText([...e.target.value].slice(0, CUSTOM_LABEL_MAX).join(""))}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setAdding(false);
                  setText("");
                }
              }}
            />
            <button type="submit" className="cx-ladd-ok" disabled={!next} aria-label={t("labelSave")}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </button>
            <button
              type="button"
              className="cx-ladd-x"
              aria-label={t("labelCancel")}
              onClick={() => {
                setAdding(false);
                setText("");
              }}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </form>
        ) : (
          <button type="button" className="ch-chip cx-ladd-plus" aria-label={t("labelAdd")} title={t("labelAdd")} onClick={() => setAdding(true)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Private note about the chat partner (owner 2026-12-12), under the label: only I see it. Saves a moment after
 * typing stops and when the box loses focus (also when the room changes: the parent keys this by room id).
 */
export function NoteBox({ value, onSave }: { value: string; onSave: (note: string) => Promise<void> }) {
  const t = useT(CHM);
  const [text, setText] = useState(value);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const saved = useRef(value);
  const latest = useRef(value);
  const timer = useRef<number | undefined>(undefined);
  const live = useRef(true);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  const flush = () => {
    window.clearTimeout(timer.current);
    const v = latest.current;
    const before = saved.current;
    if (v === before) return;
    saved.current = v;
    if (live.current) setState("saving");
    saveRef.current(v).then(
      () => {
        if (live.current && latest.current === v) setState("saved");
      },
      () => {
        if (saved.current === v) saved.current = before; // try again on the next change / blur
        if (live.current) setState("failed");
      },
    );
  };
  useEffect(
    () => () => {
      live.current = false;
      flush();
    },
    [],
  );

  return (
    <div className="cx-note">
      <label htmlFor="cx-note-t" className="cx-lbl">
        {t("noteLabel")} · {t("labelPrivate")}
      </label>
      <textarea
        id="cx-note-t"
        rows={3}
        maxLength={NOTE_MAX}
        value={text}
        placeholder={t("notePlaceholder")}
        onChange={(e) => {
          const v = e.target.value.slice(0, NOTE_MAX);
          setText(v);
          latest.current = v;
          setState("idle");
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(flush, 900);
        }}
        onBlur={flush}
      />
      <p className="cx-note-s">
        <span role="status">{state === "saving" ? t("noteSaving") : state === "saved" ? t("noteSaved") : state === "failed" ? t("noteFailed") : ""}</span>
        <span aria-hidden="true">
          {text.length}/{NOTE_MAX}
        </span>
      </p>
    </div>
  );
}

export const LabelTag = ({ label }: { label: RoomLabel }) => (
  <span className="cx-ltag" data-label={isCustomLabel(label) ? "custom" : label}>
    {labelWord(label)}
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
  const t = useT(CHM);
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
      setErr(e instanceof Error ? e.message : t("failed"));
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
          <p className="cs-sub">{canWrite ? t("annotateSub") : t("annotateRead")}</p>
        </div>
        <button type="button" className="cs-x" aria-label={t("close")} onClick={onClose}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="cx-an">
        <div className="cx-an-pic" onClick={place} data-can={canWrite || undefined}>
          {url ? <img src={url} alt={t("annotateImg")} draggable={false} /> : <span className="cx-an-wait" />}
          {ordered.map((a, i) => (
            <button
              key={a.id}
              type="button"
              className="cx-dot"
              data-done={a.resolved_at ? "" : undefined}
              data-lit={lit === a.id || undefined}
              style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}
              aria-label={t("annotateItem", { n: i + 1, body: a.body })}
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
                <span>{a.user_id === uid ? t("you") : nameOf(a.user_id)}</span>
                <span>{a.body}</span>
              </span>
              {canWrite ? (
                <button type="button" className="cx-an-b" disabled={busy} onClick={() => void run(() => onResolve(a.id, !a.resolved_at))}>
                  {a.resolved_at ? t("reopen") : t("resolved")}
                </button>
              ) : null}
              {a.user_id === uid ? (
                <button type="button" className="cx-pin-x" aria-label={t("deleteComment")} disabled={busy} onClick={() => void run(() => onDelete(a.id))}>
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              ) : null}
            </div>
          ))}
          {!ordered.length ? <p className="cs-state">{t("noComments")}</p> : null}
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
                {t("commentHere")}
              </label>
              <input id="cx-an-in" ref={inRef} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={t("commentHerePh")} />
              <button type="submit" className="cx-ok" disabled={busy || !text.trim()}>
                {t("send")}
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
