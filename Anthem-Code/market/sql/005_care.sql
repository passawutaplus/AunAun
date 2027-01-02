-- Care: what people are told and how, returns and proof, and the rules bots found missing. Runs after 004_chat_links.sql.
set search_path = mkt_preview;

-- ---------------------------------------------------------------- pictures
/* A small photo kept as text (the preview has no file storage), or one of the site's own sample pictures. */
create function photo_ok(p text) returns boolean language sql immutable as
$$ select p = '' or (length(p) < 600000 and p ~ '^(data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+|/images/market/[a-z0-9-]+\.webp)$') $$;
create function photos_ok(p text[]) returns boolean language sql immutable as
$$ select cardinality(p) <= 3 and coalesce((select bool_and(x is not null and x <> '' and mkt_preview.photo_ok(x)) from unnest(p) x), true) $$;

-- ---------------------------------------------------------------- new columns
alter table people add column lang text not null default 'th' check (lang in ('th', 'en'));
alter table shop_private
  add column account_no text not null default '' check (account_no ~ '^([0-9]{10,15})?$'),
  add column return_address text not null default '';
/* Who the artist is. Only they and our team can read it. */
create table kyc (
  shop_id uuid primary key references shops,
  legal_name text not null,
  card text not null check (card <> '' and photo_ok(card)),
  face text not null check (face <> '' and photo_ok(face)),
  at timestamptz not null
);
create unique index shops_name on shops (lower(regexp_replace(name, '[^[:alnum:]ก-๙]', '', 'g'))) where status <> 'invited';
create unique index shops_profile on shops (lower(profile)) where profile <> '';
alter table payouts add column account_no text not null default '', add column account_name text not null default '';
alter table refunds add column to_bank text not null default '', add column to_name text not null default '',
  add column to_account text not null default '' check (to_account ~ '^([0-9]{10,15})?$');
alter table disputes
  add column photos text[] not null default '{}' check (photos_ok(photos)),
  add column shop_photos text[] not null default '{}' check (photos_ok(shop_photos)),
  add column return_state text not null default '' check (return_state in ('', 'asked', 'sent', 'back')),
  add column return_address text not null default '',
  add column return_carrier text not null default '',
  add column return_tracking text not null default '';
alter table messages drop constraint messages_body_check, add column photo text not null default '' check (photo_ok(photo)),
  add constraint messages_body_check check (length(body) <= 1000 and (body <> '' or photo <> ''));
-- A price made for one person (a frame, a bigger print): only they see it and can buy it.
alter table listings add column for_buyer uuid references people;
-- offer_of: the work an offer is about. Selling the offer takes a copy of that work.
alter table listings add column offer_of uuid references listings;
grant select (for_buyer, offer_of) on listings to mkt_anon, mkt_user;
-- What either side adds after the first report and answer: [{by, text, photos, at}].
alter table disputes add column more jsonb not null default '[]';
alter table refunds add column due_at timestamptz;
-- A new address for one order, given before it ships.
alter table orders add column ship jsonb;
create table chat_reports (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references people,
  shop_id uuid not null references shops,
  by_id uuid not null references people,
  note text not null,
  at timestamptz not null,
  closed_at timestamptz
);
create unique index chat_reports_open on chat_reports (buyer_id, shop_id) where closed_at is null;
drop policy r on listings;
create policy r on listings for select using (shop_id = uid() or is_admin()
  or (status = 'active' and (for_buyer is null or for_buyer = uid()) and exists (select 1 from shops s where s.id = shop_id and s.status = 'approved')));

