-- The payment popup: change between QR and card, one payment open at a time, money that came in twice, and the card fee in a part refund.
-- After 021_in_place.sql. Everything here is the preview (schema mkt_preview); nothing of samecor.com is touched.
set search_path = mkt_preview;
create function patch(f regprocedure, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f);
begin
  if position(was in d) = 0 then raise exception 'not the version this file expects: %', f; end if;
  execute replace(d, was, now_);
end $$;

-- ---------------------------------------------------------------- one way to pay at a time
-- turn: how often the way to pay was opened again. Stripe is asked once per turn, so an old answer can't come back as a new payment.
alter table checkouts add column turn int not null default 0;
-- Adding a fee to a card with real money waits for Stripe's written word (card rules, 3(e) of the acquirer's terms). Test money only.
create function card_guard() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if new.method = 'card' and (select mode from settings) <> 'test' then raise exception 'card_off'; end if;
  return new;
end $$;
create trigger card_guard before insert or update of method on checkouts for each row execute function card_guard();

/* What this bill comes to by QR and by card. The code's part stays what it was when the bill was made. */
create function checkout_prices(p_id uuid) returns table (method text, base int, fee int, help int, total int, off_by text) language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
declare s settings; b int; v numeric; x text;
begin
  if not exists (select 1 from checkouts where id = p_id and (uid() is null or buyer_id = uid())) then return; end if;
  select * into s from settings;
  v := 1 + s.fee_vat_bps / 10000.0;
  select sum(o.goods_satang + o.shipping_satang - o.off_satang) into b from orders o where o.checkout_id = p_id;
  select string_agg(distinct h.name, ', ') into x from orders o join shops h on h.id = o.shop_id where o.checkout_id = p_id and not h.card;
  base := b; help := round(b::numeric * s.qr_bps / 10000.0 * v);
  method := 'qr'; fee := help; total := b; off_by := case when b > 99999999 then 'too_high' else '' end; return next;
  method := 'card'; total := round((b - help + s.card_fixed_satang * v) / (1 - s.card_bps / 10000.0 * v)); fee := total - b + help; off_by := coalesce(x, case when s.mode <> 'test' then 'not_yet' when total > 99999999 then 'too_high' else '' end); return next;
end $$;

/* Opens a new way to pay. Only our server calls this, and only after Stripe said that p_closed can't be paid any more.
   The works stay held until the same minute as before. */
