/**
 * Chat of the new design: what a stored message becomes on screen, and the time words (mock Chat / ChatDock).
 * The new design has text, pictures (gone after 30 days) and cards (work, profile, event, document, quotation,
 * collab, product). System lines and the old hiring blobs (`__APLUS1_HIRE_…`) are not shown (owner rule: no hiring;
 * quotations and collab came back 2026-11-28). Card blobs never show as raw JSON.
 */
import { parseEventLink, stripEventLinkLine } from "@/lib/chat/eventLink";
import { COLLAB_AGREEMENT_PREFIX } from "@/lib/collabAgreement";
import { parseCollabChatEnvelope } from "@/lib/collabBrief";
import { CHAT_OFFER_PREFIX, offerInstallmentAmounts, parseChatOffer, type ChatOfferPayload } from "@/lib/chatOffer";
import { parseStudioDocCard, STUDIO_DOC_KIND_LABEL, STUDIO_DOC_PREFIX, type StudioDocChatCard } from "@/lib/documents/studioDocuments";
import { OBJECT_CHAT_PREFIX, parseObjectChatCard } from "@/lib/objects/chatCard";
import { tr } from "@/lib/i18n";
import { CHX } from "../text/chatData";

export const IMAGE_DAYS = 30;
const DAY = 86_400_000;
/** Old system lines written as text before the message_type migration (lib/chatContext SYSTEM_MESSAGE_PREFIX). */
const CONTEXT_PREFIX = "[context]";

export type MsgInput = {
  sender_id: string;
  content: string | null;
  attachment_url?: string | null;
  message_type: string | null;
  project_id?: string | null;
  profile_user_id?: string | null;
  created_at: string;
  deleted_at?: string | null;
};

/** `gone` = unsent (old chat: "ข้อความถูกยกเลิก"). */
/** `collab` = a collab invite, `plan` = the collab plan card (both plain-text markers of the old chat). */
export type MsgKind = "text" | "img" | "exp" | "work" | "file" | "profile" | "doc" | "offer" | "collab" | "plan" | "object" | "meet" | "poll" | "gone";

/**
 * Group poll card (shared.chat_polls): `__APLUS1_POLL__:{"id","q"}`. The `__APLUS1_` start keeps it out of edits and
 * gives it the plain "ข้อความในแชท" push preview without a server change.
 */
export const POLL_PREFIX = "__APLUS1_POLL__:";
export type PollRef = { id: string; q: string };
export function pollOf(content: string | null | undefined): PollRef | null {
  const c = (content ?? "").trim();
  if (!c.startsWith(POLL_PREFIX)) return null;
  try {
    const j = JSON.parse(c.slice(POLL_PREFIX.length)) as Partial<PollRef>;
    if (typeof j.id !== "string" || !/^[0-9a-f-]{36}$/i.test(j.id)) return null;
    return { id: j.id, q: String(j.q ?? "").slice(0, 140) };
  } catch {
    return null;
  }
}

/** Event invite / meetup card (shared.chat_plans): `__SC_PLAN__:{"id","kind","title"}`. */
export const MEET_PREFIX = "__SC_PLAN__:";
export type MeetRef = { id: string; kind: "event" | "meetup"; title: string };
export function meetOf(content: string | null | undefined): MeetRef | null {
  const c = (content ?? "").trim();
  if (!c.startsWith(MEET_PREFIX)) return null;
  try {
    const j = JSON.parse(c.slice(MEET_PREFIX.length)) as Partial<MeetRef>;
    if (typeof j.id !== "string" || !/^[0-9a-f-]{36}$/i.test(j.id)) return null;
    return { id: j.id, kind: j.kind === "meetup" ? "meetup" : "event", title: String(j.title ?? "").slice(0, 120) };
  } catch {
    return null;
  }
}

/** How a message shows, or null when the new design leaves it out. An unsent message keeps its place as `gone`. */
export function msgKind(m: MsgInput, now: Date): MsgKind | null {
  const kind = baseKind(m, now);
  return kind && m.deleted_at ? "gone" : kind;
}