-- ---------------------------------------------------------------- notices: the words, in one place
-- push = to the phone, mail = by e-mail as well. topic: people may switch off orders, chat and tips; money and account always arrive.
-- {no} order, {works} its works, {total} paid, {net} the artist's share, {ship_by} {auto} {guard} {clears} dates, {reason} why it closed, {track} parcel, {text} the caller's words.
create table notice_kinds (
  kind text primary key,
  topic text not null check (topic in ('orders', 'chat', 'money', 'account', 'tips')),
  push boolean not null, mail boolean not null, path text not null,
  title text not null, body text not null, title_en text not null, body_en text not null
);
insert into notice_kinds values
  -- buyer
  ('payment.ok', 'orders', true, false, '', 'จ่ายเงินสำเร็จ', '{works} · {no} ศิลปินจะส่งภายใน {ship_by}', 'Payment received', '{works} · {no}. The artist ships by {ship_by}'),
  ('payment.ok:file', 'orders', true, false, '', 'จ่ายเงินสำเร็จ', '{works} · {no} ดาวน์โหลดไฟล์ได้เลย', 'Payment received', '{works} · {no}. Your files are ready to download'),
  ('payment.expired', 'orders', true, false, '/market/cart', 'QR หมดเวลาแล้ว', 'ยังไม่มีเงินเข้า ถ้ายังอยากได้ ขอ QR ใหม่จากตะกร้า อย่าสแกนรูปเก่า', 'The QR has run out', 'No payment came in. Still want it? Get a new QR from your cart, don''t scan the old one'),
  ('cart.sold', 'tips', true, false, '/market/cart', 'งานในตะกร้าขายไปแล้ว', '{text} มีคนซื้อไปก่อน', 'A work in your cart was sold', '{text}. Somebody else was faster'),
  ('order.preparing', 'orders', true, false, '', 'ศิลปินกำลังเตรียมของ', '{works} · {no} จะส่งภายใน {ship_by}', 'The artist is preparing your order', '{works} · {no}. Ships by {ship_by}'),
  ('order.vacation', 'orders', true, false, '', '{shop} พักร้อน {away}', '{no} ยังส่งตามกำหนดเดิม ภายใน {ship_by}', '{shop} is on vacation {away}', '{no} still ships by {ship_by}'),
  ('order.late', 'orders', true, true, '', 'ศิลปินส่งไม่ทันกำหนด', '{works} · {no} ครบกำหนด {ship_by} แล้ว รอต่อหรือยกเลิกรับเงินคืนเต็มจำนวนได้', 'Your order is late', '{works} · {no} was due {ship_by}. Keep waiting, or cancel for a full refund'),
  ('shipping.sent', 'orders', true, true, '', 'ของออกเดินทางแล้ว', '{works} · {track}', 'Your order is on its way', '{works} · {track}'),
  ('shipping.fixed', 'orders', true, false, '', 'เลขพัสดุเปลี่ยนแล้ว', '{no} ใช้เลขใหม่ {track}', 'New tracking number', '{no}. Use the new number {track}'),
  ('shipping.ask', 'tips', true, false, '', 'ของถึงหรือยัง', '{works} ถ้าได้ของแล้ว ตรวจให้เรียบร้อยแล้วกด Confirm received', 'Has it arrived?', '{works}. If you have it, check it and press Confirm received'),
  ('shipping.assumed', 'orders', true, true, '', 'ส่งไป 10 วันแล้ว ได้ของหรือยัง', '{works} · {no} ยังไม่ได้ของ แจ้งก่อน {auto} ถ้าไม่แจ้ง ระบบรับให้เอง', 'Shipped 10 days ago. Do you have it?', '{works} · {no}. Not there yet? Report it before {auto}, or we confirm it for you'),
  ('order.vacation_off', 'orders', true, false, '', '{shop} ไม่พักร้อนแล้ว', '{no} ส่งตามกำหนดเดิม ภายใน {ship_by}', '{shop} is not going away after all', '{no} still ships by {ship_by}'),
  ('cart.vacation', 'tips', true, false, '/market/cart', 'ร้านในตะกร้าจะพักร้อน', '{text} ซื้อก่อนนั้นยังส่งตามกำหนด', 'A shop in your cart is going on vacation', '{text}. Orders before it still ship on time'),
  ('order.stopped', 'orders', true, true, '', 'ทีมงานยกเลิกออเดอร์', '{works} · {no} เหตุผล: {text}', 'Our team cancelled an order', '{works} · {no}. Why: {text}'),
  ('shipping.delivered', 'orders', true, true, '', 'ของถึงแล้ว ตรวจแล้วกดรับ', '{works} · {no} ถ้าไม่กด ระบบรับให้เอง {auto}', 'Delivered. Check it, then confirm', '{works} · {no}. We confirm for you on {auto} if you don''t'),
  ('order.receive_soon', 'orders', true, true, '', 'อีก 2 วันระบบจะกดรับให้', '{works} · {no} มีปัญหา แจ้งก่อน {auto}', 'We confirm for you in 2 days', '{works} · {no}. Something wrong? Report it before {auto}'),
  ('order.auto_received', 'orders', true, true, '', 'ระบบกดรับของให้แล้ว', '{no} มีปัญหายังแจ้งได้ถึง {guard}', 'We confirmed your order for you', '{no}. You can still report a problem until {guard}'),
  ('order.guard_soon', 'tips', true, false, '', 'พรุ่งนี้ปิดรับแจ้งปัญหา', '{works} · {no} แจ้งได้ถึง {guard}', 'Last day to report a problem', '{works} · {no}. Open until {guard}'),
  ('order.completed', 'orders', true, false, '', 'ออเดอร์เสร็จสมบูรณ์', '{works} ใบรับรองใช้ได้แล้ว เล่าให้คนอื่นฟังหน่อยว่าเป็นยังไง', 'Order complete', '{works}. Your certificate is valid now. Tell others how you like it'),
  ('refund.started', 'money', true, true, '', 'กำลังคืนเงิน {total}', '{no} {reason} เราโอนเข้าบัญชีเดิมของคุณภายใน {due} เปลี่ยนบัญชีได้ในออเดอร์', 'We are refunding {total}', '{no} {reason} It goes to the account you used before, by {due}. You can change it in the order'),
  ('refund.started:need', 'money', true, true, '', 'ใส่บัญชีเพื่อรับเงินคืน {total}', '{no} {reason} เราโอนได้เมื่อมีเลขบัญชีของคุณ', 'Add your account to get {total} back', '{no} {reason} We can send it once we have your account number'),
  ('refund.late', 'money', true, true, '', 'เงินคืนของคุณช้ากว่ากำหนด', '{no} {total} เราขอโทษ กำลังเร่งโอนให้ ถามได้ที่ support@samecor.com', 'Your refund is late', '{no} {total}. We are sorry and are on it. Questions: support@samecor.com'),
  ('refund.need_account', 'money', true, true, '', 'ใส่บัญชีรับเงินคืน', '{no} เรารอเลขบัญชีเพื่อโอนคืน {total}', 'Where should your refund go?', '{no}. We need your account number to send back {total}'),
  ('refund.sent', 'money', true, false, '', 'คืนเงิน {total} แล้ว', '{no} เข้า {account} อ้างอิง {ref}', 'Refund sent: {total}', '{no}. To {account}, reference {ref}'),
  ('security.refund', 'account', true, true, '', 'บัญชีรับเงินคืนคือ {account}', '{no} {total} ถ้าไม่ใช่คุณ แก้ในออเดอร์หรือแจ้ง support@samecor.com ทันที', 'Your refund goes to {account}', '{no} {total}. Not you? Change it in the order or write to support@samecor.com now'),
  ('dispute.sent', 'orders', true, false, '', 'เราได้รับเรื่องแล้ว', '{no} เงินถูกพักไว้ ศิลปินจะตอบก่อน เราสรุปภายใน 5 วันทำการ', 'We have your report', '{no}. The money is on hold. The artist answers first, we decide within 5 business days'),
  ('dispute.reply', 'orders', true, true, '', 'ร้านตอบเรื่องที่คุณแจ้ง', '{no} {text}', 'The shop answered your report', '{no} {text}'),
  ('dispute.more', 'orders', true, true, '', 'มีข้อมูลเพิ่มในเรื่องที่แจ้ง', '{no} {text}', 'Something new in the report', '{no} {text}'),
  ('dispute.team', 'orders', true, true, '', 'ศิลปินยังไม่ตอบ ทีมงานรับเรื่องต่อแล้ว', '{no} เราสรุปภายใน {decide}', 'The artist has not answered. Our team takes over', '{no}. We decide by {decide}'),
  ('return.wait', 'orders', true, true, '', 'ส่งของคืนหรือยัง', '{no} ส่งแล้วใส่เลขพัสดุในออเดอร์ เงินคืนเริ่มเมื่อร้านได้ของ', 'Have you sent it back?', '{no}. Add the tracking number in the order. Your refund starts when the shop has it'),
  ('file.new', 'orders', true, true, '', 'ศิลปินใส่ไฟล์ใหม่แล้ว', '{no} ดาวน์โหลดใหม่แล้วบอกเราว่าใช้ได้ไหม', 'There is a new file', '{no}. Download it again and tell us whether it works'),
  ('return.asked', 'orders', true, true, '', 'ส่งของคืนได้เลย', '{no} ที่อยู่ส่งคืนอยู่ในออเดอร์ ส่งแล้วใส่เลขพัสดุ', 'You can send it back', '{no}. The address is in the order. Add the tracking number once sent'),
  ('dispute.result:buyer:refund', 'money', true, false, '', 'สรุปแล้ว คืนเงินเต็มจำนวน', '{no} คืน {total} เหตุผล: {text}', 'Decided: full refund', '{no}. You get {total} back. Why: {text}'),
  ('dispute.result:buyer:release', 'money', true, true, '', 'สรุปแล้ว ไม่คืนเงิน', '{no} เงินเป็นของศิลปิน เหตุผล: {text}', 'Decided: no refund', '{no}. The artist is paid. Why: {text}'),
  ('shop.open', 'tips', true, false, '/market/cart', 'ร้านเปิดแล้ว', '{text} กลับมาขายแล้ว งานในตะกร้าซื้อได้เลย', 'The shop is open again', '{text} is back. You can buy what is in your cart'),
  -- artist
  ('order.new', 'orders', true, true, '', 'ขายได้แล้ว มีออเดอร์ใหม่', '{works} · {no} ส่งภายใน {ship_by}', 'You made a sale', '{works} · {no}. Ship by {ship_by}'),
  ('order.new:file', 'orders', true, true, '', 'ขายไฟล์ได้แล้ว', '{works} · {no} ลูกค้าดาวน์โหลดเอง ไม่ต้องทำอะไร', 'You sold a file', '{works} · {no}. The buyer downloads it, nothing for you to do'),
  ('order.address', 'orders', true, true, '', 'ลูกค้าเปลี่ยนที่อยู่', '{no} ใช้ที่อยู่ใหม่ในออเดอร์', 'The buyer changed the address', '{no}. Use the new address in the order'),
  ('order.ship_soon', 'orders', true, true, '', 'พรุ่งนี้ครบกำหนดส่ง', '{works} · {no} ส่งภายใน {ship_by}', 'Ship by tomorrow', '{works} · {no} is due {ship_by}'),
  ('order.ship_today', 'orders', true, true, '', 'วันนี้ครบกำหนดส่ง', '{works} · {no} เลยวันนี้ลูกค้ายกเลิกได้', 'Ship it today', '{works} · {no}. After today the buyer may cancel'),
  ('order.auto_shop', 'orders', true, false, '', 'ระบบรับของแทนลูกค้าแล้ว', '{works} · {no} ลูกค้ายังแจ้งปัญหาได้ถึง {guard} แล้ว {net} เริ่มเข้ากระเป๋า', 'We confirmed it for the buyer', '{works} · {no}. They can still report a problem until {guard}, then {net} is on its way to you'),
  ('order.ship_late', 'orders', true, true, '', 'เลยกำหนดส่งแล้ว', '{works} · {no} ลูกค้ายกเลิกได้แล้ว รีบส่งหรือทักบอกลูกค้า', 'You are late to ship', '{works} · {no}. The buyer may cancel now. Ship it or write to them'),
  ('order.cancelled', 'orders', true, true, '', 'ลูกค้ายกเลิกออเดอร์', '{works} · {no} ไม่ต้องส่งแล้ว งานกลับไปขายให้แล้ว', 'The buyer cancelled', '{works} · {no}. Don''t ship it. The work is back on sale'),
  ('shipping.arrived', 'orders', true, false, '', 'ของถึงลูกค้าแล้ว', '{works} · {no} รอลูกค้าตรวจ ไม่เกิน {auto}', 'Delivered to the buyer', '{works} · {no}. They check it until {auto} at the latest'),
  ('wallet.clearing', 'money', true, false, '/market/my-store/wallet', 'ลูกค้ารับของแล้ว', '{no} {net} จะเข้ากระเป๋าหลัง Stripe เคลียร์ {clears}', 'The buyer has it', '{no} {net} reaches your wallet when Stripe clears it, {clears}'),
  ('wallet.in', 'money', true, false, '/market/my-store/wallet', 'เงินเข้ากระเป๋า {net}', '{works} · {no} ถอนได้เลย', '{net} is in your wallet', '{works} · {no}. You can withdraw it now'),
  ('wallet.in:small', 'money', true, false, '/market/my-store/wallet', 'เงินเข้ากระเป๋า {net}', '{works} · {no} ถอนได้เมื่อยอดครบ {min}', '{net} is in your wallet', '{works} · {no}. You can withdraw once you have {min}'),
  ('payout.late', 'money', true, true, '/market/my-store/wallet', 'เราโอนช้ากว่ากำหนด', '{text} เราขอโทษ กำลังเร่งโอนให้', 'Your transfer is late', '{text}. We are sorry and are on it'),
  ('payout.asked', 'money', true, false, '/market/my-store/wallet', 'รับคำขอถอนแล้ว', '{text}', 'Withdrawal on its way', '{text}'),
  ('payout.result:paid', 'money', true, false, '/market/my-store/wallet', 'โอนเงินให้คุณแล้ว', '{text}', 'We sent your money', '{text}'),
  ('payout.result:back', 'money', true, true, '/market/my-store/wallet', 'ถอนไม่ผ่าน เงินกลับเข้ากระเป๋า', '{text}', 'Withdrawal returned to your wallet', '{text}'),
  ('wallet.bank_ready', 'money', true, false, '/market/my-store/wallet', 'ถอนเงินได้แล้ว', 'ครบ 72 ชม. หลังเปลี่ยนบัญชี', 'You can withdraw again', '72 hours have passed since you changed your account'),
  ('security.bank', 'account', true, true, '/market/my-store/settings', 'เปลี่ยนบัญชีรับเงินแล้ว', 'ถอนเงินได้อีกครั้งใน 72 ชม. ถ้าไม่ใช่คุณ แจ้ง support@samecor.com ทันที', 'Your bank account was changed', 'You can withdraw again in 72 hours. If this wasn''t you, write to support@samecor.com now'),
  ('security.shop:off', 'account', true, true, '/market/my-store', 'ร้านถูกพักการขาย', '{text} ออเดอร์ที่ขายแล้วยังต้องส่ง การถอนเงินหยุดไว้ก่อน ติดต่อ support@samecor.com', 'Your shop is paused', '{text} Please still ship what you sold. Withdrawals are on hold. Write to support@samecor.com'),
  ('security.shop:on', 'account', true, true, '/market/my-store', 'ร้านกลับมาขายได้แล้ว', 'ลูกค้าเห็นงานของคุณอีกครั้ง', 'Your shop is open again', 'Buyers can see your works again'),
  ('dispute.opened', 'orders', true, true, '', 'ลูกค้าแจ้งปัญหา', '{works} · {no} เงินถูกพักไว้ เปิดดูรูปแล้วตอบลูกค้า', 'A buyer reported a problem', '{works} · {no}. The money is on hold. See their photos and answer'),
  ('dispute.wait', 'orders', true, true, '', 'ลูกค้ารอคำตอบ', '{works} · {no} ตอบภายใน {answer} ไม่งั้นทีมงานสรุปให้', 'The buyer waits for your answer', '{works} · {no}. Answer by {answer}, or our team decides without it'),
  ('return.wait_shop', 'orders', true, true, '', 'ได้ของคืนหรือยัง', '{no} ได้แล้วกด I have it back เพื่อคืนเงินลูกค้า', 'Do you have it back?', '{no}. Press I have it back so the buyer gets the refund'),
  ('work.paused', 'account', true, true, '/market/my-store/works', 'หยุดขายไฟล์ไว้ก่อน', '{text} คืนเงินเพราะไฟล์มีปัญหา ใส่ไฟล์ใหม่แล้วเปิดขายได้', 'We paused a file', '{text}. It was refunded because the file did not work. Add a new file, then show it again'),
  ('return.sent', 'orders', true, true, '', 'ลูกค้าส่งของคืนแล้ว', '{no} {text} ได้ของแล้วกดยืนยัน', 'The buyer sent it back', '{no} {text} Confirm when you have it'),
  ('dispute.result:shop:refund_returned', 'money', true, true, '', 'สรุปแล้ว คืนเงินให้ลูกค้า', '{no} งานกลับไปขายให้แล้ว เหตุผล: {text}', 'Decided: refund to the buyer', '{no}. The work is back on sale. Why: {text}'),
  ('dispute.result:shop:refund_kept', 'money', true, true, '', 'สรุปแล้ว คืนเงินให้ลูกค้า', '{no} งานไม่กลับไปขาย เหตุผล: {text}', 'Decided: refund to the buyer', '{no}. The work does not go back on sale. Why: {text}'),
  ('dispute.result:shop:release', 'money', true, true, '', 'สรุปแล้ว เงินเป็นของคุณ', '{no} {net} เหตุผล: {text}', 'Decided: you are paid', '{no} {net} Why: {text}'),
  ('review.new', 'tips', true, false, '', 'มีรีวิวใหม่', '{text}', 'New review', '{text}'),
  ('work.sold_out', 'tips', true, false, '/market/my-store/works', 'ขายครบทุกใบแล้ว', '{text}', 'Sold out', '{text}'),
  ('kyc.sent', 'account', true, false, '/market/my-store', 'ได้รับใบสมัครแล้ว', 'เราตรวจภายใน 2 วันทำการ แล้วแจ้งผลที่นี่', 'We have your application', 'We check it within 2 business days and tell you here'),
  ('kyc.result:approved', 'account', true, true, '/market/my-store', 'ร้านของคุณเปิดแล้ว', 'เริ่มลงผลงานขายได้เลย', 'Your shop is open', 'You can put your works on sale now'),
  ('kyc.result:returned', 'account', true, true, '/market/my-store', 'ใบสมัครต้องแก้นิดหน่อย', '{text}', 'Your application needs a fix', '{text}'),
  ('vacation.start', 'tips', true, false, '/market/my-store/settings', 'ร้านเริ่มพักร้อนแล้ว', 'งานยังโชว์อยู่ แต่ซื้อไม่ได้', 'Your vacation has started', 'Your works still show, but nobody can buy them'),
  ('order.vacation_end', 'tips', true, false, '/market/my-store/settings', 'ร้านจะเปิดเอง {text}', 'พักร้อนใกล้ครบ อยากเปิดก่อนกด Open now', 'Your shop opens again on {text}', 'Your vacation ends soon. Press Open now to open earlier'),
  ('vacation.end', 'tips', true, false, '/market/my-store', 'ร้านเปิดแล้ว', 'พักร้อนครบกำหนด ลูกค้าซื้องานได้แล้ว', 'Your shop is open again', 'Your vacation is over. Buyers can buy again'),
  ('listing.removed', 'account', true, true, '/market/my-store/works', 'ผลงานถูกนำออก', '{text}', 'A work was taken down', '{text}'),
  -- both
  ('chat.shop', 'chat', true, false, '/market/my-store/messages', '{text}', '', '{text}', ''),
  ('chat.buyer', 'chat', true, false, '/market/my/messages', '{text}', '', '{text}', ''),
  ('chat.reported', 'account', true, false, '', 'เราได้รับเรื่องแล้ว', 'ทีมงานจะอ่านแชทกับ {text} แล้วแจ้งผลที่นี่', 'We have your report', 'Our team reads your chat with {text} and tells you here'),
  ('chat.report_done', 'account', true, false, '', 'เราดูเรื่องที่คุณรายงานแล้ว', '{text}', 'We looked into your report', '{text}'),
  ('dispute.late', 'orders', true, true, '', 'เราสรุปช้ากว่าที่บอกไว้', '{no} เราขอโทษ เงินยังถูกพักไว้ปลอดภัย', 'Our decision is late', '{no}. We are sorry. The money is still held safely'),
  -- our team
  ('dispute.overdue', 'orders', true, false, '', 'เรื่องนี้เลยกำหนดสรุปแล้ว', '{no} {works}', 'This decision is overdue', '{no} {works}'),
  ('refund.overdue', 'money', true, false, '', 'เงินคืนนี้เลยกำหนดโอน', '{no} {total}', 'This refund is overdue', '{no} {total}'),  ('chat.report', 'account', true, false, '/market/admin', 'มีคนรายงานแชท', '{text}', 'Somebody reported a chat', '{text}'),
  ('dispute.due', 'orders', true, false, '', 'ศิลปินไม่ตอบ ต้องสรุปแล้ว', '{no} สรุปภายใน {decide}', 'No answer from the artist. Please decide', '{no}. Decide by {decide}'),
  ('kyc.review', 'account', true, false, '/market/admin', 'มีร้านรอตรวจ', '{text}', 'A shop to review', '{text}'),
  ('payout.todo', 'money', true, false, '/market/admin', 'ศิลปินขอถอนเงิน', '{text}', 'An artist wants to withdraw', '{text}'),
  ('refund.todo', 'money', true, false, '', 'มีเงินต้องคืนลูกค้า', '{no} {total}', 'A refund to send', '{no} {total}'),
  ('payment.double', 'money', true, false, '/market/admin', 'ลูกค้าจ่ายซ้ำ ต้องตรวจ', '{text}', 'Somebody paid twice', '{text}');

