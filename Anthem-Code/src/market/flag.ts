/**
 * The marketplace, still a preview: on only where the build has VITE_MARKET_PREVIEW=true (Vercel project
 * samecor-market-preview). samecor.com builds without it, so none of these pages or links exist there.
 */
export const MARKET_ON = import.meta.env.VITE_MARKET_PREVIEW === "true";

export const MARKET_LINKS = { shop: "/market", studio: "/market/studio", admin: "/market/admin" } as const;
