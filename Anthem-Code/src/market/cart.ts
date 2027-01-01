import type { Row } from "./market";
import { useApp, useRows } from "./ui";

/** Before signing in the cart lives in this browser: { listing id: how many }. */
const KEY = "mk-cart", TEXTS = "mk-cart-text";
export const guestCart = {
  read(): Record<string, number> {
    try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; }
  },
  set(l: Row, qty: number) {
    if (l.edition_total != null && l.edition_total - l.sold < qty) throw new Error("sold_out");
    const all = this.read();
    if (qty > 0) all[l.id] = l.kind === "digital" ? 1 : Math.min(qty, 20);
    else delete all[l.id];
    localStorage.setItem(KEY, JSON.stringify(all));
  },
  clear() { localStorage.removeItem(KEY); localStorage.removeItem(TEXTS); },
  /** The words for each work, where the artist asks for some. */
  texts(): Record<string, string> {
    try { return JSON.parse(localStorage.getItem(TEXTS) ?? "{}"); } catch { return {}; }
  },
  setText(id: string, text: string) { localStorage.setItem(TEXTS, JSON.stringify({ ...this.texts(), [id]: text.trim() })); },
};
/** The artist can't make it before the buyer writes something. */
export const needsText = (l: Row) => !!l.ask?.must && !l.text;

/**
 * What each work pays for shipping. One parcel per artist: the piece that costs most to send pays its full price, every
 * other piece its "extra piece" price. cart_shipping() in the database counts the same way and has the last word.
 */
export function shipping(rows: Row[]): Map<string, number> {
  const out = new Map<string, number>();
  const seen = new Set<string>();
  const parcels = rows.filter((l) => l.kind !== "digital");
  for (const l of parcels.sort((a, b) => b.shipping_satang - a.shipping_satang || (a.id < b.id ? -1 : 1))) {
    const extra = l.shipping_extra_satang ?? l.shipping_satang;
    out.set(l.id, l.qty * extra + (seen.has(l.shop_id) ? 0 : l.shipping_satang - extra));
    seen.add(l.shop_id);
  }
  return out;
}

/** Why a work in the cart can't be paid right now. "" = it can. `held` = works this buyer is already paying for. */
export const stops = (l: Row, held: string[] = []): "" | "gone" | "away" | "few" | "busy" => {
  const left = l.edition_total == null ? Infinity : l.edition_total - l.sold;
  if (l.status !== "active" || left <= 0) return "gone";
  if (l.away) return "away";
  if (left < l.qty) return "few";
  return left - l.reserved < l.qty && !held.includes(l.id) ? "busy" : "";
};

/** Same grouping as checkout_start: one group per artist, files apart. What can't be paid now waits in `aside`. `light` = only what is in it: no codes, no texts. */
export function useCart(light = false) {
  const { me } = useApp();
  const local = me ? {} : guestCart.read();
  const mine = useRows(me ? "cart" : "cartGuest", me ? [] : [Object.keys(local)]);
  const waiting = useRows(me ? "openCheckout" : null, [me]);
  const more = me && !light;
  const sale = useRows(more ? "cartSale" : null), used = useRows(more ? "cartCodes" : null, [me]), notes = useRows(more ? "notesOfCart" : null, [me]), offers = useRows(more ? "cartOffers" : null);
  const asks = useRows(!light && mine?.length ? "asks" : null, [mine?.map((l) => l.id)]);
  const settled = light || ((!me || (sale && used && notes && offers)) && (!mine?.length || asks));
  const all = mine && settled && (!me || waiting) ? (me ? mine : mine.map((l) => ({ ...l, qty: local[l.id] ?? 1 }) as Row)) : null;
  const held: string[] = waiting?.[0]?.listings ?? [];
  const words = me ? Object.fromEntries((notes ?? []).map((n) => [n.id, n.text])) : guestCart.texts();
  // `now` = what it costs with the shop's code. sale_price() in the database has the last word.
  const cut = (l: Row) => sale?.find((s) => s.listing_id === l.id && !s.wrong)?.cut ?? l.price_satang;
  const rows = all && all.filter((l) => !stops(l, held)).map((l) => ({ ...l, now: cut(l), ask: asks?.find((a) => a.id === l.id), text: words[l.id] ?? "" }) as Row);
  const codes = (used ?? []).map((u) => {
    if (u.slot === "ship") return { ...u, off: 0, ...offers?.find((o) => o.code === u.code) } as Row;
    const own = (sale ?? []).filter((s) => s.code === u.code);
    return { ...u, wrong: own.find((s) => s.wrong)?.wrong ?? "", need: own[0]?.need ?? 0, goods: own[0]?.goods ?? 0, off: (rows ?? []).filter((l) => l.shop_id === u.shop_id).reduce((n, l) => n + (l.price_satang - l.now) * l.qty, 0) } as Row;
  });
  const aside = all?.filter((l) => stops(l, held)).map((l) => ({ ...l, stop: stops(l, held) }) as Row) ?? [];
  const ship = shipping(rows ?? []);
  const groups = new Map<string, Row[]>();
  rows?.forEach((l) => { const k = `${l.shop_id}${l.kind === "digital"}`; groups.set(k, [...(groups.get(k) ?? []), { ...l, ship: ship.get(l.id) ?? 0 }]); });
  const list = [...groups.values()].map((items) => ({
    items, shop: items[0].shop, digital: items[0].kind === "digital",
    full: items.reduce((n, l) => n + l.price_satang * l.qty, 0), goods: items.reduce((n, l) => n + l.now * l.qty, 0), ship: items.reduce((n, l) => n + l.ship, 0),
  }));
  // A shop's coupon for the shipping. cart_shipping() in the database has the last word.
  const fullShip = list.reduce((n, g) => n + g.ship, 0), shipOff = codes.filter((c) => c.slot === "ship").reduce((n, c) => n + c.off, 0);
  return { rows, aside, list, codes, offers: offers ?? [], fullShip, full: list.reduce((n, g) => n + g.full, 0), goods: list.reduce((n, g) => n + g.goods, 0), ship: fullShip - shipOff };
}
/** How many works are in the cart, and how many of them left the shop since. */
export function useCartCount(): { n: number; gone: number } {
  const { me } = useApp();
  const rows = useRows(me ? "cartCount" : null);
  return me ? ((rows?.[0] as { n: number; gone: number } | undefined) ?? { n: 0, gone: 0 }) : { n: Object.keys(guestCart.read()).length, gone: 0 };
}
/** Change the cart, wherever it lives. */
export function useSetCart() {
  const { m, me } = useApp();
  return async (l: Row, qty: number) => (me ? m.call(me, "cart_set", l.id, qty) : guestCart.set(l, qty));
}
/** What the buyer wants written on a work in the cart. */
export function useSetText() {
  const { m, me } = useApp();
  return async (id: string, text: string) => (me ? m.call(me, "cart_text", id, text) : guestCart.setText(id, text));
}