alter table notices add column topic text not null default 'orders', add column title_en text not null default '', add column body_en text not null default '',
  add column push boolean not null default true, add column path text not null default '';
create table notice_prefs (
  user_id uuid primary key references people,
  push_off text[] not null default '{}' check (push_off <@ array['orders', 'chat', 'tips']),
  mail_off text[] not null default '{}' check (mail_off <@ array['orders', 'chat', 'tips'])
);

create function day_words(p timestamptz, p_lang text) returns text language sql immutable as $$
  select extract(day from d)::int || ' ' || case when p_lang = 'en' then to_char(d, 'FMMon')
    else (array['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'])[extract(month from d)::int] end
  from (select p at time zone 'Asia/Bangkok' d) x
$$;
/* The words of a notice with its {gaps} filled. */
create function fill_in(p text, v jsonb) returns text language plpgsql immutable as $$
declare k text; x text;
begin
  for k, x in select * from jsonb_each_text(v) loop p := replace(p, '{' || k || '}', coalesce(x, '')); end loop;
  return trim(regexp_replace(p, '\s+', ' ', 'g'));
end $$;

/* Why an order was closed, as a sentence. */
create function reason_words(p text, p_lang text) returns text language sql immutable as $$
  select case
    when p = 'ลูกค้ายกเลิก' then case p_lang when 'en' then 'The buyer cancelled.' else p end
    when p = 'ศิลปินส่งไม่ทันกำหนด' then case p_lang when 'en' then 'It was not shipped in time.' else p end
    when p = 'sold_out_after_late_payment' then case p_lang when 'en' then 'It was paid after the time was up and the work was sold.' else 'จ่ายหลังหมดเวลา และงานขายไปแล้ว' end
    when p = 'ศิลปินได้ของคืนแล้ว' then case p_lang when 'en' then 'The artist has the work back.' else p end
    when p = 'ศิลปินคืนเงินให้ ไม่ต้องส่งของกลับ' then case p_lang when 'en' then 'The artist refunds it, nothing to send back.' else p end
    when p like 'ศิลปินยกเลิก: %' and p_lang = 'en' then 'The artist cancelled: ' || substr(p, 15)
    when p like 'ทีมงานยกเลิก: %' and p_lang = 'en' then 'Our team cancelled: ' || substr(p, 15)
    else p end
$$;
/* Every notice goes through here. The words come from notice_kinds; a kind that isn't there keeps the caller's. */
create or replace function tell(p_user uuid, p_kind text, p_title text, p_body text, p_order uuid default null) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare k notice_kinds; o orders; v jsonb := jsonb_build_object('text', left(coalesce(p_body, ''), 300)); en jsonb; th jsonb; side text; variant text := ''; s settings; link text; n bigint;
  f notice_prefs; works text;
begin
  if p_order is not null then
    select * into o from orders where id = p_order;
    select * into s from settings;
    side := case when exists (select 1 from people where id = p_user and role = 'admin') then 'admin' when o.shop_id = p_user then 'shop' else 'buyer' end;
    select string_agg(title || case when qty > 1 then ' × ' || qty else '' end, ', ' order by title) into works from order_items where order_id = o.id;
    v := v || jsonb_build_object('no', o.no, 'works', left(works, 120), 'total', thb(o.total_satang), 'net', thb(o.net_satang), 'min', thb(s.min_payout_satang),
      'track', trim(o.carrier || ' ' || o.tracking), 'shop', (select name from shops where id = o.shop_id))
      || coalesce((select jsonb_build_object('account', trim(to_bank || ' ••' || right(to_account, 4)), 'ref', reference) from refunds where order_id = o.id), '{}');
  end if;
  -- Some kinds say something else depending on what happened.
  variant := case p_kind
    when 'payment.ok' then case when o.digital then 'file' end
    when 'refund.started' then (select case when to_account = '' then 'need' end from refunds where order_id = p_order)
    when 'wallet.in' then case when -balance('seller_available', p_user) < s.min_payout_satang then 'small' end
    when 'order.new' then case when o.digital then 'file' end
    when 'kyc.result' then (select case when status = 'approved' then 'approved' else 'returned' end from shops where id = p_user)
    when 'security.shop' then (select case when status = 'suspended' then 'off' else 'on' end from shops where id = p_user)
    when 'payout.result' then case when p_title like 'โอน%' then 'paid' else 'back' end
    when 'dispute.result' then side || ':' || (select case when side = 'buyer' and outcome like 'refund%' then 'refund' else outcome end from disputes where order_id = p_order)
  end;
  select * into k from notice_kinds where kind = p_kind || coalesce(':' || variant, '');
  if k.kind is null then
    insert into notices (user_id, kind, title, body, order_id, at) values (p_user, p_kind, p_title, p_body, p_order, clock());
    return;
  end if;
  with d(name, at) as (values ('ship_by', o.ship_by), ('auto', o.delivered_at + make_interval(days => s.auto_receive_days)), ('guard', o.guard_until),
    ('clears', (select clears_at from checkouts where id = o.checkout_id)), ('due', (select due_at from refunds where order_id = o.id)),
    ('answer', (select business_days_after(opened_at, 2) from disputes where order_id = o.id)), ('decide', (select business_days_after(opened_at, 5) from disputes where order_id = o.id)))
  select v || jsonb_object_agg(name, coalesce(day_words(at, 'th'), '')), v || jsonb_object_agg(name, coalesce(day_words(at, 'en'), '')) into th, en from d;
  th := th || jsonb_build_object('text', reason_words(v->>'text', 'th'), 'reason', reason_words(o.closed_reason, 'th'));
  en := en || jsonb_build_object('text', reason_words(v->>'text', 'en'), 'reason', reason_words(o.closed_reason, 'en'));
  select th || jsonb_build_object('away', day_words(vacation_from, 'th') || ' – ' || day_words(vacation_until, 'th')), en || jsonb_build_object('away', day_words(vacation_from, 'en') || ' – ' || day_words(vacation_until, 'en'))
    into th, en from (select o.shop_id) x(id) left join shops h using (id);
  link := coalesce(nullif(k.path, ''), case side when 'admin' then '/market/admin/orders/' when 'shop' then '/market/my-store/orders/' else '/market/my/orders/' end || p_order, '');
  select * into f from notice_prefs where user_id = p_user;
  insert into notices (user_id, kind, topic, title, body, title_en, body_en, push, path, order_id, at)
  values (p_user, p_kind, k.topic, fill_in(k.title, th), fill_in(k.body, th), fill_in(k.title_en, en), fill_in(k.body_en, en),
    k.push and not k.topic = any(coalesce(f.push_off, '{}')), link, p_order, clock()) returning id into n;
  if k.mail and not k.topic = any(coalesce(f.mail_off, '{}')) and (side is distinct from 'admin') then perform queue('notice:' || n, 'mail', 'notice', jsonb_build_object('id', n)); end if;
end $$;
/* The same thing about the same order only once. */
create function tell_once(p_user uuid, p_kind text, p_order uuid) returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ select tell(p_user, p_kind, '', '', p_order) where not exists (select 1 from notices where user_id = p_user and kind = p_kind and order_id = p_order) $$;

create function prefs_save(p_push_off text[], p_mail_off text[]) returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ insert into notice_prefs values (need_user(), p_push_off, p_mail_off) on conflict (user_id) do update set push_off = excluded.push_off, mail_off = excluded.mail_off $$;
create function lang_set(p_lang text) returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ update people set lang = p_lang where id = need_user() $$;

/* Receipts before other mail: the day's limit must not hold them back. */
create or replace function outbox_take(p_channel text, p_max int) returns setof outbox language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare room int;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_preview.outbox'));
  -- The LINE and mail plans are shared with samecor.com: a busy test day must not use them up.
  select case p_channel when 'line' then line_per_day else mail_per_day end
    - (select count(*) from outbox where channel = p_channel and bkk(coalesce(sent_at, taken_at)) = bkk(now()))::int into room from platform;
  return query update outbox set taken_at = now(), tries = tries + 1
    where id in (select id from outbox where channel = p_channel and sent_at is null and tries < 5 and (taken_at is null or taken_at < now() - interval '5 minutes')
      order by kind in ('todo', 'report', 'tax', 'document') desc, id limit greatest(0, least(p_max, room))) returning *;