function baseKind(m: MsgInput, now: Date): MsgKind | null {
  const type = m.message_type || "text";
  const content = (m.content ?? "").trim();
  if (type === "system" || type === "service") return null;
  // A quotation (old offer blob) is a card when it parses; a broken one stays hidden like the hiring blobs.
  if (type === "text" && content.includes(CHAT_OFFER_PREFIX)) return parseChatOffer(content) ? "offer" : null;
  if (type === "text" && content.startsWith(POLL_PREFIX)) return pollOf(content) ? "poll" : null;
  if (content.startsWith("__APLUS1_") || content.startsWith(CONTEXT_PREFIX)) return null;
  if (type === "text" && content.startsWith(MEET_PREFIX)) return meetOf(content) ? "meet" : null;
  if (type === "image") return now.getTime() - new Date(m.created_at).getTime() > IMAGE_DAYS * DAY ? "exp" : "img";
  if (type === "project") return m.project_id ? "work" : content ? "text" : null;
  if (type === "file") return "file";
  if (type === "profile") return "profile";
  if (content.startsWith(STUDIO_DOC_PREFIX)) return "doc";
  if (type === "text" && isCollabInvite(content)) return "collab";
  if (type === "text" && content === COLLAB_AGREEMENT_PREFIX) return "plan";
  if (content.startsWith(OBJECT_CHAT_PREFIX)) return "object";
  return content ? "text" : null;
}

export type DocCard = {
  /** Kind in words (ใบแจ้งหนี้ · งวด 1/2). */
  kind: string;
  number: string;
  title: string;
  net: number;
  /** The parsed pointer (opens the document); null when the blob does not parse. */
  card: StudioDocChatCard | null;
};

/** Studio document card (quotation / invoice / receipt). A blob that does not parse still gets a plain card. */
export function docOf(content: string | null | undefined): DocCard {
  const c = parseStudioDocCard(content?.trim());
  if (!c) return { kind: tr(CHX.doc), number: "", title: "", net: 0, card: null };
  const part = c.installmentNo && (c.installmentTotal ?? 1) > 1 ? tr(CHX.installment, { i: c.installmentNo, n: c.installmentTotal ?? 1 }) : "";
  return { kind: `${STUDIO_DOC_KIND_LABEL[c.kind]}${part}`, number: c.number, title: c.title, net: c.net, card: c };
}

export type OfferCard = {
  title: string;
  /** What the client pays in all (after withholding tax), THB. */
  net: number;
  number: string;
  /** studio_documents row of the quotation (null on old hire offers: shown, not answered here). */
  docId: string | null;
  /** Installments of the payment plan (1 = pay once). */
  parts: number;
  validUntil: string | null;
  offer: ChatOfferPayload;
};

/** Quotation card (`__APLUS1_OFFER__:`). Only called for messages msgKind calls "offer" (they parse). */
export function offerOf(content: string | null | undefined): OfferCard | null {
  const o = parseChatOffer(content);
  if (!o) return null;
  const rows = offerInstallmentAmounts(o);
  const net = rows.reduce((sum, r) => sum + r.net, 0);
  return { title: o.title, net, number: o.number ?? "", docId: o.docId ?? null, parts: rows.length, validUntil: o.validUntil ?? null, offer: o };
}

const isCollabInvite = (t: string) => t.startsWith("🤝 คำชวนคอลแลป") || t.startsWith("คำชวนคอลแลป");

export type CollabCard = {
  /** How they want to work together (ร่วมโปรเจกต์ · แลกเปลี่ยนสกิล …). */
  type: string;
  message: string;
  work: { id: string | null; title: string } | null;
  links: string[];
};

/** Collab invite card: the labelled lines of the old invite text, never the raw lines. */
export function collabOf(content: string | null | undefined): CollabCard {
  const e = parseCollabChatEnvelope(content ?? "");
  return {
    type: e.collabTypesLabel ?? "",
    message: e.personalMessage ?? "",
    work: e.projectTitle ? { id: e.projectId, title: e.projectTitle } : null,
    links: e.links,
  };
}

