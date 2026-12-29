-- Cards beside PromptPay, codes that take something off the shipping, and a bill that says who pays what. Runs after 008_part_refund.sql.
-- The artist gets the same however the buyer pays and whatever code they use: both come out of our share.
set search_path = mkt_preview;

-- What Stripe charges, before VAT. Kept as settings: the bill and the tests read them from here.
alter table settings add column qr_bps int not null default 165, add column card_bps int not null default 365,
  add column card_fixed_satang int not null default 1000, add column fee_vat_bps int not null default 700;
alter table shops add column card boolean not null default true; -- the artist takes cards
alter table checkouts add column method text check (method in ('qr', 'card')), add column code text not null default '';
-- fee: what taking the payment costs. help: the part of it we pay. off: the part of the shipping a code pays.
alter table orders add column fee_satang int not null default 0, add column help_satang int not null default 0, add column off_satang int not null default 0, add column code text not null default '';
alter table orders add constraint orders_bill check (off_satang between 0 and shipping_satang + back_ship_satang and help_satang between 0 and fee_satang);
alter table orders add column paid_satang int generated always as (goods_satang + shipping_satang - off_satang + fee_satang - help_satang) stored;
alter table refunds add column to_card boolean not null default false, add column from_psp boolean not null default false;
alter table ledger drop constraint ledger_account_check, add constraint ledger_account_check check (account in ('psp', 'bank', 'seller_held', 'seller_available', 'payout_pending',
  'refund_payable', 'commission_pending', 'commission', 'psp_fee', 'owner_reserve', 'promo'));

create table codes (
  code text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  off_satang int not null check (off_satang > 0),
  min_satang int not null default 0 check (min_satang >= 0), -- of works, before shipping
  uses int check (uses > 0),                                  -- in all; null = no limit. Each member once.
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null
);
create function code_save(p_code text, p_off int, p_min int, p_uses int, p_days int, p_again boolean default false) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare c text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  perform need_admin();
  if c !~ '^[A-Z0-9]{3,20}$' then raise exception 'code_letters'; end if;
  if coalesce(p_off, 0) <= 0 or coalesce(p_min, -1) < 0 or p_uses <= 0 or p_days <= 0 then raise exception 'missing_fields'; end if;
  if not p_again and exists (select 1 from codes where code = c) then raise exception 'code_exists'; end if;
  insert into codes values (c, p_off, p_min, p_uses, clock() + make_interval(days => p_days), true, clock())
    on conflict (code) do update set off_satang = excluded.off_satang, min_satang = excluded.min_satang, uses = excluded.uses, ends_at = excluded.ends_at, active = true;
  perform note('code_save', c);