end $$;

-- ---------------------------------------------------------------- shops: who they are, their money
drop function shop_apply(text, text, text, text, text);
/* p: name, bio, legal_name, card, face, bank, account_name, account_no */
create function shop_apply(p jsonb) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); s text; a text := regexp_replace(coalesce(p->>'account_no', ''), '[^0-9]', '', 'g');
begin
  if not exists (select 1 from people where id = u and role = 'member') then raise exception 'not_allowed'; end if;
  select status into s from shops where id = u for update;
  if s <> 'invited' then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 or length(trim(coalesce(p->>'bank', ''))) < 2 or length(plain_name(p->>'legal_name')) < 2
    or coalesce(p->>'card', '') = '' or coalesce(p->>'face', '') = '' then raise exception 'missing_fields'; end if;
  if lower(p->>'name') like '%samecor%' then raise exception 'shop_name_taken'; end if;
  if a !~ '^[0-9]{10,15}$' then raise exception 'account_number'; end if;
  if plain_name(p->>'account_name') <> plain_name(p->>'legal_name') then raise exception 'bank_name_differs'; end if;
  insert into shops (id, name) values (u, trim(p->>'name')) on conflict do nothing;
  insert into shop_private (shop_id, bank_name, account_name, account_last4, account_no, bank_changed_at)
    values (u, trim(p->>'bank'), trim(p->>'account_name'), right(a, 4), a, clock() - interval '30 days')
    on conflict (shop_id) do update set bank_name = excluded.bank_name, account_name = excluded.account_name, account_last4 = excluded.account_last4, account_no = excluded.account_no;
  insert into kyc values (u, trim(p->>'legal_name'), p->>'card', p->>'face', clock())
    on conflict (shop_id) do update set legal_name = excluded.legal_name, card = excluded.card, face = excluded.face, at = excluded.at;
  update shops set name = trim(p->>'name'), bio = trim(coalesce(p->>'bio', '')), status = 'in_review', review_note = '', applied_at = clock() where id = u;
  perform tell(u, 'kyc.sent', '', '');
  perform tell_admins('kyc.review', '', trim(p->>'name'));
exception
  when unique_violation then raise exception 'shop_name_taken';
  when check_violation then raise exception 'photo_wrong';
end $$;

