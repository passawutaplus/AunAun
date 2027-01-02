/**
 * Who may use the preview. MARKET_OWNER_KEY opens everything (every role, the clock, clearing); MARKET_TRY_KEY lets a tester in
 * as a buyer and an artist of their own, and nobody else. Both arrive in a link and become a signed cookie.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** @typedef {{ owner: true } | { owner: false, buyer: string, artist: string }} Pass */
const COOKIE = "mk_pass";
const ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

/** @param {unknown} a @param {string} b */
const same = (a, b) => typeof a === "string" && a.length === b.length && !!b && timingSafeEqual(createHmac("sha256", "len").update(a).digest(), createHmac("sha256", "len").update(b).digest());
/** @param {string} what @param {string} secret */
const sign = (what, secret) => createHmac("sha256", secret).update(`mk1.${what}`).digest("hex");

/** @param {Record<string, string | undefined>} env */
export function gate(env) {
  const owner = env.MARKET_OWNER_KEY ?? "", tester = env.MARKET_TRY_KEY ?? "";
  // A new tester key does not send away who is in already; a new owner key does.
  return {
    on: owner.length >= 20 && tester.length >= 12,
    /** @param {unknown} key @returns {"owner" | "tester" | null} */
    opens: (key) => (same(key, owner) ? "owner" : same(key, tester) ? "tester" : null),
    /** @param {Pass} p */
    write: (p) => { const what = p.owner ? "owner" : `${p.buyer}~${p.artist}`; return `${what}.${sign(what, owner)}`; },
    /** @param {unknown} token @returns {Pass | null} */
    read(token) {
      const [what, mac, more] = String(token ?? "").split(".");
      if (more !== undefined || !same(mac, sign(what, owner))) return null;
      if (what === "owner") return { owner: true };
      const ids = what.match(new RegExp(`^(${ID})~(${ID})$`));
      return ids && { owner: false, buyer: ids[1], artist: ids[2] };
    },
  };
}
/** @param {any} req */
export const cookieOf = (req) => String(req.headers.cookie ?? "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
/** @param {string} token @param {boolean} secure */
export const setCookie = (token, secure) => `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7776000${secure ? "; Secure" : ""}`;

/** What a tester may ask the server for. Not: the clock, clearing. */
export const TESTER_OPS = new Set(["start", "read", "post_check", "posts", "call", "pay", "sync", "switch", "cancel", "again", "tick"]);