end $$;
create function code_stop(p_code text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin perform need_admin(); update codes set active = false where code = p_code; perform note('code_stop', p_code); end $$;
create function shop_card(p_on boolean) returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ update shops set card = p_on where id = need_shop() $$;

/* The bill for an amount. PromptPay: we pay the whole fee. Card: we pay as much as PromptPay would have cost us, the buyer the rest.
   The card fee is a share of what is charged, itself included, so the total is worked out backwards. */
create function bill_quote(p_goods int, p_ship int, p_method text, p_code text default '') returns table (off int, fee int, help int, total int, wrong text, need int)
language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
declare s settings; c codes; k text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')); base int; v numeric;
begin
  select * into s from settings;
  v := 1 + s.fee_vat_bps / 10000.0; off := 0; wrong := '';
  -- An order that was cancelled or refunded gives its code back.
  if k <> '' then
    select * into c from codes where code = k and active and (ends_at is null or ends_at > clock());
    if c.code is null then wrong := 'code_unknown';
    elsif p_ship = 0 then wrong := 'code_no_shipping';
    elsif p_goods < c.min_satang then wrong := 'code_minimum'; need := c.min_satang;
    elsif exists (select 1 from orders where buyer_id = uid() and code = k and money in ('held', 'released')) then wrong := 'code_used';
    elsif c.uses <= (select count(distinct k2.id) from checkouts k2 join orders x on x.checkout_id = k2.id where k2.code = k and (k2.status = 'pending' or x.money in ('held', 'released')) and k2.buyer_id is distinct from uid()) then wrong := 'code_gone';
    else off := least(c.off_satang, p_ship); end if;
  end if;
  base := p_goods + p_ship - off;
  help := round(base * s.qr_bps / 10000.0 * v);
  if p_method = 'card' then
    total := round((base - help + s.card_fixed_satang * v) / (1 - s.card_bps / 10000.0 * v));
    fee := total - base + help;
  else fee := help; total := base; end if;
  return next;
end $$;

/* checkout_start, with a way to pay and a code. p_total is what the page showed: anything else stops here. */
create function checkout_pay(p_request uuid, p_name text, p_phone text, p_address text, p_total int, p_method text, p_code text default '') returns uuid
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare id_ uuid := checkout_start(p_request, p_name, p_phone, p_address, null); c checkouts; q record; o record; g int; h int; n int; i int := 0; left_off int; left_fee int; left_help int; x int; y int; z int;
begin
  select * into c from checkouts where id = id_;
  if c.method is not null then return id_; end if;
  if p_method not in ('qr', 'card') then raise exception 'missing_fields'; end if;
  if p_method = 'card' and exists (select 1 from orders join shops s on s.id = shop_id where checkout_id = id_ and not s.card) then raise exception 'card_off'; end if;
  if coalesce(p_code, '') <> '' then perform pg_advisory_xact_lock(hashtext('mkt_preview.code')); end if;
  select sum(goods_satang), sum(shipping_satang), count(*) into g, h, n from orders where checkout_id = id_;
  select * into q from bill_quote(g, h, p_method, p_code);
  if q.wrong <> '' then raise exception '%', q.wrong; end if;
  if p_total is distinct from q.total then raise exception 'cart_changed'; end if;
  -- One bill over several artists: each order carries its share, the last one what rounding leaves.
  left_off := q.off; left_fee := q.fee; left_help := q.help;
  for o in select * from orders where checkout_id = id_ order by shipping_satang, no loop
    i := i + 1;
    if i = n then x := left_off; y := left_fee; z := left_help;
    else x := floor(q.off::numeric * o.shipping_satang / greatest(h, 1)); y := floor(q.fee::numeric * (o.total_satang - x) / greatest(g + h - q.off, 1)); z := least(y, floor(q.help::numeric * (o.total_satang - x) / greatest(g + h - q.off, 1))); end if;
    update orders set off_satang = x, fee_satang = y, help_satang = z, code = case when x > 0 then upper(regexp_replace(p_code, '\s', '', 'g')) else '' end where id = o.id;
    left_off := left_off - x; left_fee := left_fee - y; left_help := left_help - z;
  end loop;
  update checkouts set method = p_method, code = case when q.off > 0 then upper(regexp_replace(p_code, '\s', '', 'g')) else '' end, total_satang = q.total where id = id_;
  return id_;
end $$;

-- ---------------------------------------------------------------- the books
select patch('payment_succeeded(text, uuid, text, integer, text, integer, timestamptz)', 'for o in select * from orders where checkout_id = c.id order by no loop',
  '-- What the code took off is ours to pay; what the buyer added for a card pays part of Stripe''s fee.
  for o in select * from orders where checkout_id = c.id order by no loop
    perform post(''bill'', o.shop_id, o.id, jsonb_build_array(jsonb_build_array(''promo'', o.off_satang), jsonb_build_array(''psp_fee'', o.help_satang - o.fee_satang), jsonb_build_array(''psp'', o.fee_satang - o.help_satang - o.off_satang)));');
create or replace function order_refund(p_order uuid, p_status text, p_reason text, p_restock boolean) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if o.money <> 'held' then raise exception 'money_not_held'; end if;
  -- The buyer gets what they paid: not the part a code paid, but also what a card cost them.
  perform post('refund', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('seller_held', o.net_satang), jsonb_build_array('commission_pending', o.commission_satang),
    jsonb_build_array('promo', -o.off_satang), jsonb_build_array('psp_fee', o.fee_satang - o.help_satang), jsonb_build_array('refund_payable', -o.paid_satang)));
  insert into refunds (order_id, amount_satang, created_at) values (o.id, o.paid_satang, clock());
  update orders set status = p_status, money = 'refunded', closed_reason = p_reason where id = o.id;
  if p_restock then
    update listings l set sold = l.sold - i.qty from order_items i where i.order_id = o.id and l.id = i.listing_id;
  end if;
  update certificates set status = 'void', gone = not p_restock where order_item_id in (select id from order_items where order_id = o.id);
  perform tell(o.buyer_id, 'refund.started', '', '', o.id);
  if exists (select 1 from refunds where order_id = o.id and not to_card) then perform tell_admins('refund.todo', '', '', o.id); end if;
end $$;
-- A code already paid for shipping can't be given back as money.
create or replace function part_quote(p_order uuid, p_pieces jsonb, p_level int) returns table (back int, ship int) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select case when p_level is null then (goods + greatest(least(paid - rest, paid - off), 0))::int else round(goods * p_level / 100.0)::int end, case when p_level is null then greatest(least(paid - rest, paid - off), 0)::int else 0 end from (
    select (select sum(i.unit_satang * x.qty) from jsonb_to_recordset(p_pieces) x(id uuid, qty int) join order_items i on i.id = x.id and i.order_id = p_order) goods,
        (select shipping_satang from orders where id = p_order) paid, (select off_satang from orders where id = p_order) off,
        -- The pieces that did come, sent on their own: the dearest at its full price, the others at their extra-piece price.
        (select coalesce(sum(n * ship_more) + (array_agg(ship_one - ship_more order by ship_one desc, listing_id))[1], 0)
           from (select i.*, i.qty - coalesce((select x.qty from jsonb_to_recordset(p_pieces) x(id uuid, qty int) where x.id = i.id), 0) n from order_items i where i.order_id = p_order) z where n > 0) rest) y
$$;
-- A refund note says what for, and of how much.
do $$ declare d text := pg_get_functiondef('mkt_preview.on_refund()'::regprocedure); was text := '''lines'', jsonb_build_array(jsonb_build_array(''Refund for '' || o.no, new.amount_satang))'; begin
  if position(was in d) = 0 then raise exception 'on_refund is not the one from 005'; end if;
  execute replace(d, was, '''seller'', (select name from shops where id = o.shop_id), ''why'', case when o.money = ''refunded'' then reason_words(o.closed_reason, ''en'')
        else (select case when reason = ''missing'' then ''Missing pieces'' else coalesce(paid_level, offer_level, part_level) || ''% of the work, it came damaged'' end from disputes where order_id = o.id) end,
      ''works'', (select string_agg(title || case when qty > 1 then '' × '' || qty else '''' end, '', '' order by title) from order_items where order_id = o.id),
      ''lines'', jsonb_build_array(jsonb_build_array(case when o.money = ''refunded'' then ''Everything paid for '' else ''Part of '' end || o.no, new.amount_satang))');
end $$;
select patch('part_pay(uuid, text)', 'perform tell_admins(''refund.todo'', '''', '''', p_order);', 'if exists (select 1 from refunds where order_id = p_order and not to_card) then perform tell_admins(''refund.todo'', '''', '''', p_order); end if;');
/* Sold: works and shipping of what was paid for in these days. Refunded: the part of any sale given back in these days, whether the transfer has gone out or not. */
create or replace function report(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  with l as (select * from ledger where bkk(at) between p_from and p_to), o as (select * from orders where bkk(paid_at) between p_from and p_to),
    b as (select case when x.money = 'refunded' then x.total_satang else x.back_satang end n from refunds f join orders x on x.id = f.order_id where bkk(f.created_at) between p_from and p_to),
    t as (select (select coalesce(sum(amount_satang), 0) from refunds where bkk(created_at) between p_from and p_to) cash, (select coalesce(sum(total_satang + back_satang), 0) from o) sales, (select coalesce(sum(n), 0) from b) back)
  select jsonb_build_object('from', p_from, 'to', p_to,
    'orders', (select count(*) from o), 'sales', t.sales, 'refunds', t.back, 'cash', t.cash, 'net', t.sales - t.back,
    'commission', (select coalesce(-sum(amount_satang), 0) from l where account = 'commission'),
    'stripe', (select coalesce(sum(amount_satang), 0) from l where account = 'psp_fee'),
    'codes', (select coalesce(sum(amount_satang), 0) from l where account = 'promo'),
    'payouts', (select coalesce(sum(amount_satang), 0) from l where kind = 'payout_paid' and account = 'payout_pending'),
    'top', (select jsonb_build_object('title', i.title, 'n', sum(i.qty)) from order_items i join o on o.id = i.order_id where o.money <> 'refunded' group by i.title order by sum(i.qty) desc, i.title limit 1)) from t
$$;

-- ---------------------------------------------------------------- refunds to a card: Stripe sends them, nobody has to
create or replace function refund_account() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select c.method from orders o join checkouts c on c.id = o.checkout_id where o.id = new.order_id) = 'card' then
    new.to_card := true; new.to_bank := 'Card'; new.due_at := business_days_after(clock(), 3);
    return new;
  end if;
  select r.to_bank, r.to_name, r.to_account into new.to_bank, new.to_name, new.to_account from refunds r join orders o on o.id = r.order_id
    where r.to_account <> '' and o.buyer_id = (select buyer_id from orders where id = new.order_id) order by r.created_at desc limit 1;
  new.to_bank := coalesce(new.to_bank, ''); new.to_name := coalesce(new.to_name, ''); new.to_account := coalesce(new.to_account, '');
  if new.to_account <> '' then new.due_at := business_days_after(clock(), 3); end if;
  return new;
end $$;
create function refund_card_done(p_id uuid, p_reference text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r refunds; o orders; early boolean;
begin
  select * into r from refunds where id = p_id and status = 'pending' and to_card for update;
  if not found then return; end if;
  select * into o from orders where id = r.order_id;
  -- Before Stripe has paid us out it takes the money from what it still holds, later from our next payout.
  early := (select settled_at is null from checkouts where id = o.checkout_id for update);
  perform post('refund_sent', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('refund_payable', r.amount_satang), jsonb_build_array(case when early then 'psp' else 'bank' end, -r.amount_satang)));
  update refunds set status = 'sent', reference = p_reference, sent_at = clock(), from_psp = early where id = p_id;
  perform tell(o.buyer_id, 'refund.sent', '', '', o.id);
end $$;
select patch('tick()', 'select id, buyer_id from checkouts where status = ''pending''', 'select id, buyer_id, method from checkouts where status = ''pending''');
select patch('tick()', '''payment.expired'', '''', ''''', 'case when r.method = ''card'' then ''payment.expired_card'' else ''payment.expired'' end, '''', ''''');
select patch('tick()', 'returning total_satang - psp_fee_satang as net', 'returning total_satang - psp_fee_satang
      - coalesce((select sum(f.amount_satang) from refunds f join orders x on x.id = f.order_id where x.checkout_id = checkouts.id and f.from_psp), 0)::int as net');
select patch('refund_sent(uuid, text)', 'where id = p_id and status = ''pending''', 'where id = p_id and status = ''pending'' and not to_card');
select patch('refund_to(uuid, text, text, text)', 'where order_id = o.id and status = ''pending''', 'where order_id = o.id and status = ''pending'' and not to_card');
select patch('refund_to(uuid, text, text, text)', 'r.status = ''pending'' and r.to_account = ''''', 'r.status = ''pending'' and r.to_account = '''' and not r.to_card');
select patch('nudge()', 'f.status = ''pending'' and f.to_account = ''''', 'f.status = ''pending'' and f.to_account = '''' and not f.to_card');
select patch('todo()', 'where r.status = ''pending''', 'where r.status = ''pending'' and not r.to_card');
select patch('tell(uuid, text, text, text, uuid)', 'o.total_satang', 'o.paid_satang');
select patch('tell(uuid, text, text, text, uuid)', 'trim(to_bank || '' ••'' || right(to_account, 4))', 'case when to_card then ''Visa / Mastercard'' else trim(to_bank || '' ••'' || right(to_account, 4)) end');
select patch('tell(uuid, text, text, text, uuid)', 'select case when to_account = '''' then ''need'' end', 'select case when to_card then ''card'' when to_account = '''' then ''need'' end');
drop function patch(regprocedure, text, text);
insert into notice_kinds values ('payment.expired_card', 'orders', true, false, '/market/cart', 'หมดเวลาจ่ายแล้ว', 'ยังไม่ได้ตัดเงินจากบัตร ถ้ายังอยากได้ กดจ่ายใหม่จากตะกร้า', 'Time to pay ran out', 'Your card was not charged. Still want it? Pay again from your cart'),
  ('refund.started:card', 'money', true, true, '', 'กำลังคืนเงิน {total} เข้าบัตร', '{no} {reason} เข้าบัตรใบเดิม ธนาคารใช้เวลาราว 5–10 วันทำการ', 'We are refunding {total} to your card', '{no} {reason} It goes back to the same card. Banks take about 5 to 10 business days');

/* Receipts say every line: [name, amount, group]. The page folds the groups, the mail lists them. */
create or replace function on_order_money() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare card boolean; l jsonb;
begin
  if old.money = 'none' and new.money = 'held' then
    card := coalesce((select method = 'card' from checkouts where id = new.checkout_id), false);
    l := (select jsonb_agg(jsonb_build_array(title || case when qty > 1 then ' × ' || qty else '' end, unit_satang * qty, 'Works') order by title) from order_items where order_id = new.id);
    if new.shipping_satang > 0 then l := l || jsonb_build_array(jsonb_build_array('Shipping', new.shipping_satang, 'Shipping')); end if;
    if new.off_satang > 0 then l := l || jsonb_build_array(jsonb_build_array('Code ' || new.code, -new.off_satang, 'Code ' || new.code)); end if;
    if new.fee_satang > 0 then l := l || jsonb_build_array(jsonb_build_array(case when card then 'Card payment fee' else 'PromptPay payment fee' end, new.fee_satang, 'Payment fee')); end if;
    if new.help_satang > 0 then l := l || jsonb_build_array(jsonb_build_array(case when card then 'Paid by SAMECOR' else 'PromptPay discount' end, -new.help_satang, 'Payment fee')); end if;
    perform doc_issue('receipt', new.buyer_id, new.id, null, new.paid_satang, jsonb_build_object('order', new.no, 'seller', (select name from shops where id = new.shop_id), 'method', case when card then 'Visa / Mastercard' else 'PromptPay' end,
      'reference', upper(left(new.checkout_id::text, 8)), 'paid_at', new.paid_at, 'lines', l));
  elsif old.money = 'held' and new.money = 'released' then
    perform doc_issue('fee', new.shop_id, new.id, null, new.commission_satang, jsonb_build_object('order', new.no,
      'lines', jsonb_build_array(jsonb_build_array('Marketplace commission on ' || thb(new.goods_satang), new.commission_satang))));
  end if;
  return null;
end $$;

do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', translations restart' in d) = 0 then raise exception 'reset_all is not the one from 007'; end if;
  execute replace(d, ', translations restart', ', translations, codes restart');
end $$;
alter table codes enable row level security;
revoke all on codes from public, mkt_anon, mkt_user;
grant select, insert, update, delete on codes to mkt_service;
grant select on codes to mkt_user;
create policy s on codes to mkt_service using (true) with check (true);
create policy r on codes for select using (is_admin());
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace
      and p.proname in ('code_save', 'code_stop', 'shop_card', 'bill_quote', 'checkout_pay', 'refund_card_done', 'refund_account', 'part_quote') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function code_save(text, int, int, int, int, boolean), code_stop(text), shop_card(boolean), bill_quote(int, int, text, text), checkout_pay(uuid, text, text, text, int, text, text), part_quote(uuid, jsonb, int) to mkt_user;
reset search_path;