create function shop_edit(p_name text, p_bio text, p_return_address text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'missing_fields'; end if;
  if lower(p_name) like '%samecor%' then raise exception 'shop_name_taken'; end if;
  update shops set name = trim(p_name), bio = left(trim(coalesce(p_bio, '')), 600) where id = u;
  update shop_private set return_address = left(trim(coalesce(p_return_address, '')), 400) where shop_id = u;
exception when unique_violation then raise exception 'shop_name_taken';
end $$;
create function name_free(p_name text) returns boolean language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select lower(p_name) not like '%samecor%' and not exists (select 1 from shops where status <> 'invited' and id is distinct from uid()
    and lower(regexp_replace(name, '[^[:alnum:]ก-๙]', '', 'g')) = lower(regexp_replace(p_name, '[^[:alnum:]ก-๙]', '', 'g')))
$$;
/* Nobody should have to guess what to fix. */
create function decide_reason() returns trigger language plpgsql set search_path = mkt_preview, pg_temp as $$
begin
  if length(trim(new.review_note)) < 3 then raise exception 'reason_needed'; end if;
  return new;
end $$;
create trigger reason before update of status on shops for each row when (old.status = 'in_review' and new.status = 'invited') execute function decide_reason();
drop function shop_suspend(uuid, boolean);
create function shop_suspend(p_shop uuid, p_on boolean, p_note text default '') returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  if p_on and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_needed'; end if;
  update shops set status = case when p_on then 'suspended' else 'approved' end, review_note = case when p_on then trim(p_note) else '' end
   where id = p_shop and status = case when p_on then 'approved' else 'suspended' end;
  if not found then raise exception 'wrong_status'; end if;
  perform tell(p_shop, 'security.shop', '', trim(coalesce(p_note, '')));
  perform note(case when p_on then 'shop_suspend' else 'shop_restore' end, p_shop::text, jsonb_build_object('reason', p_note));
end $$;
-- One profile belongs to one shop.
create or replace function shop_profile(p_handle text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  -- Another profile, or none: its posts stop selling for this shop.
  update listings set post = '' where shop_id = need_shop() and post <> ''
    and (select lower(profile) from shops where id = uid()) not in ('', lower(ltrim(trim(coalesce(p_handle, '')), '@')));
  update shops set profile = ltrim(trim(coalesce(p_handle, '')), '@') where id = need_shop();
exception
  when check_violation then raise exception 'profile_handle';
  when unique_violation then raise exception 'profile_taken';
end $$;

drop function bank_change(text, text, text);
create function bank_change(p_bank text, p_account_name text, p_account_no text) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); a text := regexp_replace(coalesce(p_account_no, ''), '[^0-9]', '', 'g');
begin
  if length(trim(coalesce(p_bank, ''))) < 2 then raise exception 'missing_fields'; end if;
  if a !~ '^[0-9]{10,15}$' then raise exception 'account_number'; end if;
  if plain_name(p_account_name) is distinct from (select plain_name(legal_name) from kyc where shop_id = u) then raise exception 'bank_name_differs'; end if;
  update shop_private set bank_name = trim(p_bank), account_name = trim(p_account_name), account_last4 = right(a, 4), account_no = a, bank_changed_at = clock() where shop_id = u;
  perform tell(u, 'security.bank', '', '');
  perform note('bank_change', u::text);
end $$;

/* The account as it was when the money was asked for. */
create function payout_account() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  select account_no, account_name into new.account_no, new.account_name from shop_private where shop_id = new.shop_id;
  return new;
end $$;
create trigger account before insert on payouts for each row execute function payout_account();
create function payout_told() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare en text := (select lang from people where id = new.shop_id);
begin
  perform tell(new.shop_id, 'payout.asked', '', thb(new.amount_satang) || ' → ' || new.bank_label || case when en = 'en' then ' by ' else ' ภายใน ' end || day_words(new.due_at, en));
  return null;
end $$;
create trigger told after insert on payouts for each row execute function payout_told();

/* One bank transfer closes one job. */
create function reference_once() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if exists (select 1 from payouts where status = 'paid' and id <> new.id and lower(reference) = lower(new.reference))
    or exists (select 1 from refunds where status = 'sent' and id <> new.id and lower(reference) = lower(new.reference)) then raise exception 'reference_used'; end if;
  return new;
end $$;
create trigger once before update of status on payouts for each row when (new.status = 'paid') execute function reference_once();
create trigger once before update of status on refunds for each row when (new.status = 'sent') execute function reference_once();

/* Every order that makes up the wallet, and when each part arrives. */
create function wallet_orders() returns table (id uuid, no text, works text, status text, money text, net_satang int, clears_at timestamptz, paid_at timestamptz, expected timestamptz)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select o.id, o.no, (select string_agg(title, ', ' order by title) from order_items where order_id = o.id), o.status, o.money, o.net_satang, c.clears_at, o.paid_at,
    -- If the buyer never presses anything: the day the money is there at the latest.
    case when o.status = 'disputed' then null else greatest(c.clears_at, coalesce(o.guard_until, o.delivered_at + interval '10 days', o.shipped_at + interval '20 days')) end
    from orders o join checkouts c on c.id = o.checkout_id where o.shop_id = uid() and o.money in ('held', 'released') order by o.no desc limit 100
$$;

-- ---------------------------------------------------------------- works
/* How many copies exist is a promise to whoever already bought one. */
create function edition_lock() returns trigger language plpgsql set search_path = mkt_preview, pg_temp as $$
begin
  if old.sold + old.reserved > 0 and new.edition_total is distinct from old.edition_total then raise exception 'edition_locked'; end if;
  return new;
end $$;
create trigger edition_lock before update of edition_total on listings for each row execute function edition_lock();
/* A certificate names the work: once a copy is sold, what it is stays. Price, shipping and story may change. */
create function identity_lock() returns trigger language plpgsql set search_path = mkt_preview, pg_temp as $$ begin raise exception 'work_sold_locked'; end $$;
create trigger identity_lock before update of title, image, medium, size, ai_use on listings for each row
  when (old.kind <> 'digital' and old.sold + old.reserved > 0 and (old.title, old.image, old.medium, old.size, old.ai_use) is distinct from (new.title, new.image, new.medium, new.size, new.ai_use)) execute function identity_lock();
/* All sold: the price stays what people paid. */
create trigger price_lock before update of price_satang on listings for each row when (old.sold >= old.edition_total and new.price_satang <> old.price_satang) execute function identity_lock();
/* One copy of a work in the cart: a price made for this buyer takes the place of the usual one. */
create function cart_offer() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if exists (select 1 from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = new.buyer_id and l.offer_of = new.listing_id) then return null; end if;
  delete from cart_items i using listings l where l.id = new.listing_id and i.buyer_id = new.buyer_id and i.listing_id = l.offer_of;
  return new;
end $$;
create trigger offer before insert on cart_items for each row execute function cart_offer();
/* A shop plans its days off: whoever has its works in the cart can still buy first. */
create function cart_vacation() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  delete from notices where kind in ('order.vacation', 'order.vacation_off') and not read and order_id in (select id from orders where shop_id = new.id);
  perform tell(x.buyer_id, 'cart.vacation', '', new.name || ' ' || day_words(new.vacation_from, x.lang) || ' – ' || day_words(new.vacation_until, x.lang))
    from (select distinct i.buyer_id, p.lang from cart_items i join listings l on l.id = i.listing_id join people p on p.id = i.buyer_id where l.shop_id = new.id) x
   where not exists (select 1 from notices where user_id = x.buyer_id and kind = 'cart.vacation' and not read);
  return null;
end $$;
create trigger vacation after update of vacation_from on shops for each row when (new.vacation_from is not null and new.vacation_from is distinct from old.vacation_from) execute function cart_vacation();
/* An offer about a work takes a copy of that work, and gives it back the same way. */
create function offer_takes() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings;
begin
  select * into l from listings where id = new.offer_of for update;
  if l.sold + l.reserved + new.sold + new.reserved - old.sold - old.reserved > l.edition_total then raise exception 'sold_out'; end if;
  update listings set sold = sold + new.sold - old.sold, reserved = reserved + new.reserved - old.reserved where id = l.id;
  return null;
end $$;
create trigger offer_takes after update of sold, reserved on listings for each row when (new.offer_of is not null and (old.sold, old.reserved) <> (new.sold, new.reserved)) execute function offer_takes();
/* The last copy went to somebody else. */
create function cart_sold() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform tell(i.buyer_id, 'cart.sold', '', new.title) from cart_items i where i.listing_id = new.id and not exists (
    select 1 from checkouts c join orders o on o.checkout_id = c.id join order_items x on x.order_id = o.id where c.buyer_id = i.buyer_id and c.status = 'paid' and x.listing_id in (select id from listings where id = new.id or offer_of = new.id));
  return null;
end $$;
create trigger cart_sold after update of sold on listings for each row when (new.sold >= new.edition_total and old.sold < old.edition_total) execute function cart_sold();
/* A better file: whoever reported the old one should try it. */
create function file_new() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform tell(o.buyer_id, 'file.new', '', '', o.id) from orders o where o.status = 'disputed' and exists (select 1 from order_items where order_id = o.id and listing_id = new.id);
  return null;
end $$;
create trigger file_new after update of file_name on listings for each row when (new.file_name <> old.file_name) execute function file_new();
create function sold_out() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform tell(new.shop_id, 'work.sold_out', '', new.title || ' · ' || new.sold || '/' || new.edition_total);
  return null;
end $$;
create trigger sold_out after update of sold on listings for each row when (new.kind = 'print' and new.for_buyer is null and new.sold >= new.edition_total and old.sold < old.edition_total) execute function sold_out();
create function review_told() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform tell(l.shop_id, 'review.new', '', repeat('★', new.stars) || ' ' || l.title || case when new.body <> '' then ': ' || left(new.body, 100) else '' end, i.order_id)
    from listings l, order_items i where l.id = new.listing_id and i.id = new.order_item_id;
  return null;
end $$;
create trigger told after insert on reviews for each row execute function review_told();

/* Works that left the shop while they lay in a cart. */
create function cart_tidy() returns void language sql security definer set search_path = mkt_preview, pg_temp as $$
  delete from cart_items i where buyer_id = uid() and not exists (select 1 from listings l join shops s on s.id = l.shop_id where l.id = i.listing_id and l.status = 'active' and s.status = 'approved')
$$;
create function cart_private() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if exists (select 1 from listings where id = new.listing_id and for_buyer <> new.buyer_id) then raise exception 'not_for_sale'; end if;
  return new;
end $$;
create trigger private before insert on cart_items for each row execute function cart_private();
/* An offer about a work gets that work's certificate. One about something else (a frame, a commission) gets none. */
create function certificate_skip() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings;
begin
  select * into l from listings where id = new.listing_id;
  if l.for_buyer is null then return new; end if;
  if l.offer_of is null then return null; end if;
  new.listing_id := l.offer_of;
  new.edition_no := (select min(x) from generate_series(1, 1 + (select count(*)::int from certificates where listing_id = l.offer_of and status <> 'void')) x
    where not exists (select 1 from certificates k where k.listing_id = l.offer_of and k.status <> 'void' and k.edition_no = x));
  return new;
end $$;
create trigger offers before insert on certificates for each row execute function certificate_skip();
/* The work as it was bought. */
drop function certificate_find(text);
create function certificate_find(p_code text) returns table (code text, title text, image text, artist text, edition_no int, edition_total int, status text, issued_at timestamptz, medium text, size text)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.code, l.title, l.image, s.name, c.edition_no, l.edition_total, c.status, c.issued_at, l.medium, l.size
    from certificates c join listings l on l.id = c.listing_id join shops s on s.id = l.shop_id where c.code = upper(trim(p_code))
$$;
create or replace function listing_remove(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings;
begin
  perform need_admin();
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_needed'; end if;
  update listings set status = 'removed' where id = p_id returning * into l;
  if l.id is null then raise exception 'not_found'; end if;
  perform tell(l.shop_id, 'listing.removed', '', l.title || ': ' || trim(p_reason));
  perform note('listing_remove', p_id::text, jsonb_build_object('reason', p_reason));
end $$;
/* The names of a shop's own files. Everybody else gets one through file_for(), after paying. */
create function my_files() returns table (listing_id uuid, file_name text) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select id, file_name from listings where shop_id = uid() and kind = 'digital'
$$;
/* Back to the artist, who shows it again when it is right. */
create function listing_restore(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  update listings set status = 'hidden' where id = p_id and status = 'removed';
  if not found then raise exception 'not_found'; end if;
  perform note('listing_restore', p_id::text);
end $$;

-- ---------------------------------------------------------------- paying for what can be bought
/* The part of a cart that can be paid now. A sold work or a shop on vacation holds back only itself. */
create function cart_ready(p_buyer uuid) returns setof cart_items language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  select i.* from cart_items i join listings l on l.id = i.listing_id join shops s on s.id = l.shop_id
   where i.buyer_id = p_buyer and l.status = 'active' and s.status = 'approved' and not on_vacation(s.id) and (l.edition_total is null or l.edition_total - l.sold - l.reserved >= i.qty)
     and (l.offer_of is null or (select m.edition_total is null or m.edition_total - m.sold - m.reserved >= i.qty from listings m where m.id = l.offer_of))
$$;
do $$ declare d text := pg_get_functiondef('mkt_preview.cart_shipping(uuid)'::regprocedure);
begin
  execute replace(replace(d, 'from cart_items i', 'from cart_ready(p_buyer) i'), ' STABLE ', ' VOLATILE ');
end $$;
drop function checkout_start(uuid, text, text, text);
/* p_total: what the page showed. If the cart is worth something else by now, the buyer looks again first. */
create function checkout_start(p_request uuid, p_name text, p_phone text, p_address text, p_total int default null) returns uuid
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); s settings; c uuid; g record; r record; o uuid; fee int; phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  select * into s from settings;
  perform 1 from people where id = u for update;
  select id into c from checkouts where buyer_id = u and request_id = p_request;
  if c is not null then return c; end if;
  if not exists (select 1 from cart_items where buyer_id = u) then raise exception 'cart_empty'; end if;
  -- Always lock in id order, so two buyers can't wait for each other.
  perform 1 from listings where id in (
    select listing_id from cart_items where buyer_id = u
    union select l.offer_of from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u
    union select i.listing_id from order_items i join orders o2 on o2.id = i.order_id join checkouts k on k.id = o2.checkout_id
      where k.buyer_id = u and k.status = 'pending') order by id for update;
  for r in select id from checkouts where buyer_id = u and status = 'pending' for update loop perform checkout_drop(r.id, 'cancelled'); end loop;

  if not exists (select 1 from cart_ready(u)) then
    -- Nothing left to pay for: say why.
    for r in select l.*, i.qty from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u loop
      if r.status <> 'active' or not exists (select 1 from shops where id = r.shop_id and status = 'approved') then raise exception 'not_for_sale'; end if;
      if on_vacation(r.shop_id) then raise exception 'shop_on_vacation'; end if;
    end loop;
    raise exception 'sold_out';
  end if;
  if exists (select 1 from cart_ready(u) i join listings l on l.id = i.listing_id where l.kind <> 'digital') then
    if length(trim(coalesce(p_name, ''))) < 2 or length(trim(coalesce(p_address, ''))) < 8 then raise exception 'address_needed'; end if;
    perform thai_address(phone, p_address);
  end if;

  insert into checkouts (buyer_id, request_id, total_satang, ship_name, ship_phone, ship_address, created_at, expires_at)
  values (u, p_request, 0, trim(coalesce(p_name, '')), phone, trim(coalesce(p_address, '')), clock(), clock() + make_interval(mins => s.reserve_minutes))
  returning id into c;
  for g in
    select l.shop_id, l.kind = 'digital' as digital, sum(l.price_satang::bigint * i.qty)::int goods, sum(f.ship)::int ship
      from cart_ready(u) i join listings l on l.id = i.listing_id join cart_shipping(u) f on f.listing_id = l.id group by 1, 2 order by 1, 2
  loop
    fee := round(g.goods::numeric * s.commission_bps / 10000)::int;
    insert into orders (checkout_id, buyer_id, shop_id, digital, goods_satang, shipping_satang, total_satang, commission_satang, net_satang, created_at)
    values (c, u, g.shop_id, g.digital, g.goods, g.ship, g.goods + g.ship, fee, g.goods + g.ship - fee, clock()) returning id into o;
    insert into order_items (order_id, listing_id, title, image, kind, qty, unit_satang, shipping_satang, weight_g, parcel)
    select o, l.id, l.title, l.image, l.kind, i.qty, l.price_satang, f.ship, l.weight_g, l.parcel
      from cart_ready(u) i join listings l on l.id = i.listing_id join cart_shipping(u) f on f.listing_id = l.id
     where l.shop_id = g.shop_id and (l.kind = 'digital') = g.digital;
  end loop;
  update checkouts set total_satang = (select sum(total_satang) from orders where checkout_id = c) where id = c;
  if p_total is not null and p_total <> (select total_satang from checkouts where id = c) then raise exception 'cart_changed'; end if;
  update listings l set reserved = l.reserved + i.qty from order_items i join orders x on x.id = i.order_id where x.checkout_id = c and i.listing_id = l.id;
  return c;
end $$;
/* We ship inside Thailand: a Thai postcode, and a phone that starts with 0 or a country code. */
create function thai_address(p_phone text, p_address text) returns void language plpgsql immutable as $$
begin
  if p_phone !~ '^(0[0-9]{8,9}|[+][0-9]{8,15})$' then raise exception 'phone_wrong'; end if;
  if p_address !~ '(^|[^0-9])(1[0-9]|[2-8][0-9]|9[0-6])[0-9]{3}([^0-9]|$)' then raise exception 'address_thai'; end if;
end $$;
/* Paid late, an offer can also have lost the work it is about. */
do $$ declare d text := pg_get_functiondef('mkt_preview.payment_succeeded(text, uuid, text, int, text, int, timestamptz)'::regprocedure); was text := 'and l.edition_total - l.sold - l.reserved < oi.qty)';
begin
  if position(was in d) = 0 then raise exception 'payment_succeeded is not the one from 001'; end if;
  execute replace(d, was, 'and (l.edition_total - l.sold - l.reserved < oi.qty or exists (select 1 from listings m where m.id = l.offer_of and m.edition_total - m.sold - m.reserved < oi.qty)))');
end $$;
/* An offer is for one time: refunded, it does not come back into the chat. */
do $$ declare d text := pg_get_functiondef('mkt_preview.order_refund(uuid, text, text, boolean)'::regprocedure); was text := '  update certificates set status = ''void''';
begin
  if position(was in d) = 0 then raise exception 'order_refund is not the one from 001'; end if;
  execute replace(d, was, '  update listings l set status = ''hidden'' from order_items i where i.order_id = o.id and l.id = i.listing_id and l.for_buyer is not null;' || chr(10) || was);
end $$;
/* A promised day is over at midnight in Bangkok, not at the hour somebody paid. */
create or replace function business_days_after(p_from timestamptz, p_days int) returns timestamptz language plpgsql stable set search_path = mkt_preview, pg_temp as $$
declare d timestamp := date_trunc('day', p_from at time zone 'Asia/Bangkok'); n int := 0;
begin
  while n < p_days loop
    d := d + interval '1 day';
    if extract(isodow from d) < 6 then n := n + 1; end if;
  end loop;
  return (d + interval '1 day' - interval '1 minute') at time zone 'Asia/Bangkok';
end $$;
create or replace function ship_to(p_order uuid) returns table (name text, phone text, address text) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce(o.ship->>'name', c.ship_name), coalesce(o.ship->>'phone', c.ship_phone), coalesce(o.ship->>'address', c.ship_address) from orders o join checkouts c on c.id = o.checkout_id
   where o.id = p_order and not o.digital and o.paid_at is not null and (o.buyer_id = uid() or o.shop_id = uid() or is_admin())
$$;
create function order_address(p_id uuid, p_name text, p_phone text, p_address text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_id); phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  if o.status not in ('paid', 'preparing') or o.digital then raise exception 'too_late_for_address'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 or length(trim(coalesce(p_address, ''))) < 8 then raise exception 'address_needed'; end if;
  perform thai_address(phone, p_address);
  update orders set ship = jsonb_build_object('name', trim(p_name), 'phone', phone, 'address', left(trim(p_address), 400)) where id = p_id;
  perform tell(o.shop_id, 'order.address', '', '', p_id);
end $$;
/* An order nobody moves: our team gives the money back. */
create function order_stop(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  perform need_admin();
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_needed'; end if;
  select * into o from orders where id = p_id and status in ('paid', 'preparing', 'shipped') for update;
  if not found then raise exception 'wrong_status'; end if;
  perform order_refund(p_id, 'cancelled', 'ทีมงานยกเลิก: ' || trim(p_reason), o.status <> 'shipped');
  perform tell(o.shop_id, 'order.stopped', '', trim(p_reason), p_id);
  perform note('order_stop', o.no, jsonb_build_object('reason', p_reason));
end $$;

/* Can't make it. p_back = the copies can still be sold; a spoiled print can't. */
drop function order_reject(uuid, text);
create function order_reject(p_id uuid, p_reason text, p_back boolean default true) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_id);
begin
  if o.status not in ('paid', 'preparing') then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_needed'; end if;
  perform order_refund(p_id, 'cancelled', 'ศิลปินยกเลิก: ' || trim(p_reason), p_back);
end $$;
/* What anyone may know about a shop: since when, and how many orders ended well. */
create function shop_facts(p_shop uuid) returns table (since timestamptz, done int) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select applied_at, (select count(*)::int from orders where shop_id = p_shop and status = 'completed') from shops where id = p_shop and status = 'approved'
$$;

-- ---------------------------------------------------------------- messages
create function message_send(p_buyer uuid, p_shop uuid, p_body text, p_listing uuid default null, p_photo text default '') returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); other uuid; b text := regexp_replace(coalesce(p_body, ''), '^[\s\u00a0\u200b-\u200f\u2060\ufeff]+|[\s\u00a0\u200b-\u200f\u2060\ufeff]+$', '', 'g'); k text; who text;
begin
  if u = p_buyer and u <> p_shop then
    other := p_shop;
    if not exists (select 1 from shops where id = p_shop and status in ('approved', 'suspended')) then raise exception 'not_found'; end if;
  elsif u = p_shop and u <> p_buyer then
    other := p_buyer;
    -- A shop answers and writes about orders; it can't write to strangers.
    if not exists (select 1 from messages where buyer_id = p_buyer and shop_id = u and sender = p_buyer)
       and not exists (select 1 from orders where buyer_id = p_buyer and shop_id = u and paid_at is not null) then raise exception 'not_allowed'; end if;
  else raise exception 'not_allowed';
  end if;
  if b = '' and coalesce(p_photo, '') = '' then raise exception 'message_empty'; end if;
  if length(b) > 1000 then raise exception 'message_long'; end if;
  if not photo_ok(coalesce(p_photo, '')) then raise exception 'photo_wrong'; end if;
  if (select count(*) from messages where sender = u and at > clock() - interval '1 minute') >= 20 then raise exception 'slow_down'; end if;
  if p_listing is not null and not exists (select 1 from listings where id = p_listing and shop_id = p_shop) then raise exception 'not_found'; end if;
  insert into messages (buyer_id, shop_id, sender, body, photo, listing_id, at) values (p_buyer, p_shop, u, b, coalesce(p_photo, ''), p_listing, clock());
  -- One unread notice per conversation, not one per message.
  k := case when other = p_shop then 'chat.shop' else 'chat.buyer' end;
  who := case when u = p_shop then (select name from shops where id = u) else (select name from people where id = u) end;
  delete from notices where user_id = other and from_id = u and kind = k and not read;
  perform tell(other, k, '', who);
  update notices set from_id = u, body = coalesce(nullif(left(b, 120), ''), 'ส่งรูปมา'), body_en = coalesce(nullif(left(b, 120), ''), 'Sent a photo'), path = path || '/' || u
    where user_id = other and kind = k and from_id is null;
end $$;

/* A price for one buyer, sent into the conversation. They pay for it like any work. */
create function offer_send(p_buyer uuid, p_title text, p_price int, p_ship int, p_about uuid default null) returns uuid
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); v uuid; w listings; whole boolean;
begin
  if length(trim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'missing_fields'; end if;
  if p_price is null or p_price not between 2000 and 100000000 then raise exception 'price_range'; end if;
  if p_ship is null or p_ship not between 0 and 500000 then raise exception 'price_missing'; end if;
  if on_vacation(u) then raise exception 'you_are_away'; end if;
  select * into w from listings where shop_id = u and (id = p_about or p_about is null) order by created_at desc limit 1;
  if p_about is not null and w.id is null then raise exception 'not_found'; end if;
  whole := p_about is not null and w.kind <> 'digital' and w.for_buyer is null;
  if whole and w.edition_total - w.sold - w.reserved < 1 then raise exception 'sold_out'; end if;
  insert into listings (shop_id, kind, title, story, medium, size, image, ai_use, price_satang, shipping_satang, weight_g, parcel, edition_total, for_buyer, offer_of, created_at)
  values (u, case when whole then w.kind else 'print' end, trim(p_title), 'ราคาพิเศษที่ศิลปินทำให้คุณ', case when whole then w.medium else '' end, case when whole then w.size else '-' end, coalesce(w.image, ''),
    case when whole then w.ai_use else 'none' end, p_price, p_ship, case when whole then w.weight_g end, case when whole then w.parcel else '' end, 1, p_buyer, case when whole then w.id end, clock()) returning id into v;
  perform message_send(p_buyer, u, thb(p_price) || ' · ' || trim(p_title), v);
  update notices set body = 'เสนอราคาให้คุณ ' || body, body_en = 'An offer for you: ' || body_en where user_id = p_buyer and from_id = u and kind = 'chat.buyer' and not read;
  return v;
end $$;

/* Somebody asks for money outside the shop, or is rude: our team may read that conversation. */
create function chat_report(p_buyer uuid, p_shop uuid, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user();
begin
  if u not in (p_buyer, p_shop) or not exists (select 1 from messages where buyer_id = p_buyer and shop_id = p_shop) then raise exception 'not_allowed'; end if;
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_needed'; end if;
  insert into chat_reports (buyer_id, shop_id, by_id, note, at) values (p_buyer, p_shop, u, left(trim(p_note), 500), clock()) on conflict do nothing;
  perform tell(u, 'chat.reported', '', case when u = p_buyer then (select name from shops where id = p_shop) else (select name from people where id = p_buyer) end);
  perform tell_admins('chat.report', '', (select name from people where id = p_buyer) || ' ↔ ' || (select name from shops where id = p_shop) || ': ' || left(trim(p_note), 160));
end $$;
/* p_result: what we did about it, for the one who reported. */
create function chat_report_close(p_id uuid, p_result text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare c chat_reports;
begin
  perform need_admin();
  if length(trim(coalesce(p_result, ''))) < 3 then raise exception 'reason_needed'; end if;
  update chat_reports set closed_at = clock() where id = p_id and closed_at is null returning * into c;
  if not found then raise exception 'wrong_status'; end if;
  perform tell(c.by_id, 'chat.report_done', '', trim(p_result));
  perform note('chat_report_close', p_id::text, jsonb_build_object('result', p_result));
end $$;
create policy reported on messages for select using (is_admin() and exists (select 1 from chat_reports c where c.buyer_id = messages.buyer_id and c.shop_id = messages.shop_id and c.closed_at is null));

-- ---------------------------------------------------------------- parcels
/* A typed number can be wrong: put it right until the parcel is there. */
create function order_track_fix(p_id uuid, p_carrier text, p_tracking text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_id);
begin
  if o.status <> 'shipped' then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_carrier, ''))) = 0 or length(trim(coalesce(p_tracking, ''))) < 4 then raise exception 'tracking_needed'; end if;
  update orders set carrier = trim(p_carrier), tracking = trim(p_tracking) where id = p_id;
  perform tell(o.buyer_id, 'shipping.fixed', '', '', p_id);
  perform note('tracking_fix', o.no, jsonb_build_object('from', o.carrier || ' ' || o.tracking));
