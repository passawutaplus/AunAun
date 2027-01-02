/**
 * Creator gifts, the wallet and the identity check are still being developed (owner 2027-01-02: nothing of them on
 * samecor.com yet). They exist only where the marketplace preview does: builds with VITE_MARKET_PREVIEW=true
 * (Vercel project samecor-market-preview). api/_stripe-gift.js has the same switch for the server.
 */
export const GIFTS_ON = import.meta.env.VITE_MARKET_PREVIEW === "true";
