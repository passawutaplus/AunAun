# Marketplace (preview)

The art marketplace inside samecor.com's own code: shop `/market`, artist `/market/studio`, back office `/market/admin`. It shows only where the build has `VITE_MARKET_PREVIEW=true`, which is the Vercel project **samecor-market-preview** (behind Vercel's login). samecor.com builds without it: no page, no link, and `api/market.js` answers 404 there.

- Pages: `src/market`. Server: `api/market.js` + `api/_market`. Rules, money and permissions: `sql/001_market.sql` (schema `mkt_preview`, own roles).
- The browser sends the name of a query or function, never SQL. The server logs in to the database as `mkt_app`, which can open `mkt_preview` and nothing of the main site.
- The visitor picks a made-up person in the dark bar. The marketplace shares nothing yet with the real accounts, but **the rest of the preview site is the real samecor.com data**: liking or posting there is real.
- **Do not copy the SQL into `Solo-Code/supabase/migrations`**: files there run on production when merged. It was installed by hand with the owner's approval; to remove it: `drop schema mkt_preview cascade; drop role mkt_app, mkt_anon, mkt_user, mkt_service;`

## Settings of samecor-market-preview

`VITE_MARKET_PREVIEW=true`, `VITE_REDESIGN=true`, `VITE_SITE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `MARKET_DATABASE_URL` (login `mkt_app`), `STRIPE_SANDBOX_API_KEY` (`sk_test_…`, the owner enters it; without it payments are simulated, a live key is ignored).

## Before samecor.com

Take the acting person from the signed-in session instead of the role switcher · Stripe webhook (`payment_succeeded()` is ready for it) · real picture and file uploads · written answers from a lawyer, the Bank of Thailand and Stripe about holding artists' money · Thai/English/中文 words · then the flag.

## Rules in the SQL (table `settings`)

One payment, one order per artist (files apart) · 30 min to pay · ship in 5 business days · received by itself 7 days after delivery, then 3 days to report · 10 % on works, none on shipping · photo and insurance above ฿1,000 · withdraw from ฿500, only money Stripe has cleared, transferred within 3 days · 72 h pause after a bank change · vacation: 24 h ahead, 30 days a time, 60 a year.

## Try it on this computer

```
npx vitest run src/market                  # rules, money, permissions
PGPORT=54329 market/race.sh                # simultaneous buyers, on a throwaway Postgres
npx vite preview --host 127.0.0.1 --port 4179                      # a build made with the settings above
node market/fake-stripe.mjs                                        # optional, with STRIPE_FAKE_URL=http://127.0.0.1:8790
VITE_MARKET_PREVIEW=true MARKET_DATABASE_URL=… node market/local.mjs
node market/flow.cjs http://localhost:8788 [folder] [--phone] [--stripe]   # every role, by clicking, from the home page
```