end $$;
create or replace function order_delivered(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  if uid() is not null then perform need_admin(); end if;
  update orders set status = 'delivered', delivered_at = clock() where id = p_id and status = 'shipped' returning * into o;
  if o.id is null then raise exception 'wrong_status'; end if;
  perform tell(o.buyer_id, 'shipping.delivered', '', '', o.id);
  perform tell(o.shop_id, 'shipping.arrived', '', '', o.id);
end $$;
create or replace function order_finish(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  update orders set status = 'completed', completed_at = clock() where id = p_id and status in ('received', 'disputed') returning * into o;
  if o.id is null then return; end if;
  update certificates set status = 'valid', issued_at = clock() where status = 'reserved' and order_item_id in (select id from order_items where order_id = p_id);
  perform order_release(p_id);
  -- After a decision both sides have already been told.
  if exists (select 1 from disputes where order_id = p_id and outcome <> '') then return; end if;
  if (select money from orders where id = p_id) = 'held' then perform tell(o.shop_id, 'wallet.clearing', '', '', p_id); end if;
  if not o.digital then perform tell(o.buyer_id, 'order.completed', '', '', p_id); end if;
end $$;

-- ---------------------------------------------------------------- problems: proof, sending back, refunds
drop function dispute_open(uuid, text, text);
create function dispute_open(p_id uuid, p_reason text, p_detail text, p_photos text[] default '{}') returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_id);
begin
  if o.status not in ('shipped', 'delivered', 'received') or (o.guard_until is not null and o.guard_until <= clock()) then raise exception 'too_late_to_report'; end if;
  if length(trim(coalesce(p_detail, ''))) < 5 then raise exception 'reason_needed'; end if;
  if p_reason in ('damaged', 'not_as_described') and not o.digital and cardinality(p_photos) = 0 then raise exception 'photo_needed'; end if;
  insert into disputes (order_id, reason, detail, photos, opened_at) values (p_id, p_reason, trim(p_detail), p_photos, clock());
  update orders set status = 'disputed' where id = p_id;
  perform tell(o.shop_id, 'dispute.opened', '', '', o.id);
  perform tell(o.buyer_id, 'dispute.sent', '', '', o.id);
  perform tell_admins('dispute.opened', '', '', o.id);
exception when check_violation then raise exception 'photo_wrong';
end $$;

drop function dispute_reply(uuid, text);
create function dispute_reply(p_order uuid, p_text text, p_photos text[] default '{}') returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_order);
begin
  if length(trim(coalesce(p_text, ''))) < 3 then raise exception 'reason_needed'; end if;
  update disputes set shop_reply = trim(p_text), shop_photos = p_photos where order_id = p_order and outcome = '';
  if not found then raise exception 'wrong_status'; end if;
  perform tell(o.buyer_id, 'dispute.reply', '', left(trim(p_text), 160), o.id);
exception when check_violation then raise exception 'photo_wrong';
end $$;

