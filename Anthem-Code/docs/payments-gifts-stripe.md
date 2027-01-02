# Creator gifts (Stripe PromptPay)

Buyer pays by PromptPay → money lands in SAMECOR's Stripe account → the artist sees 90% in `/wallet` → asks to withdraw
→ the team transfers by hand from `/admin/gift-payouts`. Same Stripe account as So1o; PaymentIntents of gifts carry
`metadata.kind = samecor_gift`, anything else is ignored.

**Preview only (owner 2027-01-02): nothing of this is on samecor.com yet.** Pages, buttons and admin page are built only with
`VITE_MARKET_PREVIEW=true` (Vercel project samecor-market-preview, `src/redesign/gift/flag.ts`); the API answers 404 elsewhere
(`giftsOn` in `api/_stripe-gift.js`). The tables are installed in the production database, closed and empty. The preview uses that
same database, so a form sent in `/verify` there is real. Paying in the preview also needs the service key, which that project
does not have: decide on a separate test database before adding it.

- Database: `Solo-Code/supabase/migrations/20261225140000_money_gifts.sql` (tests: `Solo-Code/supabase/tests/local-pg/money_gifts.sh`)
- Server: `api/gift-checkout.js`, `api/stripe-gift-webhook.js`, `api/_stripe-gift.js`
- Pages: `/gift/:userId`, `/wallet`, `/admin/gift-payouts`; hidden (404, no button) for everyone but admins in test mode. Never sold in the store apps.

## Identity check (`/verify`)

Consent → details → ID card and selfie → bank book → review. Uses the existing `submit_kyc_verification` and the private
`kyc-documents` bucket; the team decides in `/admin/kyc`, which fills `payout_profiles` (the wallet's bank account) for 2 years.
Opens together with gifts (same access rule), never in the store apps. Photos stay in the browser until the person sends the form.
`20261225150000_kyc_address_stays_private.sql` stops an approval from copying the ID card address to the public profile.

## Vercel variables (of the project that runs gifts: the preview now, aplus1-prod only when going live)

| Name | Value |
|---|---|
| `STRIPE_SANDBOX_API_KEY` | `sk_test_…` |
| `STRIPE_GIFT_WEBHOOK_SECRET_TEST` | `whsec_…` of the test endpoint |
| `STRIPE_LIVE_API_KEY` | `sk_live_…` (only when going live) |
| `STRIPE_GIFT_WEBHOOK_SECRET_LIVE` | `whsec_…` of the live endpoint (only when going live) |

Webhook endpoint: `https://samecor.com/api/stripe-gift-webhook`, events `payment_intent.succeeded`,
`payment_intent.payment_failed`, `payment_intent.canceled`, `charge.refunded`. Without it a gift is still settled while the
buyer keeps the payment page open (the page asks Stripe itself), but not when they close it.

## Modes (`shared.money_gift_settings`)

`mode = 'test'`: admins only, test key only. `mode = 'live'` with `is_open = false`: admins only, real money.
`mode = 'live'` with `is_open = true`: everyone. Test and live money are never added together.

## Before going live

0. The owner says so; then the two preview switches above go.
1. Stripe confirms the model (gifts with a 10% share, money passed on to artists by us).
2. Privacy policy (`src/components/legal/PrivacyContent.tsx`, section 3) still says SAMECOR has no payments and no identity check.
   Update it, and tell people, before anyone but admins can open `/verify`.
3. Public business name in the Stripe Dashboard changed from SO1O FREELANCER to SAMECOR.