create function checkout_switch(p_id uuid, p_method text, p_closed text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare c checkouts; q record; o record; n int; i int := 0; left_fee int; left_help int; y int; z int;
begin
  select * into c from checkouts where id = p_id for update;
  if c.id is null then raise exception 'not_found'; end if;
  if c.status <> 'pending' or c.expires_at <= clock() or c.intent_id is distinct from p_closed then raise exception 'wrong_status'; end if;
  select * into q from checkout_prices(p_id) x where x.method = p_method;
  if q.method is null then raise exception 'missing_fields'; end if;
  if q.off_by = 'too_high' then raise exception 'amount_high'; elsif q.off_by <> '' then raise exception 'card_off'; end if;
  select count(*) into n from orders where checkout_id = p_id;
  left_fee := q.fee; left_help := q.help;
  for o in select * from orders where checkout_id = p_id order by shipping_satang, no loop
    i := i + 1;
    if i = n then y := left_fee; z := left_help;
    else y := floor(q.fee::numeric * (o.total_satang - o.off_satang) / greatest(q.base, 1)); z := least(y, floor(q.help::numeric * (o.total_satang - o.off_satang) / greatest(q.base, 1))); end if;
    update orders set fee_satang = y, help_satang = z where id = o.id;
    left_fee := left_fee - y; left_help := left_help - z;
  end loop;
  update checkouts set method = p_method, total_satang = q.total, intent_id = null, intent_open = false, turn = turn + 1 where id = p_id;
end $$;
-- A QR asked for just before the buyer changed to a card must not be written down as the card's payment.
select patch('checkout_intent(uuid, text, boolean)', 'and (intent_id is null or intent_id = p_intent)', 'and (intent_id = p_intent or (intent_id is null and (method is null or (method = ''card'') = (left(p_intent, 3) = ''cs_''))))');

-- ---------------------------------------------------------------- money that came in on top
/* found: Stripe has money that fits no payment, our team says whose it is. pending: it goes back to the buyer by bank transfer. */
create table overpaid (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  checkout_id uuid references checkouts,
  amount_satang int not null check (amount_satang > 0),
  status text not null default 'found' check (status in ('found', 'pending', 'sent', 'none')),
  note text not null default '',
  to_bank text not null default '', to_name text not null default '', to_account text not null default '',
  reference text not null default '',
  due_at timestamptz, clears_at timestamptz not null, settled_at timestamptz, sent_at timestamptz,
  created_at timestamptz not null
);
create function overpaid_book(p_id uuid, p_checkout uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare x overpaid; r record; o uuid;
begin
  update overpaid set checkout_id = p_checkout, status = 'pending' where id = p_id and status = 'found' returning * into x;
  if not found then raise exception 'wrong_status'; end if;
  perform post('overpaid', null, null, jsonb_build_array(jsonb_build_array('psp', x.amount_satang), jsonb_build_array('refund_payable', -x.amount_satang)));
  select id into o from orders where checkout_id = p_checkout order by no limit 1;
  perform tell((select buyer_id from checkouts where id = p_checkout), 'payment.extra', '', thb(x.amount_satang), o);
end $$;
create function overpaid_found(p_event text, p_checkout uuid, p_amount int, p_clears timestamptz, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare i uuid;
begin
  insert into overpaid (event_id, amount_satang, note, clears_at, created_at) values (p_event, p_amount, left(coalesce(p_note, ''), 200), p_clears, clock()) on conflict do nothing returning id into i;
  if i is null then return; end if;
  if p_checkout is not null then perform overpaid_book(i, p_checkout); end if;
  perform tell_admins('payment.double', 'มีเงินเข้าเกิน ต้องคืนลูกค้า', thb(p_amount) || ' · ' || coalesce((select string_agg(no, ', ' order by no) from orders where checkout_id = p_checkout), 'ยังไม่รู้ว่าของใคร') || ' · ' || p_event);
end $$;
/* p_ref: an order number or the payment reference the buyer sees. */
create function overpaid_whose(p_id uuid, p_ref text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare k text := upper(regexp_replace(coalesce(p_ref, ''), '\s', '', 'g')); c uuid; n int;
begin
  perform need_admin();
  if k ~ '^[0-9A-F]{8}$' then select count(*), (array_agg(id))[1] into n, c from checkouts where upper(left(id::text, 8)) = k;
  else select count(*), (array_agg(checkout_id))[1] into n, c from orders where no = k; end if;
  if n <> 1 then raise exception 'not_found'; end if;
  perform overpaid_book(p_id, c);
  perform note('overpaid_whose', k);
end $$;
create function overpaid_none(p_id uuid, p_why text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  if length(trim(coalesce(p_why, ''))) < 3 then raise exception 'reason_needed'; end if;
  update overpaid set status = 'none', note = trim(note || ' · ' || trim(p_why)) where id = p_id and status = 'found';
  if not found then raise exception 'wrong_status'; end if;
  perform note('overpaid_none', p_id::text);
end $$;
create function overpaid_to(p_id uuid, p_bank text, p_name text, p_account text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare a text := regexp_replace(coalesce(p_account, ''), '[^0-9]', '', 'g'); u uuid := need_user();
begin
  if length(trim(coalesce(p_bank, ''))) < 2 or length(trim(coalesce(p_name, ''))) < 2 then raise exception 'missing_fields'; end if;
  if a !~ '^[0-9]{10,15}$' then raise exception 'account_number'; end if;
  update overpaid x set to_bank = trim(p_bank), to_name = trim(p_name), to_account = a, due_at = coalesce(due_at, business_days_after(clock(), 3))
    from checkouts c where x.id = p_id and c.id = x.checkout_id and c.buyer_id = u and x.status = 'pending';
  if not found then raise exception 'not_found'; end if;
  perform tell_admins('overpaid.todo', '', (select thb(amount_satang) from overpaid where id = p_id));
end $$;
create function overpaid_sent(p_id uuid, p_reference text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare x overpaid;
begin
  perform need_admin();
  if length(trim(coalesce(p_reference, ''))) < 4 then raise exception 'reference_needed'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_preview.bank'));
  select * into x from overpaid where id = p_id and status = 'pending' and to_account <> '' for update;
  if not found then raise exception 'wrong_status'; end if;
  if balance('bank') < x.amount_satang then raise exception 'bank_too_low'; end if;
  perform post('overpaid_sent', null, null, jsonb_build_array(jsonb_build_array('refund_payable', x.amount_satang), jsonb_build_array('bank', -x.amount_satang)));
  update overpaid set status = 'sent', reference = trim(p_reference), sent_at = clock() where id = p_id;
  perform tell((select buyer_id from checkouts where id = x.checkout_id), 'payment.extra_sent', '', thb(x.amount_satang), (select id from orders where checkout_id = x.checkout_id order by no limit 1));
  perform note('overpaid_sent', trim(p_reference));
end $$;
insert into notice_kinds (kind, topic, push, mail, path, title, body, title_en, body_en) values
  ('payment.extra', 'money', true, true, '', 'คุณจ่ายเกินมา {text} เราคืนให้เต็ม', '{no} ใส่บัญชีที่ใช้จ่ายในหน้าออเดอร์ เราโอนภายใน 3 วันทำการหลังได้เลขบัญชี', 'You paid {text} too much. You get all of it back', '{no}. Add the account you paid from on the order page. We transfer within 3 business days after that'),
  ('payment.extra_sent', 'money', true, true, '', 'โอนเงินที่จ่ายเกินคืนแล้ว {text}', '{no}', 'We sent {text} back to you', '{no}'),
  ('overpaid.todo', 'money', true, false, '/market/admin', 'โอนคืนเงินที่จ่ายเกิน {text}', 'ลูกค้าใส่บัญชีแล้ว', 'Send back {text} that was paid twice', 'The buyer gave an account');

-- A second payment for the same bill: kept apart from the order and owed to the buyer.
select patch('payment_succeeded(text, uuid, text, integer, text, integer, timestamptz)', 'perform tell_admins(''payment.double'', ''ลูกค้าจ่ายซ้ำ ต้องตรวจ'', p_ref);',
  'perform overpaid_found(p_ref, c.id, p_amount, p_clears, ''second payment'');
      perform post(''psp_fee'', null, null, jsonb_build_array(jsonb_build_array(''psp_fee'', p_fee), jsonb_build_array(''psp'', -p_fee)));
      update overpaid set fee_satang = p_fee where event_id = p_ref;');
alter table overpaid add column fee_satang int not null default 0;
-- It may be for the other way to pay, so for another amount than the one that counted.
select patch('payment_succeeded(text, uuid, text, integer, text, integer, timestamptz)', 'or p_amount <> c.total_satang then', 'or (p_amount <> c.total_satang and not (c.status = ''paid'' and c.provider_ref is distinct from p_ref)) then');
select patch('books_check()', 'from refunds where status = ''pending''), 0)', 'from refunds where status = ''pending''), 0) + coalesce((select sum(amount_satang) from overpaid where status = ''pending''), 0)');
select patch('tick()', 'perform part_tick();', 'for r in update overpaid set settled_at = clock() where status in (''pending'', ''sent'') and settled_at is null and clears_at <= clock() returning amount_satang - fee_satang as net loop
    perform post(''settle'', null, null, jsonb_build_array(jsonb_build_array(''bank'', r.net), jsonb_build_array(''psp'', -r.net)));
  end loop;
  perform part_tick();');

-- ---------------------------------------------------------------- part of a card order refunded: its share of the card fee too
alter table orders add column back_fee_satang int not null default 0;
select patch('part_pay(uuid, text)', 'declare o orders; d disputes; fee int;', 'declare o orders; d disputes; fee int; extra int;');
select patch('part_pay(uuid, text)', 'perform post(''refund'', o.shop_id', 'extra := least(o.fee_satang - o.help_satang, round((o.fee_satang - o.help_satang)::numeric * d.part_satang / greatest(o.total_satang - o.off_satang, 1))::int);
  perform post(''refund'', o.shop_id');
select patch('part_pay(uuid, text)', 'jsonb_build_array(''refund_payable'', -d.part_satang)', 'jsonb_build_array(''psp_fee'', extra), jsonb_build_array(''refund_payable'', -d.part_satang - extra)');
select patch('part_pay(uuid, text)', 'values (o.id, d.part_satang, clock())', 'values (o.id, d.part_satang + extra, clock())');
select patch('part_pay(uuid, text)', 'back_satang = d.part_satang,', 'back_satang = d.part_satang, fee_satang = fee_satang - extra, back_fee_satang = extra,');
-- The refund is made before the order is changed; the refund note is written later, so it finds the fee there.
create or replace function refund_lines(o orders, p_total int) returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce((select jsonb_build_array(jsonb_build_array('Works', part_satang - part_ship_satang)) || case when part_ship_satang > 0 then jsonb_build_array(jsonb_build_array('Shipping', part_ship_satang)) else '[]' end
      || case when o.back_fee_satang > 0 then jsonb_build_array(jsonb_build_array('Card fee, its share', o.back_fee_satang)) else '[]' end from disputes where order_id = o.id and o.money <> 'refunded' and (part_ship_satang > 0 or o.back_fee_satang > 0)),
    jsonb_build_array(jsonb_build_array(case when o.money = 'refunded' then 'Everything paid for ' else 'Part of ' end || o.no, p_total))) $$;
select patch('tell(uuid, text, text, text, uuid)', '''back'', (select thb(part_satang) from', '''back'', (select thb(part_satang + case when side = ''buyer'' then o.back_fee_satang else 0 end) from');
drop function patch(regprocedure, text, text);

do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', kept_codes restart' in d) = 0 then raise exception 'reset_all is not the one from 020'; end if;
  execute replace(d, ', kept_codes restart', ', kept_codes, overpaid restart');
end $$;
alter table overpaid enable row level security;
revoke all on overpaid from public, mkt_anon, mkt_user;
grant select, insert, update, delete on overpaid to mkt_service;
grant select on overpaid to mkt_user;
create policy s on overpaid to mkt_service using (true) with check (true);
create policy r on overpaid for select using (is_admin() or exists (select 1 from checkouts c where c.id = checkout_id and c.buyer_id = uid()));
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace
      and p.proname in ('card_guard', 'checkout_prices', 'checkout_switch', 'overpaid_book', 'overpaid_found', 'overpaid_whose', 'overpaid_none', 'overpaid_to', 'overpaid_sent', 'refund_lines') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function checkout_prices(uuid), overpaid_whose(uuid, text), overpaid_none(uuid, text), overpaid_to(uuid, text, text, text), overpaid_sent(uuid, text) to mkt_user;
reset search_path;
