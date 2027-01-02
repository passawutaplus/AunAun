# Marketplace (preview)

The art marketplace inside samecor.com's own code: shop `/market`, artist `/market/my-store`, back office `/market/admin`. It shows only where the build has `VITE_MARKET_PREVIEW=true`, which is the Vercel project **samecor-market-preview** (see "Who gets in"). samecor.com builds without it: no page, no link, and `api/market.js` answers 404 there.

- Pages: `src/market`. Server: `api/market.js` + `api/_market`. Rules, money and permissions: `sql/001_market.sql`, then `sql/002_autopilot.sql`, `sql/003_shops_shipping.sql`, `sql/004_chat_links.sql`, `sql/005_care.sql`, `sql/006_social.sql`, `sql/007_translate.sql`, `sql/008_part_refund.sql`, `sql/009_pay.sql`, `sql/010_stock.sql`, `sql/011_specs.sql`, `sql/012_addresses.sql`, `sql/013_reviews.sql`, `sql/014_after_bots.sql`, `sql/015_options.sql`, `sql/016_testers.sql`, `sql/017_slides.sql`, `sql/018_after_review.sql` and `sql/019_decide_and_tools.sql` (schema `mkt_preview`, own roles).
- The browser sends the name of a query or function, never SQL. The server logs in to the database as `mkt_app`, which can open `mkt_preview` and none of the main site's tables (like every login it can use pg_net's request queue).
- The visitor picks a made-up person in the dark bar. The marketplace shares nothing yet with the real accounts, but **the rest of the preview site is the real samecor.com data**: liking or posting there is real.
- **Do not copy the SQL into `Solo-Code/supabase/migrations`**: files there run on production when merged. It was installed by hand with the owner's approval; to remove it: `drop schema mkt_preview cascade; drop role mkt_app, mkt_anon, mkt_user, mkt_service;`
- **Files are off** for now (`src/market/sells.js`): the shop opens with works that go in a parcel. Nothing was taken out; `true` brings files back in the shop, the form, the rules, the samples and the server.

**Mock works**: the owner's "Add mock works" (Preview tools) puts 48 made-up works from 8 shops in the shop, every kind (`api/_market/mock.js`). Titles start with [BOT-TEST]; the shops count as testers, so nothing reaches LINE or a mailbox. "Clear everything" takes them out.

## Stock

- `edition_total - sold - reserved` is what can be sold now, everywhere. `edition_size` is the promise on the certificate, `away` the part of `sold` that went without us. An artist takes copies out (`stock_out`), puts a mistake back (`stock_undo`) or counts again (`stock_set`); `stock_log` shows every change beside our own orders.
- A number (`certificates.edition_no`, `stock_moves.numbers`) belongs to one copy for good: it is free again only when that copy came back.

## Categories and details

`src/market/specs.ts` lists every category and what it asks, `sql/011_specs.sql` keeps the answers (`listings.category`, `specs`, `photos`). Answers are stored in English and read with Thai beside them. Once a copy is sold an answer stays; blanks can still be filled in.

## Autopilot (one person runs the shop)

- Triggers in `002_autopilot.sql` write jobs to `outbox`. The edge function `market-bot` (`Solo-Code/supabase/functions`) sends them: LINE cards to the admin group, receipts by mail. The database wakes it at once (`platform.bot_url`); pg_cron calls it every ten minutes for what the calendar brings.
- LINE: a withdrawal, refund, new shop or problem gets a card. From 09:00 one list a day until everything is done. Monday: the week. The 1st: the month. Tax: 80 % and 100 % of ฿1.8 million, ภ.ง.ด.94, ภ.ง.ด.90. Words to type: งานค้าง, รายงาน, ภาษี.
- A bank slip sent to the group is read by Google Gemini, then closed by `slip_in()` only if amount, reference and receiver fit exactly one open job; otherwise the bot asks. A reading is not proof from the bank: the slip comes from our own group. Each reference counts once.
- `documents`: receipt (RC), commission receipt (FE), transfer note (PO), refund note (RF), monthly statement (ST). Mailed and shown in the buyer's order, the artist's wallet and `/market/admin/receipts`. In the preview every mail goes to `platform.mail_to`.
- `line-admin-webhook` hands over only buttons starting `mkt|`, pictures and those words, only from our own group. To switch the bot off: unschedule the cron job `market-bot` and empty `platform.bot_url`.