/* Either side adds to a report while it is open. */
create function dispute_add(p_order uuid, p_text text, p_photos text[] default '{}') returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); o orders;
begin
  select * into o from orders where id = p_order and u in (buyer_id, shop_id) and status = 'disputed' for update;
  if not found then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_text, ''))) < 3 then raise exception 'reason_needed'; end if;
  if not photos_ok(p_photos) then raise exception 'photo_wrong'; end if;
  update disputes set more = more || jsonb_build_array(jsonb_build_object('by', case when u = o.shop_id then 'shop' else 'buyer' end, 'text', left(trim(p_text), 1000), 'photos', p_photos, 'at', clock()))
    where order_id = p_order and outcome = '' and jsonb_array_length(more) < 10;
  if not found then raise exception 'slow_down'; end if;
  perform tell(case when u = o.shop_id then o.buyer_id else o.shop_id end, 'dispute.more', '', left(trim(p_text), 160), p_order);
  perform tell_admins('dispute.more', '', left(trim(p_text), 160), p_order);
end $$;

/* The end of a problem, whoever decided it. */
create function dispute_end(p_order uuid, p_outcome text, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_order and status = 'disputed' for update;
  if not found then raise exception 'wrong_status'; end if;
  update disputes set outcome = p_outcome, note = trim(p_note), resolved_at = clock() where order_id = p_order;
  if p_outcome = 'release' then perform order_finish(p_order);
  else
    perform order_refund(p_order, 'refunded', trim(p_note), p_outcome = 'refund_returned');
    -- A file that didn't work is not sold on until the artist looked at it.
    if o.digital and (select reason from disputes where order_id = p_order) = 'file_problem' then
      update listings l set status = 'hidden' from order_items i where i.order_id = p_order and l.id = i.listing_id and l.status = 'active';
      perform tell(o.shop_id, 'work.paused', '', (select string_agg(title, ', ') from order_items where order_id = p_order));
    end if;
  end if;
  perform tell(o.buyer_id, 'dispute.result', '', trim(p_note), o.id);
  perform tell(o.shop_id, 'dispute.result', '', trim(p_note), o.id);
  perform note('dispute_resolve', o.no, jsonb_build_object('outcome', p_outcome));
end $$;
create or replace function dispute_resolve(p_order uuid, p_outcome text, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  if p_outcome not in ('refund_returned', 'refund_kept', 'release') then raise exception 'missing_fields'; end if;
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_needed'; end if;
  perform dispute_end(p_order, p_outcome, p_note);
end $$;

/* The artist agrees. Either the work comes back first (asked → sent → back, then the refund goes by itself), or it needn't. */
create function return_ask(p_order uuid, p_address text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_order);
begin
  if o.digital then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_address, ''))) < 10 then raise exception 'return_address'; end if;
  update disputes set return_state = 'asked', return_address = left(trim(p_address), 400) where order_id = p_order and outcome = '' and return_state in ('', 'asked');
  if not found then raise exception 'wrong_status'; end if;
  update shop_private set return_address = left(trim(p_address), 400) where shop_id = o.shop_id and return_address = '';
  perform tell(o.buyer_id, 'return.asked', '', '', o.id);
end $$;
create function return_send(p_order uuid, p_carrier text, p_tracking text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_order);
begin
  if length(trim(coalesce(p_carrier, ''))) = 0 or length(trim(coalesce(p_tracking, ''))) < 4 then raise exception 'tracking_needed'; end if;
  update disputes set return_state = 'sent', return_carrier = trim(p_carrier), return_tracking = trim(p_tracking) where order_id = p_order and outcome = '' and return_state in ('asked', 'sent');
  if not found then raise exception 'wrong_status'; end if;
  perform tell(o.shop_id, 'return.sent', '', trim(p_carrier) || ' ' || trim(p_tracking), o.id);
end $$;
create function return_confirm(p_order uuid, p_resell boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform shop_order(p_order);
  update disputes set return_state = 'back' where order_id = p_order and outcome = '' and return_state in ('asked', 'sent');
  if not found then raise exception 'wrong_status'; end if;
  perform dispute_end(p_order, case when p_resell then 'refund_returned' else 'refund_kept' end, 'ศิลปินได้ของคืนแล้ว');
end $$;
create function shop_refund(p_order uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform shop_order(p_order);
  perform dispute_end(p_order, 'refund_kept', 'ศิลปินคืนเงินให้ ไม่ต้องส่งของกลับ');
end $$;

/* Where a refund goes. PromptPay doesn't tell us the payer's account, so the buyer does; the last one is remembered. */
create function refund_to(p_order uuid, p_bank text, p_name text, p_account text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_order); a text := regexp_replace(coalesce(p_account, ''), '[^0-9]', '', 'g');
begin
  if length(trim(coalesce(p_bank, ''))) < 2 or length(trim(coalesce(p_name, ''))) < 2 then raise exception 'missing_fields'; end if;
  if a !~ '^[0-9]{10,15}$' then raise exception 'account_number'; end if;
  update refunds set to_bank = trim(p_bank), to_name = trim(p_name), to_account = a, due_at = coalesce(due_at, business_days_after(clock(), 3)) where order_id = o.id and status = 'pending';
  if not found then raise exception 'wrong_status'; end if;
  perform tell(o.buyer_id, 'security.refund', '', '', o.id);
  -- One answer is enough: other refunds that still wait for an account go there too.
  update refunds r set to_bank = trim(p_bank), to_name = trim(p_name), to_account = a, due_at = business_days_after(clock(), 3) from orders x where x.id = r.order_id and x.buyer_id = o.buyer_id and r.status = 'pending' and r.to_account = '';
end $$;
create function refund_account() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  select r.to_bank, r.to_name, r.to_account into new.to_bank, new.to_name, new.to_account from refunds r join orders o on o.id = r.order_id
    where r.to_account <> '' and o.buyer_id = (select buyer_id from orders where id = new.order_id) order by r.created_at desc limit 1;
  new.to_bank := coalesce(new.to_bank, ''); new.to_name := coalesce(new.to_name, ''); new.to_account := coalesce(new.to_account, '');
  if new.to_account <> '' then new.due_at := business_days_after(clock(), 3); end if;
  return new;
end $$;
create trigger account before insert on refunds for each row execute function refund_account();
/* Our LINE card comes once we know where to send the money. Until then the daily list still counts it. */
create or replace function on_refund() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  if new.status = 'pending' and new.to_account <> '' and (tg_op = 'INSERT' or old.to_account <> new.to_account) then
    perform queue('refund:' || new.id || ':' || new.to_account, 'line', 'refund', jsonb_build_object('id', new.id));
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'sent' then
    select * into o from orders where id = new.order_id;
    perform doc_issue('refund', o.buyer_id, o.id, null, new.amount_satang, jsonb_build_object('order', o.no, 'reference', new.reference,
      'cancels', (select no from documents where kind = 'receipt' and order_id = o.id),
      'bank', nullif(trim(new.to_bank || case when new.to_account <> '' then ' ••' || right(new.to_account, 4) else '' end || ' ' || new.to_name), ''),
      'lines', jsonb_build_array(jsonb_build_array('Refund for ' || o.no, new.amount_satang))));
  end if;
  return null;
end $$;
drop trigger auto on refunds;
create trigger auto after insert or update of status, to_account on refunds for each row execute function on_refund();

-- ---------------------------------------------------------------- our side
/* As in 002, with whole account numbers to transfer to. */
create or replace function todo() returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select jsonb_build_object(
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'who', s.name, 'amount', p.amount_satang, 'bank', case when p.account_no = '' then p.bank_label else split_part(p.bank_label, ' ••', 1) || ' ' || p.account_no || ' ' || p.account_name end,
        'account', p.account_no, 'due', p.due_at, 'since', p.requested_at, 'late', p.due_at < clock()) order by p.due_at), '[]') from payouts p join shops s on s.id = p.shop_id where p.status = 'requested'),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'who', b.name, 'amount', r.amount_satang, 'order', o.no, 'since', r.created_at,
        'bank', trim(r.to_bank || ' ' || r.to_account || ' ' || r.to_name), 'account', r.to_account) order by r.created_at), '[]')
        from refunds r join orders o on o.id = r.order_id join people b on b.id = o.buyer_id where r.status = 'pending'),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'who', s.name, 'bio', s.bio, 'bank', b.bank_name || ' ' || coalesce(nullif(b.account_no, ''), '••' || b.account_last4) || ' ' || b.account_name) order by s.name), '[]')
        from shops s join shop_private b on b.shop_id = s.id where s.status = 'in_review'),
    'disputes', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'who', b.name || ' → ' || s.name, 'order', o.no, 'amount', o.total_satang, 'reason', d.reason, 'detail', d.detail,
        'reply', d.shop_reply, 'photos', cardinality(d.photos), 'return', d.return_state, 'since', d.opened_at) order by d.opened_at), '[]')
        from disputes d join orders o on o.id = d.order_id join people b on b.id = o.buyer_id join shops s on s.id = o.shop_id where d.outcome = ''),
    'late', (select count(*) from orders where status in ('paid', 'preparing') and ship_by < clock()),
    'bank', balance('bank'))
$$;
/* As in 002; a refund is matched against the account the buyer gave. */
do $$ declare d text := pg_get_functiondef('mkt_preview.slip_in(text, jsonb)'::regprocedure); was text := 'c.name, o.no, f.amount_satang, c.name, '''', f.created_at';
begin
  if position(was in d) = 0 then raise exception 'slip_in is not the one from 002'; end if;
  execute replace(d, was, 'c.name, o.no, f.amount_satang, coalesce(nullif(f.to_name, ''''), c.name), right(f.to_account, 4), f.created_at');
end $$;
create function sales_now() returns jsonb language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
declare t date := bkk(clock());
begin
  perform need_admin();
  return jsonb_build_object('today', report(t, t), 'week', report(t - 6, t), 'month', report(t - 29, t), 'all', report('2000-01-01', t));
end $$;

-- ---------------------------------------------------------------- time
create function shop_opened(p_shop uuid) returns void language sql security definer set search_path = mkt_preview, pg_temp as $$
  select tell(x.buyer_id, 'shop.open', '', s.name) from shops s, (select distinct i.buyer_id from cart_items i join listings l on l.id = i.listing_id where l.shop_id = p_shop) x where s.id = p_shop
$$;
create or replace function vacation_end() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); f timestamptz;
begin
  select vacation_from into f from shops where id = u and vacation_until > clock() for update;
  if f is null then raise exception 'no_vacation'; end if;
  -- Only the days really taken count against the year.
  if f > clock() then
    delete from vacations where shop_id = u and starts_at = f;
    perform tell(buyer_id, 'order.vacation_off', '', '', id) from orders where shop_id = u and status in ('paid', 'preparing');
  else update vacations set ends_at = clock() where shop_id = u and starts_at = f; end if;
  update shops set vacation_from = null, vacation_until = null, vacation_note = '' where id = u;
  if f <= clock() then perform shop_opened(u); end if;
end $$;

