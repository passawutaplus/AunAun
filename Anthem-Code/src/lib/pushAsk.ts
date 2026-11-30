/**
 * Asks for push permission at a moment it obviously helps (first chat sent, first follow, first work posted)
 * instead of on page load. A hook fires requestPushAsk(); <PushAskHost/> (mounted in App) decides whether
 * to show the sheet. The browser / OS prompt only opens when the person taps "เปิดแจ้งเตือน" there.
 *
 * Limits: once per browser session, at most 3 times ever, and 14 days apart after "ไว้ทีหลัง".
 */
/** "welcome" = first signed-in open of the store app (once per install), where most apps ask. */
export type PushAskMoment = "welcome" | "chat" | "follow" | "post";

const EVENT = "samecor:push-ask";
const STORE_KEY = "samecor:push-ask";
const SESSION_KEY = "samecor:push-ask-session";
const MAX_ASKS = 3;
const GAP_MS = 14 * 24 * 60 * 60 * 1000;

type AskLog = { count: number; last: number };

function read(): AskLog {
  try {
    const raw = JSON.parse(
      localStorage.getItem(STORE_KEY) ?? "null",
    ) as Partial<AskLog> | null;
    return {
      count: Number(raw?.count ?? 0) || 0,
      last: Number(raw?.last ?? 0) || 0,
    };
  } catch {
    return { count: 0, last: 0 };
  }
}

/** Whether the sheet may show now (does not check the device's permission state). */
export function mayAskPush(now = Date.now()): boolean {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return false;
  } catch {
    /* storage blocked: fall through to the stored limits */
  }
  const r = read();
  return r.count < MAX_ASKS && now - r.last >= GAP_MS;
}

/** Call when the sheet is shown, so the limits above count it. */
export function markPushAsked(now = Date.now()): void {
  const r = read();
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ count: r.count + 1, last: now }),
    );
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    /* storage blocked: the sheet may show again next session */
  }
}

export function requestPushAsk(moment: PushAskMoment): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<PushAskMoment>(EVENT, { detail: moment }),
  );
}

export function onPushAsk(cb: (moment: PushAskMoment) => void): () => void {
  const handler = (e: Event) => cb((e as CustomEvent<PushAskMoment>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