## Who goes where

`/market` shop, open to everyone; a guest's cart stays in the browser (`cart.ts`) and moves to the account at log-in, which paying asks for · `/market/my` My Shopping · `/market/my-store` My Store: application with KYC, then our approval, then the tools · `/market/admin` ours. The area has its own header and phone tab bar (`MarketPage.tsx`); My Studio on the main site stays for posting works.
Tracking: the artist picks the carrier, types the number and adds a packing photo; the buyer copies the number into the carrier's own page. Nothing asks the carriers yet, so "Delivered" comes from us or the buyer's "It arrived".

## Phone, tablet and computer

Three layouts from one set of pages: `market.css` (phones, and computers from 1000 px) and `market-tablet.css` (wider than 600 px and used by touch, at any size). Phones: bottom bar, a strip of tabs, stacked cards. Computers follow the main site's profile and chat pages: a left column with the person, main action and sections (`Side`), filters beside the works, orders and works as tables, list + conversation + orders in Messages, the work form as one long page with its sections listed on the left (on phones the sections are rows that open one at a time), notifications under the bell. Tablets keep the phone's bottom bar, centred, at both turns of the screen, like the main site. Upright: three works a row, filters in a sheet, name and main button above a strip of tabs. On its side: filters beside four works a row, everything on one heading line, Messages in three panes.
Paying (`pay.tsx`, `pay.css`): a popup over the cart, one column on phones and two from 680 px. "Save QR" draws the QR with amount, payee and time as a picture, for the share sheet on phones and a download on computers. Without Stripe the code is a sentence no bank can pay. Check it with `node market/pay.cjs <url> [phone|ipad|wide|pc]` against `fake-stripe.mjs`.

## Chat and the main site

One conversation per buyer and shop (`chat.tsx`, tables in `004_chat_links.sql`). A shop can write only to people who wrote first or bought. Our team can read a conversation only when one of its orders was reported. On samecor.com it should become a room of the site's own Chat.
Messages in another language are translated for the reader (`007_translate.sql`): the page asks with `translate_ask`, the row wakes `market-bot`, Google Gemini answers and the text is kept, once per message and language. 200 a day per person, 2,000 in all. The reader can see the original or turn it off. The privacy policy must name this before samecor.com gets it, and the Google key must be on a paid plan (free plans may use what is sent).
A listing may name its post (`listings.post`) and a shop its profile (`shops.profile`); then the post shows "Buy this work", the owner's own post "Sell this work", and the profile "Shop" (`site.tsx`, loaded only when `MARKET_ON`). `api/_market/samecor.js` asks the main site (public key, read only) whether the profile exists and the post is that profile's; saving fails otherwise. That the profile is the applicant's own is still ours to check when we review the application.

## The front page

Phones and tablets: categories under the header, slides, then the works; search and filters are icons in the header (`home.tsx`). `find.tsx` holds what is picked and the search: exact words first, else the closest names, two letters at a time so Thai and small typing mistakes work. Our team fills the slides in Back office › Slides (`slides.tsx`, `sql/017_slides.sql`), 8 at most. "Clear everything" leaves them.

## Likes, sharing, follows

`social.tsx`, tables in `006_social.sql`. A like saves the work in My Shopping › Likes and tells the buyer when its price drops; who liked is private, only the count shows. Following a shop: told about new works (once a day per shop at most) and when it opens again. Following the artist is about the person: on samecor.com that must be the site's own follow; the preview keeps a stand-in table, so nobody real is followed. Sharing uses the site's own share panel.
"Arrives" before paying = the shop's ship-by day (from the rules) + 1 to 3 days on the road. Those days are our estimate, not a carrier's.

## Notices, language, explanations

- Every notice has a kind in `notice_kinds` (`005_care.sql`): topic, push or mail or both, where it leads, and its words in Thai and English. People switch topics off in Notifications (buyers) and Settings (artists); money and account can't be switched off. A message goes out by mail only when it stays unread for a day.
- Push in the preview: `usePush` shows new notices through the site's `public/sw.js` while the site is open. On samecor.com they belong in the site's own push, which also works when it is closed. Mail: `noticeMail` in `_shared/market-mail.ts`, sent by `market-bot`.
- Headings and buttons are English. Small explanations follow the site's language through `tx(thai, english)` in `words.ts`; the button in the header switches.
- Long explanations live behind the "i" buttons: `guide.tsx`, one drawing and a few lines per topic. When a rule in the SQL changes, change its topic too.

