import type { EventInsights } from "@/lib/exhibitionEvents";
import { u } from "../text/ui";

/** `numbered`: how many items at the top are numbered steps (0 = plain bullets). */
export type SummaryRow = { key: string; title: string; items: string[]; numbered: number };

/** Comparable form of a line: no spaces, punctuation or case, so near-copies of one fact are seen as one. */
const norm = (t: string) => t.toLowerCase().replace(/[\s.,:;!?'"“”‘’()\-–—·•/]+/g, "");

/**
 * Lines of one heading, in order, without repeats: an exact copy is dropped, and so is a short line whose whole text
 * already sits inside a longer one (the AI summary often says the same fact under two old headings); the fuller
 * wording is kept in the first one's place.
 */
export function uniqueLines(lines: string[]): string[] {
  const out: string[] = [];
  const keys: string[] = [];
  for (const raw of lines) {
    const t = raw.trim();
    const k = norm(t);
    if (!k) continue;
    const dup = keys.findIndex((o) => o === k || (o.length >= 12 && k.length >= 12 && (o.includes(k) || k.includes(o))));
    if (dup < 0) {
      out.push(t);
      keys.push(k);
    } else if (k.length > keys[dup].length) {
      out[dup] = t;
      keys[dup] = k;
      // the fuller line may also hold other kept lines: drop those too
      for (let j = keys.length - 1; j > dup; j--) {
        if (keys[j].length >= 12 && k.includes(keys[j])) {
          keys.splice(j, 1);
          out.splice(j, 1);
        }
      }
    }
  }
  return out;
}

/**
 * "Summary by SAMECOR" in three headings (owner 2026-12-12: six or more was too many; repeats merged):
 * 1. What it is: highlights, what you get / prizes, speakers, schedule
 * 2. Who it's for
 * 3. Conditions: the steps to join (numbered, on top), who can apply, places, what to bring, good to know
 */
export function summaryRows(insights: EventInsights | null): SummaryRow[] {
  if (!insights) return [];
  const speakers = insights.speakers.length ? [`${u("smSpeakers")}: ${insights.speakers.join(", ")}`] : [];
  const about = uniqueLines([...insights.highlights, ...insights.takeaways, ...insights.benefits, ...speakers, ...insights.schedule]);
  const steps = uniqueLines(insights.steps);
  const rest = uniqueLines([
    ...insights.eligibility,
    ...(insights.capacity ? [`${u("smCapacity")}: ${insights.capacity}`] : []),
    ...insights.bring,
    ...insights.know_before,
  ]);
  // a later line that only repeats a step is dropped; the steps stay numbered on top
  const stepKeys = steps.map(norm);
  const rules = [...steps, ...rest.filter((t) => !stepKeys.some((k) => { const n = norm(t); return k === n || (n.length >= 12 && k.includes(n)); }))];
  const rows: SummaryRow[] = [
    { key: "about", title: u("smWhatItIs"), items: about, numbered: 0 },
    { key: "who_for", title: u("smWhoFor"), items: uniqueLines(insights.who_for), numbered: 0 },
    { key: "rules", title: u("smConditions"), items: rules, numbered: steps.length },
  ];
  return rows.filter((r) => r.items.length > 0);
}

/** Closing day of an open call: the summary's deadline when it differs from the last day, else the last day. */
export function closingDay(insights: EventInsights | null, endsOn: string | null, startsOn: string | null): string | null {
  return insights?.deadline ?? endsOn ?? startsOn;
}

type ActionEvent = {
  category: string;
  starts_on: string | null;
  ends_on: string | null;
  fee_type: string | null;
  registration_url: string | null;
  registration_open: boolean;
  ticket_url: string | null;
  website_url: string | null;
  source_url: string | null;
};

/** The main button of an event page, or the line shown in its place. `counts`: a signed-in click is recorded (old page). */
export type MainAction = { kind: "go"; href: string; label: string; counts: boolean } | { kind: "ended" | "closed"; label: string };

const isHttp = (u: string | null | undefined): u is string => !!u && /^https?:\/\//i.test(u);

/**
 * Same order as the old page (eventPrimaryAction): tickets for a paid event, then the sign-up link while
 * registration_open, then tickets, then the event's own site. Once the event is over or the open call has closed
 * (`today` YYYY-MM-DD) only the event's own site stays, for photos and recaps (owner 2026-12-14); with no site the
 * ended / closed line shows in its place.
 */
export function mainAction(e: ActionEvent, insights: EventInsights | null, today: string): MainAction | null {
  const openCall = e.category === "open_call";
  const go = (href: string, label: string, counts = true): MainAction => ({ kind: "go", href, label, counts });
  const site = [e.website_url, e.source_url].find(isHttp);
  let over: MainAction | null = null;
  if (openCall) {
    const closes = closingDay(insights, e.ends_on, e.starts_on);
    if (closes && closes < today) over = { kind: "closed", label: u("suClosed") };
  } else {
    const last = e.ends_on ?? e.starts_on;
    if (last && last < today) over = { kind: "ended", label: u("suEnded") };
  }
  if (over) return site ? go(site, u("ppSite"), false) : over;
  const tickets = isHttp(e.ticket_url) ? e.ticket_url : null;
  if (tickets && e.fee_type !== "free") return go(tickets, u("suTickets"));
  if (isHttp(e.registration_url)) {
    if (e.registration_open) return go(e.registration_url, u(openCall ? "ppApply" : "suRegister"));
    if (!tickets) return { kind: "closed", label: u("suClosed") };
  }
  if (tickets) return go(tickets, u("suTickets"));
  return site ? go(site, u(openCall ? "ppApply" : "ppSite"), openCall) : null;
}

/** Hostname for the "site" row: "ripo.kmutt.ac.th". */
export function siteLabel(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** "ค่าเข้าร่วม: ฟรี" / "ค่าเข้าร่วม: ไม่ระบุ" (mock); a paid event shows the organiser's note. */
export function feeLabel(type: string | null | undefined, note: string | null | undefined): string {
  const n = note?.trim();
  if (type === "free") return u("suFree");
  return u("suFee", { fee: n || u(type === "paid" ? "suPaid" : "suUnknown") });
}

/** Paragraphs of the description (blank lines, or single line breaks when there are none). */
export function paragraphs(text: string | null | undefined): string[] {
  const t = (text ?? "").replace(/\r\n?/g, "\n").trim();
  if (!t) return [];
  const blocks = t.split(/\n\s*\n/);
  return (blocks.length > 1 ? blocks : t.split("\n")).map((p) => p.trim()).filter(Boolean);
}

/** Google Maps search for a place, opened outside the site (owner 2026-11-28: no map inside SAMECOR, no API cost). */
export const mapsSearchUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`;

/** Places of one event that can be looked up: the venues of `location_name` (" · " between them); none when online. */
export function placeNames(locationName: string | null | undefined): string[] {
  const loc = locationName?.trim() ?? "";
  if (!loc || /^(ออนไลน์|online)$/i.test(loc)) return []; // i18n-ok: matches the stored value
  return loc.split(" · ").map((s) => s.trim()).filter(Boolean);
}