/* What nobody did yet: a word before a deadline, and one when it has passed. Each only once. */
create function nudge() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare s settings; r record; t timestamptz := clock();
begin
  select * into s from settings;
  -- In the morning, Bangkok time: the day before, and the day itself. A preview whose clock was moved doesn't wait for the morning.
  if extract(hour from t at time zone 'Asia/Bangkok') >= 9 or s.clock_offset <> '0' then
    perform tell_once(shop_id, 'order.ship_soon', id) from orders where status in ('paid', 'preparing') and bkk(ship_by) = bkk(t) + 1;
    perform tell_once(shop_id, 'order.ship_today', id) from orders where status in ('paid', 'preparing') and bkk(ship_by) = bkk(t) and ship_by > t;
  end if;
  perform tell_once(shop_id, 'order.ship_late', id), tell_once(buyer_id, 'order.late', id) from orders where status in ('paid', 'preparing') and ship_by <= t;
  -- No carrier tells us yet that a parcel is there, so ask.
  perform tell_once(buyer_id, 'shipping.ask', id) from orders where status = 'shipped' and shipped_at <= t - interval '4 days';
  perform tell_once(buyer_id, 'order.receive_soon', id) from orders where status = 'delivered' and delivered_at <= t - make_interval(days => s.auto_receive_days - 2);
  perform tell_once(buyer_id, 'order.guard_soon', id) from orders where status = 'received' and not digital and guard_until <= t + interval '1 day';
  -- Without an account the money can't leave: asked again every three days.
  perform tell(o.buyer_id, 'refund.need_account', '', '', o.id) from refunds f join orders o on o.id = f.order_id where f.status = 'pending' and f.to_account = '' and f.created_at <= t - interval '1 day'
    and not exists (select 1 from notices where user_id = o.buyer_id and kind = 'refund.need_account' and order_id = o.id and at > t - interval '3 days');
  perform tell_once(o.buyer_id, 'refund.late', o.id), tell_once(a.id, 'refund.overdue', o.id) from refunds f join orders o on o.id = f.order_id, people a where a.role = 'admin' and f.status = 'pending' and f.due_at < t;
  perform tell_once(x.who, x.kind, o.id) from disputes d join orders o on o.id = d.order_id, people a, lateral (values (o.buyer_id, 'dispute.late'), (o.shop_id, 'dispute.late'), (a.id, 'dispute.overdue')) x(who, kind)
    where a.role = 'admin' and d.outcome = '' and d.return_state = '' and business_days_after(d.opened_at, 5) < t;
  perform tell(p.shop_id, 'payout.late', '', thb(p.amount_satang)) from payouts p where p.status = 'requested' and p.due_at < t
    and not exists (select 1 from notices where user_id = p.shop_id and kind = 'payout.late' and at >= p.due_at);
  -- A report the artist doesn't answer goes on without them.
  perform tell_once(o.shop_id, 'dispute.wait', o.id) from disputes d join orders o on o.id = d.order_id where d.outcome = '' and d.shop_reply = '' and d.return_state = '' and d.opened_at <= t - interval '1 day';
  for r in select d.id, d.order_id, o.buyer_id from disputes d join orders o on o.id = d.order_id where d.outcome = '' and d.shop_reply = '' and d.return_state = '' and business_days_after(d.opened_at, 2) < t
      and not exists (select 1 from notices where user_id = o.buyer_id and kind = 'dispute.team' and order_id = o.id) loop
    perform tell(r.buyer_id, 'dispute.team', '', '', r.order_id);
    perform tell_admins('dispute.due', '', '', r.order_id);
    perform queue('dispute:' || r.id || ':due', 'line', 'dispute', jsonb_build_object('id', r.order_id));
  end loop;
  perform tell_once(o.buyer_id, 'return.wait', o.id) from disputes d join orders o on o.id = d.order_id join notices n on n.order_id = o.id and n.kind = 'return.asked' where d.outcome = '' and d.return_state = 'asked' and n.at <= t - interval '3 days';
  perform tell_once(o.shop_id, 'return.wait_shop', o.id) from disputes d join orders o on o.id = d.order_id join notices n on n.order_id = o.id and n.kind = 'return.sent' where d.outcome = '' and d.return_state = 'sent' and n.at <= t - interval '5 days';
  perform tell(b.shop_id, 'wallet.bank_ready', '', '') from shop_private b where b.bank_changed_at <= t - make_interval(hours => s.bank_change_hold_hours)
    and exists (select 1 from notices where user_id = b.shop_id and kind = 'security.bank' and at >= b.bank_changed_at)
    and not exists (select 1 from notices where user_id = b.shop_id and kind = 'wallet.bank_ready' and at >= b.bank_changed_at);
  perform tell(id, 'vacation.start', '', '') from shops h where vacation_from <= t and vacation_until > t
    and not exists (select 1 from notices where user_id = h.id and kind = 'vacation.start' and at >= h.vacation_from);
  -- A message nobody opened for a day: by mail, once per conversation until it is read.
  for r in select distinct on (n.user_id, n.from_id) n.id from notices n left join notice_prefs f on f.user_id = n.user_id
    where n.topic = 'chat' and not n.read and n.at <= t - interval '1 day' and not 'chat' = any(coalesce(f.mail_off, '{}')) loop
    perform queue('notice:' || r.id, 'mail', 'notice', jsonb_build_object('id', r.id));
  end loop;
end $$;

create or replace function tick() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record; s settings;
begin
  if not pg_try_advisory_xact_lock(hashtext('mkt_preview.tick')) then return; end if;
  select * into s from settings;
  for r in select id, buyer_id from checkouts where status = 'pending' and expires_at <= clock() loop
    perform 1 from listings where id in (select i.listing_id from order_items i join orders o on o.id = i.order_id where o.checkout_id = r.id) order by id for update;
    perform 1 from checkouts where id = r.id for update;
    perform checkout_drop(r.id, 'expired');
    perform tell(r.buyer_id, 'payment.expired', '', '');
  end loop;
  -- Stripe pays our bank.
  for r in update checkouts set settled_at = clock() where status = 'paid' and settled_at is null and clears_at <= clock() returning total_satang - psp_fee_satang as net loop
    perform post('settle', null, null, jsonb_build_array(jsonb_build_array('bank', r.net), jsonb_build_array('psp', -r.net)));
  end loop;
  -- Nobody said the parcel is there: after ten days we take it that it is, so the artist's money doesn't wait for ever.
  -- The buyer is asked and still has the usual days to report.
  for r in update orders set status = 'delivered', delivered_at = clock() where status = 'shipped' and shipped_at <= clock() - interval '10 days' returning id, buyer_id, shop_id loop
    perform tell(r.buyer_id, 'shipping.assumed', '', '', r.id);
    perform tell(r.shop_id, 'shipping.arrived', '', '', r.id);
  end loop;
  for r in update orders set status = 'received', received_at = delivered_at + make_interval(days => s.auto_receive_days), received_by = 'auto',
             guard_until = delivered_at + make_interval(days => s.auto_receive_days + s.return_guard_days)
           where status = 'delivered' and delivered_at + make_interval(days => s.auto_receive_days) <= clock() returning id, buyer_id, shop_id loop
    perform tell(r.buyer_id, 'order.auto_received', '', '', r.id);
    perform tell(r.shop_id, 'order.auto_shop', '', '', r.id);
  end loop;
  for r in select id from orders where status = 'received' and guard_until <= clock() for update loop perform order_finish(r.id); end loop;
  for r in select o.id from orders o join checkouts c on c.id = o.checkout_id where o.status = 'completed' and o.money = 'held' and c.clears_at <= clock() loop
    perform order_release(r.id);
  end loop;
  for r in update shops set vacation_warned = true where not vacation_warned and vacation_from <= clock()
             and vacation_until > clock() and vacation_until <= clock() + interval '3 days' returning id, vacation_until loop
    perform tell(r.id, 'order.vacation_end', '', day_words(r.vacation_until, (select lang from people where id = r.id)));
  end loop;
  for r in update shops set vacation_from = null, vacation_until = null, vacation_note = '' where vacation_until <= clock() returning id loop
    perform tell(r.id, 'vacation.end', '', '');
    perform shop_opened(r.id);
  end loop;
  perform nudge();
end $$;

create or replace function reset_all() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  truncate settings, people, shops, shop_private, vacations, listings, cart_items, checkouts, orders, order_items, certificates, disputes, refunds,
    payouts, reviews, ledger, provider_events, notices, audit, documents, doc_counters, slips, messages, kyc, notice_prefs, chat_reports restart identity;
  -- What was sent today still counts towards today's limit.
  delete from outbox where sent_at is null or sent_at < now() - interval '1 day';
  update outbox set key = 'old:' || id where key not like 'old:%';
  alter sequence order_no restart;
  insert into settings default values;
end $$;

-- ---------------------------------------------------------------- who may do what
do $$ declare t text; begin
  foreach t in array array['kyc', 'notice_kinds', 'notice_prefs', 'chat_reports'] loop
    execute format('alter table mkt_preview.%I enable row level security', t);
    execute format('revoke all on mkt_preview.%I from public, mkt_anon, mkt_user', t);
    execute format('grant select, insert, update, delete on mkt_preview.%I to mkt_service', t);
    execute format('create policy s on mkt_preview.%I to mkt_service using (true) with check (true)', t);
  end loop;
end $$;
grant select on kyc, notice_prefs, chat_reports to mkt_user;
create policy r on chat_reports for select using (is_admin() or by_id = uid());
create policy r on kyc for select using (shop_id = uid() or is_admin());
create policy r on notice_prefs for select using (user_id = uid());
do $$ declare f regprocedure; begin
  -- New functions are open to everyone until told otherwise: close them all, then open the ones people call.
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('photo_ok', 'photos_ok', 'day_words', 'fill_in', 'tell', 'tell_once', 'prefs_save', 'lang_set',
    'shop_apply', 'shop_edit', 'bank_change', 'payout_account', 'payout_told', 'wallet_orders', 'edition_lock', 'sold_out', 'review_told', 'cart_tidy', 'cart_private', 'certificate_skip', 'message_send', 'offer_send',
    'order_track_fix', 'dispute_open', 'dispute_reply', 'dispute_end', 'return_ask', 'return_send', 'return_confirm', 'shop_refund', 'refund_to', 'refund_account', 'sales_now', 'shop_opened', 'nudge',
    'reason_words', 'name_free', 'decide_reason', 'shop_suspend', 'reference_once', 'identity_lock', 'offer_takes', 'cart_sold', 'file_new', 'certificate_find', 'listing_restore', 'cart_ready', 'cart_shipping', 'checkout_start',
    'thai_address', 'order_address', 'order_stop', 'dispute_add', 'chat_report', 'chat_report_close', 'my_files', 'order_reject', 'shop_facts', 'cart_offer', 'cart_vacation') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function prefs_save(text[], text[]), lang_set(text), shop_apply(jsonb), shop_edit(text, text, text), bank_change(text, text, text), wallet_orders(), cart_tidy(),
  message_send(uuid, uuid, text, uuid, text), offer_send(uuid, text, int, int, uuid), order_track_fix(uuid, text, text), dispute_open(uuid, text, text, text[]), dispute_reply(uuid, text, text[]),
  return_ask(uuid, text), return_send(uuid, text, text), return_confirm(uuid, boolean), shop_refund(uuid), refund_to(uuid, text, text, text), sales_now(),
  name_free(text), my_files(), shop_suspend(uuid, boolean, text), listing_restore(uuid), checkout_start(uuid, text, text, text, int), order_address(uuid, text, text, text), order_stop(uuid, text),
  dispute_add(uuid, text, text[]), chat_report(uuid, uuid, text), chat_report_close(uuid, text), order_reject(uuid, text, boolean), business_days_after(timestamptz, int) to mkt_user;
grant execute on function certificate_find(text), shop_facts(uuid) to mkt_anon, mkt_user;
reset search_path;