## Returns, refunds, offers

A buyer reports a problem with photos; the artist answers, refunds, or asks for the work back with a return address. The buyer enters the parcel number and the refund starts when the artist has the work. Our team decides when they don't agree, within five business days; after that both sides and we are told it is late. A refund waits for the buyer's bank account, then shows in `/market/admin` to transfer. That the shop pays the return postage when the work is faulty is a draft rule.
In a chat the shop can send an offer (price, shipping, what it is); only that buyer can put it in the cart, and it takes the place of the usual price there. Shipping must be filled in (0 = free).
Part of the money (`008_part_refund.sql`): a damaged work the buyer keeps (10, 30 or 50 % of its price, three photos), or pieces that didn't come (their price and what they added to the shipping). The artist has 3 days: agree, change the level once, ask for the work back, send the missing piece, or let our team decide. Silence pays claims up to 30 % and ฿1,000 by itself, a buyer's first in 90 days; the rest goes to our team. We give back our fee on what is refunded.

## Paying: PromptPay, cards, codes

`bill_quote()` works out every bill and `checkout_pay()` refuses a total that differs from it. PromptPay's fee is on the bill and taken off again: we pay it. A card's fee is added, less what PromptPay would have cost us. Artists get the same either way and can switch cards off. A shipping code takes a set amount off the shipping; we pay it, never the artist, once per buyer. The rates are in `settings` (`qr_bps`, `card_bps`, `card_fixed_satang`, `fee_vat_bps`) and came from public search results: check them against Stripe's own, foreign cards cost more, and ask Stripe whether adding a card fee is allowed before real money.

