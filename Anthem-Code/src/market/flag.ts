/**
 * The marketplace, still a preview: on only where the build has VITE_MARKET_PREVIEW=true (Vercel project
 * samecor-market-preview). samecor.com builds without it, so none of these pages or links exist there.
 */
export const MARKET_ON = import.meta.env.VITE_MARKET_PREVIEW === "true";

/** The shop, a buyer's My Shopping, an artist's My Store, our back office. My Studio (posting works) stays on the main site. */
export const MARKET_LINKS = { shop: "/market", my: "/market/my", studio: "/market/my-store", admin: "/market/admin" } as const;

export const PASS = "mk-pass";
/** The trial app opens on the home page, like the real one. Its pass waits here until the marketplace is opened. */
export function keepPass(): void {
  const q = new URLSearchParams(location.search), pass = q.get("pass");
  if (!pass || location.pathname.startsWith("/market")) return;
  try { localStorage.setItem(PASS, pass); } catch { return; }
  q.delete("pass");
  history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
}