export type ObjectCard = { id: string | null; title: string; price: number; cover: string | null; note: string };

/** Product card ("[[object]]{…}"). A blob that does not parse still gets a plain card, never the JSON. */
export function objectOf(content: string | null | undefined): ObjectCard {
  const c = parseObjectChatCard(content);
  if (!c) return { id: null, title: tr(CHX.product), price: 0, cover: null, note: "" };
  const note = [c.option, c.qty ? tr(CHX.pieces, { n: c.qty }) : ""].filter(Boolean).join(" · ");
  return { id: c.id, title: c.title, price: c.price_thb, cover: c.cover_url, note };
}

/** Event id when a text links to an event page (`/exhibition/<id>`), so the bubble gets an event card. */
export const eventOf = (m: MsgInput): string | null => ((m.message_type || "text") === "text" ? parseEventLink(m.content) : null);

/** Text of a bubble: without the event link line when the card below shows that event. */
export function textOf(m: MsgInput): string {
  const text = (m.content ?? "").trim();
  return eventOf(m) ? stripEventLinkLine(text).trim() : text;
}

const unsent = () => tr(CHX.unsent);

/** Words of a quoted message (reply), short like the room list. */
export function quoteText(m: MsgInput, now: Date): string {
  const kind = msgKind(m, now);
  if (kind === "img" || kind === "exp") return tr(CHX.photo);
  return msgLabel(m, now) || tr(CHX.message);
}

export const baht = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;

/** Short words for the room list and the small chat (mock ChatStore.label). */
export function msgLabel(m: MsgInput, now: Date): string {
  const kind = msgKind(m, now);
  if (kind === "img") return tr(CHX.sentPhoto);
  if (kind === "exp") return tr(CHX.photoExpired);
  if (kind === "work") return tr(CHX.sharedWork, { title: m.content?.trim() || "" }).trim();
  if (kind === "file") return tr(CHX.attachment);
  if (kind === "gone") return unsent();
  if (kind === "profile") return tr(CHX.sharedProfile);
  if (kind === "doc") {
    const d = docOf(m.content);
    return `${d.kind} ${d.number}`.trim();
  }
  if (kind === "collab") return tr(CHX.collabInvite);
  if (kind === "plan") return tr(CHX.collabPlan);
  if (kind === "poll") return tr(CHX.poll, { q: pollOf(m.content)?.q ?? "" }).trim();
  if (kind === "meet") return tr(meetOf(m.content)?.kind === "meetup" ? CHX.meetup : CHX.eventTogether);
  if (kind === "offer") return tr(CHX.quote, { title: offerOf(m.content)?.title ?? "" }).trim();
  if (kind === "object") {
    const o = objectOf(m.content);
    return o.id ? tr(CHX.productTitle, { title: o.title }) : tr(CHX.product);
  }
  if (kind === "text") return textOf(m) || (eventOf(m) ? tr(CHX.sharedEvent) : "");
  return "";
}

const pad = (n: number) => String(n).padStart(2, "0");
const MS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (iso: string, now: Date) => Math.round((startOf(now) - startOf(new Date(iso))) / DAY);

export function clock(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Day line above a group of messages: Today · Yesterday · Mon · 2 Nov (· 2025 for another year). */
export function dayWord(iso: string, now: Date): string {
  const n = daysAgo(iso, now);
  if (n <= 0) return "Today";
  if (n === 1) return "Yesterday";
  const d = new Date(iso);
  if (n < 7) return DW[d.getDay()];
  return `${d.getDate()} ${MS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`}`;
}

/** Time in the room list: 18:02 today, otherwise the day word. */
export function listTime(iso: string | null | undefined, now: Date): string {
  if (!iso) return "";
  return daysAgo(iso, now) <= 0 ? clock(iso) : dayWord(iso, now);
}

/** True when the day changes between two messages (a day line goes above the second). */
export function newDay(prevIso: string | null | undefined, iso: string): boolean {
  if (!prevIso) return true;
  return startOf(new Date(prevIso)) !== startOf(new Date(iso));
}