The payment popup (`sql/022_pay_popup.sql`; until it is installed the way to pay is chosen at checkout and can't be changed after):

- One address per payment, `/market/pay/<checkout>`. Closing it cancels nothing: the cart says Payment waiting. A refresh finds the same QR, and the time comes from our server.
- One way to pay is open at a time. Changing between QR and card closes the old one at Stripe first (`shut()` in `stripe.js`), then `checkout_switch()` opens the next `turn`. A QR that arrives late for an old turn is refused by `checkout_intent()` and closed.
- Cancelling, starting again and paying for a new cart ask Stripe first. Paid already? That payment is shown. No answer from Stripe? Nothing changes and the popup says Still checking.
- Money on top of a payment (`overpaid`): a second payment for the same bill is owed to its buyer at once; money Stripe reports without a payment (the same QR scanned twice) goes to our team, who say whose it is under To do › Paid twice. It goes back by transfer.
- Part of a card order refunded gives back its share of the card fee too (`orders.back_fee_satang`), out of our side.
- **Cards with the added fee are for test money only** (`card_guard`), until Stripe says in writing that we may: its card terms, 3(e), forbid it unless the law and the card networks allow it.

Either side can report a conversation; our team can read it until it is closed with a sentence about what was done, which the reporter gets. Our team can stop an unshipped or lost order and refund it (`order_stop`).

## Settings of samecor-market-preview

`VITE_MARKET_PREVIEW=true`, `VITE_REDESIGN=true`, `VITE_SITE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `MARKET_DATABASE_URL` (login `mkt_app`), `STRIPE_SANDBOX_API_KEY` (`sk_test_…`, the owner enters it; without it payments are simulated, a live key is ignored).

## The page of a shop, deals and the + in a chat

All in `sql/023_shop_front.sql`; until it is installed these parts stay hidden or plain (`LATER`).

- `storefront.tsx`: a cover (or the newest works), rows that fill themselves (Picks = pinned works, Hot deals, New, Best sellers) and up to 12 categories the artist makes. `?in=` opens one part, so every part can be shared. Under 7 works there are no rows, with one or two works no tabs for them either.
- A deal lowers `listings.price_satang` itself, so cart, checkout, refunds and receipts need to know nothing. `deals.was` keeps the old price of the work and each option; `tick()` gives it back at the end of the last day in Bangkok. Not after a price went up in the last 7 days, 7 days between deals, 31 days at most, never under ฿20; the price can't be edited meanwhile.
- `send.tsx`: everything sent besides words, as `messages.card`. Works and coupons show as they are today. A post is looked up by our server on the main site, never taken from the browser.
- `shop_look.hello` answers a buyer's first message of the day; only the shop can read it and its ready replies (`my_replies()`).
- `calm()` in `api/market.js` slows a script down to 40 changes in 10 seconds for each person and server. It is no wall: samecor.com needs one in front.

## Before samecor.com

Check that a shop's profile is the signed-in person's own · replace the stand-in artist follow with the site's own · title and picture in the preview of shared work and shop links · take the acting person from the signed-in session instead of the role switcher and the made-up log-in · KYC pictures in private storage, deleted on time · carrier status from a tracking service, so delivery (and the 7 days) starts by itself · Stripe webhook (`payment_succeeded()` is ready for it) · real picture and file uploads · written answers from a lawyer, the Bank of Thailand and Stripe about holding artists' money · 中文 words · bank account numbers encrypted (now plain text that only our own role can read) · Stripe's answer about the card fee · card disputes (chargebacks) · receipts to each person's own mail · tax invoices once VAT-registered · slips checked with the bank or a slip service · an accountant's word that only the commission is our income · ETDA's digital platform notice · then the flag.

## Rules in the SQL (table `settings`)

One payment, one order per artist (files apart) · 30 min to pay · ship in 5 business days · a parcel nobody spoke about counts as delivered after 10 days · received by itself 7 days after delivery, then 3 days to report · Thai addresses only, changeable until it ships · title, picture, size, medium and AI use locked while someone pays and once a copy is sold; the price once all are sold · our fee on works (see "Our fee"), none on shipping · shipping per piece: in one parcel the dearest piece pays its full price, the others their extra-piece price · photo and insurance above ฿1,000 · withdraw from ฿500, only money Stripe has cleared, transferred within 3 days · 72 h pause after a bank change · vacation: 24 h ahead, 30 days a time, 60 a year.

## Our fee

`sql/024_first_free.sql`: nothing on a shop's first ฿100,000 of works in the 365 days after its first sale (`settings.free_satang`, `settings.free_days`; null = it never ends), then the row of `fee_rates` that holds on the day: 3 % in 2027, 5 % in 2028, 7 % in 2029, 10 % from 2030. Change the numbers there, not in code; an order keeps the fee it was made with. Refunded orders don't count. The days count from the first paid order that wasn't refunded (`free_until()`), and `fee_tick()` tells the artist 30 and 7 days before the end. We pay PromptPay's fee; by card the buyer pays all of it (`orders.help_satang` is 0). The pages read `fee_now()` (`src/market/fee.tsx`), and count 10 % of everything while the file is not installed.

## Try it on this computer

```
npx vitest run src/market                  # rules, money, permissions
PGPORT=54329 market/race.sh                # simultaneous buyers, on a throwaway Postgres
npx vite preview --host 127.0.0.1 --port 4179                      # a build made with the settings above
node market/fake-stripe.mjs                                        # optional, with STRIPE_FAKE_URL=http://127.0.0.1:8790
VITE_MARKET_PREVIEW=true MARKET_DATABASE_URL=… node market/local.mjs
node market/flow.cjs http://localhost:8788 [folder] [--phone | --tablet | --tablet-wide] [--stripe]   # every role, by clicking, from the home page
node market/tools.cjs http://localhost:8788 [folder] [--phone | --tablet | --tablet-wide]   # the wall and other places, notify me, gifts, filters and sets, numbers, shop codes, text on a work
node tests/bot-simulation/run.cjs http://127.0.0.1:8788 <folder> [bot ids]   # 20 made-up people + a crawl, 200 events; several addresses, comma between them, run side by side. Clears that copy. Writes results.json and a picture of everything odd
```

## Addresses and labels
`sql/012_addresses.sql`: up to 3 saved addresses per person and side (`buyer` = where parcels go, `shop` = the sender). The database counts them, not the page. Only the owner can read them. An order copies the address, so changing a saved one never moves a parcel. A shop's main address is also its return address.
`src/market/label.tsx` draws the label once, as a picture at 300 dpi (100 × 150 mm). The same picture is shown, printed (sticker or A4) and saved, so it looks the same on every device.

## Options

A work can have up to two headings (Size, Paper) and 50 combinations. Each combination is a listing of its own (`variant_of`, `pick`), so stock, cart, refunds and certificates work per option; the work itself is what the shop shows and can't be put in a cart. The form is `src/market/listing.tsx`, its rules `src/market/options.ts` and `sql/015_options.sql`.

## Who gets in

The preview is not behind Vercel's login: `api/_market/pass.js` is the door. On Vercel it needs two secrets, otherwise the API answers 404.

- `MARKET_OWNER_KEY` (20+ characters): `/market?key=…` opens every role, the clock and clearing. A new one ends every pass.
- `MARKET_TRY_KEY` (12+): `/market?try=…` is the link for testers. They give a nickname and get a buyer and an open shop of their own (`tester_add`, `seedTester`). They can't be anybody else, move the clock or clear. A new one stops new testers only.

Nothing that involves a tester goes to LINE or a mailbox (`of_tester`). Shops they apply for and withdrawals are approved at once. Pictures of ID cards and bank numbers are replaced by samples.

The trial app (home screen) has its own name, icon and manifest: `marketTrialApp` in `vite.config.ts`, `manifest` in `api/market.js`.

After the review of 30 Dec 2026 (`sql/018_after_review.sql`): bills above ฿130,000 work, shipping is ฿50,000 at most, and a buyer can report only some of an order's pieces (`dispute_open_pieces`; until it is installed the report is about the whole order). Settings are behind the gear in the header (`settings.tsx`), certificates are under Orders, stock is inside Works, and Back office › Money holds the books, codes, tax and receipts. My Store shows a presentation until somebody applies (`sell.tsx`). Conversations look like the main site's chat (`chat.css`) and stay the marketplace's own.

## Deciding, and the artist's tools

All in `sql/019_decide_and_tools.sql`. Until it is installed these parts stay hidden and the rest works as before (`LATER` in `api/_market/queries.js`).

- **See it in place** (`place.tsx`): every parcel with a width and height, at its real size in a drawn room in centimetres. `placeOf` picks the place by kind: wall, table or shelf, floor, laptop/bottle/phone (several stickers), bag, rail, stand. Or on a photo of the buyer's own, which never leaves the page; "Real size" draws a line over something known and sets the photo's scale.
  - The picture is the cover with its background taken away (`cutout.ts`, U²-Netp through onnxruntime in the browser, 15 MB once, loaded on the first try). Flat works with four corners are turned level; sticker sheets come apart. The artist can give up to three pictures of their own (`extras.views`) or switch it off (`extras.place_off`), SQL 021.
  - Before a cut is trusted: on one plain colour a flood from the edge checks the model (and stands in when it can't load); a picture with the work's own shape stays whole; a picture that is see-through already is used as it is. Sheets of stickers are taken apart from the original, not from the cut. Pictures are never stretched (`asListed`), and a size that is only about right says so (`rough`).
  - The sizes in the dialog are the options of the work (`onSize`, `buy(size)` in `buyer.tsx`): what is in view is what goes in the cart.
  - While it loads the cover stands in. A file that stops coming for 20 s is given up, with "Try again"; `withoutChunkReload` keeps the page from loading itself again.
- **Notify me** (`waits`): one notice when a work can be bought again, then the wait ends. Whoever pays first has it.
- **Gift** (`orders.gift`): a message the artist prints as a card, and a request to leave prices out of the box.
- **Finding** (`find.tsx`): size, colour, shape, room and sets. Colours are read from the picture in the browser (`colours.ts`), and the artist can change them. Sets are made in Back office › Slides. Nothing is added to the front page.
- **Numbers** (`numbers.tsx`): views, likes, carts, sales and waits per work. A view counts once per visitor, work and day, and keeps no name.
- **Shop codes** (`deals.tsx`): 5–70 %, paid by the artist: the price itself goes down, so our fee and refunds count from what was paid. One code per shop and order, next to one of our shipping codes. A code for people who liked a work can be sent once a week per work, and the artist sees how many got it, never who.
- **Shop coupons** (`sql/020_coupons.sql`): a percentage (with a most), an amount from a total (at most 70 % of it), or the shipping, all or a part. A buyer collects them (`kept_codes`); one for the works and one for the shipping of each shop work together (`cart_codes.slot`), next to one of our codes. The artist pays both. `orders.shipping_satang` is what is left to pay, `ship_sale_satang` what the coupon took off. Until 020 is installed every coupon is a percentage.
- **Text on a work** (`extras.ask`): the artist names the field, the buyer fills it in. Such a piece can't be returned for a change of mind.
