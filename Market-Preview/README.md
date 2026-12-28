# Market-Preview

A clickable preview of the SAMECOR marketplace, apart from samecor.com. No real money, no real accounts, no shared database.

- The page runs a real Postgres in the visitor's browser (PGlite) and loads `sql/001_market.sql` into it. Orders, money and permissions are decided by that SQL, not by the page, so the same file can later go to Supabase as schema `mkt_preview`.
- `sql/000_browser_shim.sql` stands in for Supabase's roles and `auth.uid()`. Never run it on Supabase.
- **Do not copy the SQL into `Solo-Code/supabase/migrations`**: files there run on production when merged. That step needs the owner's approval.
- Payments are simulated in `Market.pay()` (`src/market.ts`). Stripe's webhook will call the same `payment_succeeded()`.
- After changing the SQL or the sample data, raise `DB` in `src/main.tsx` so browsers start from a fresh copy.

## Rules in the SQL (table `settings`)

One payment, one order per artist (files apart) · 30 min to pay · ship in 5 business days · received by itself 7 days after delivery, then 3 days to report · 10 % on works, none on shipping · photo and insurance above ฿1,000 · withdraw from ฿500, only money Stripe has cleared, transferred within 3 days · 72 h pause after a bank change · vacation: 24 h ahead, 30 days a time, 60 a year.

## Run

```
npm install
npm run dev
npm test                                             # rules, money, permissions
PGPORT=54329 test/race.sh                            # simultaneous buyers, on a throwaway Postgres
npm run build && npx vite preview --port 4179
node test/flow.cjs http://localhost:4179 [folder] [--phone]   # every role, by clicking
```
