-- Autopilot: LINE jobs, bank slips, receipts, reports and tax reminders. Runs after 001_market.sql.
-- Triggers write to outbox; the edge function market-bot sends what is there (LINE to our admin group, mail by Resend).
set search_path = mkt_preview;

-- Who issues the receipts, and where the bot lives. One row, kept when the preview is cleared.
create table platform (
  id boolean primary key default true check (id),
  legal_name text not null default 'SAMECOR',
  tax_id text not null default '' check (tax_id ~ '^([0-9]{13})?$'),
  address text not null default '',
  form text not null default 'person' check (form in ('person', 'company')),
  site text not null default 'https://samecor-market-preview.vercel.app',
  mail_to text not null default 'support@samecor.com',  -- the preview's people are made up: every mail goes here
  bot_url text not null default '',  -- woken as soon as there is something to send; empty = only by the timer
  line_per_day int not null default 15,
  mail_per_day int not null default 20
);
insert into platform default values;

create table outbox (
  id bigint generated always as identity primary key,
  key text not null unique,  -- the same thing is never sent twice
  channel text not null check (channel in ('line', 'mail')),
  kind text not null,
  data jsonb not null,
  tries int not null default 0,
  taken_at timestamptz,
  sent_at timestamptz,
  error text not null default '',
  created_at timestamptz not null default now()
);
create index on outbox (channel) where sent_at is null;

create table doc_counters (kind text, year int, n int not null, primary key (kind, year));
create table documents (
  id uuid primary key default gen_random_uuid(),
  no text not null unique,
  kind text not null check (kind in ('receipt', 'fee', 'payout', 'refund', 'statement')),
  user_id uuid not null,
  order_id uuid,
  payout_id uuid,
  total_satang int not null,
  data jsonb not null,  -- as printed: later changes to names or addresses don't touch it
  issued_at timestamptz not null
);
create index on documents (user_id);
create index on documents (order_id);

create table slips (
  id uuid primary key default gen_random_uuid(),
  message_id text not null unique,  -- LINE may deliver the same picture twice
  ref text not null default '',
  amount_satang int not null,
  read jsonb not null,
  target text not null default '',  -- 'payout:<id>' or 'refund:<id>' once used
  at timestamptz not null default now()
);
create unique index on slips (ref) where target <> '' and ref <> '';

-- Not called money: that is Postgres's own type and would win.
create function thb(p int) returns text language sql immutable as $$ select '฿' || to_char(p / 100.0, 'FM999,999,990.00') $$;
create function bkk(p timestamptz) returns date language sql immutable as $$ select (p at time zone 'Asia/Bangkok')::date $$;

create function queue(p_key text, p_channel text, p_kind text, p_data jsonb) returns void
language sql security definer set search_path = mkt_preview, pg_temp as
$$ insert into outbox (key, channel, kind, data) values (p_key, p_channel, p_kind, p_data) on conflict (key) do nothing $$;

-- Supabase's pg_net sends after the commit; a database without it waits for the timer.
create function wake() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u text;
begin
  -- Nothing new, nothing to wake for: the bot itself asks for reminders, so waking it for a repeat would never end.
  if not exists (select 1 from fresh) then return null; end if;
  select bot_url into u from platform;
  if u <> '' and to_regnamespace('net') is not null then
    execute 'select net.http_post(url := $1, body := ''{}''::jsonb, timeout_milliseconds := 30000)' using u;
  end if;
  return null;
end $$;
create trigger wake after insert on outbox referencing new table as fresh for each statement execute function wake();

-- ---------------------------------------------------------------- receipts
create function doc_issue(p_kind text, p_user uuid, p_order uuid, p_payout uuid, p_total int, p_data jsonb) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare y int := extract(year from bkk(clock())); c int; d uuid; p platform;
begin
  -- The row lock keeps the numbers without gaps or doubles.
  insert into doc_counters values (p_kind, y, 1) on conflict (kind, year) do update set n = doc_counters.n + 1 returning n into c;
  select * into p from platform;
  insert into documents (no, kind, user_id, order_id, payout_id, total_satang, data, issued_at)
  values (case p_kind when 'receipt' then 'RC' when 'fee' then 'FE' when 'payout' then 'PO' when 'refund' then 'RF' else 'ST' end || '-' || y || '-' || lpad(c::text, 5, '0'),
    p_kind, p_user, p_order, p_payout, p_total,
    p_data || jsonb_build_object('from', jsonb_build_object('name', p.legal_name, 'tax_id', p.tax_id, 'address', p.address),
      'to', (select name from people where id = p_user)), clock()) returning id into d;
  perform queue('doc:' || d, 'mail', 'document', jsonb_build_object('id', d));
end $$;

create function on_order_money() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if old.money = 'none' and new.money = 'held' then
    perform doc_issue('receipt', new.buyer_id, new.id, null, new.total_satang, jsonb_build_object('order', new.no,
      'seller', (select name from shops where id = new.shop_id),
      'lines', (select jsonb_agg(jsonb_build_array(title || case when qty > 1 then ' × ' || qty else '' end, unit_satang * qty) order by title) from order_items where order_id = new.id)
        || case when new.shipping_satang > 0 then jsonb_build_array(jsonb_build_array('Shipping', new.shipping_satang)) else '[]' end));
  elsif old.money = 'held' and new.money = 'released' then
    perform doc_issue('fee', new.shop_id, new.id, null, new.commission_satang, jsonb_build_object('order', new.no,
      'lines', jsonb_build_array(jsonb_build_array('Marketplace commission on ' || thb(new.goods_satang), new.commission_satang))));
  end if;
  return null;
end $$;
create trigger docs after update of money on orders for each row execute function on_order_money();

create function on_payout() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    perform queue('payout:' || new.id, 'line', 'payout', jsonb_build_object('id', new.id));
  elsif old.status = 'requested' and new.status = 'paid' then
    perform doc_issue('payout', new.shop_id, null, new.id, new.amount_satang, jsonb_build_object('reference', new.reference, 'bank', new.bank_label,
      'lines', jsonb_build_array(jsonb_build_array('Transfer from your SAMECOR wallet', new.amount_satang))));
  end if;
  return null;
end $$;
create trigger auto after insert or update of status on payouts for each row execute function on_payout();

create function on_refund() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  if tg_op = 'INSERT' then
    perform queue('refund:' || new.id, 'line', 'refund', jsonb_build_object('id', new.id));
  elsif old.status = 'pending' and new.status = 'sent' then
    select * into o from orders where id = new.order_id;
    perform doc_issue('refund', o.buyer_id, o.id, null, new.amount_satang, jsonb_build_object('order', o.no, 'reference', new.reference,
      'cancels', (select no from documents where kind = 'receipt' and order_id = o.id),
      'lines', jsonb_build_array(jsonb_build_array('Refund for ' || o.no, new.amount_satang))));
  end if;
  return null;
end $$;
create trigger auto after insert or update of status on refunds for each row execute function on_refund();

create function on_shop() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if new.status = 'in_review' and old.status <> 'in_review' then
    perform queue('shop:' || new.id || ':' || clock(), 'line', 'shop', jsonb_build_object('id', new.id));
  end if;
  return null;
end $$;
create trigger auto after update of status on shops for each row execute function on_shop();

create function on_dispute() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if tg_op = 'INSERT' or (new.shop_reply <> '' and old.shop_reply = '') then
    perform queue('dispute:' || new.id || case when tg_op = 'INSERT' then '' else ':reply' end, 'line', 'dispute', jsonb_build_object('id', new.order_id));
  end if;
  return null;
end $$;
create trigger auto after insert or update of shop_reply on disputes for each row execute function on_dispute();

create function on_notice() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform queue('double:' || new.body, 'line', 'text', jsonb_build_object('title', new.title, 'body', new.body));
  return null;
end $$;
create trigger auto after insert on notices for each row when (new.kind = 'payment.double') execute function on_notice();

-- ---------------------------------------------------------------- work waiting for us, reports, tax
create function todo() returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select jsonb_build_object(
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'who', s.name, 'amount', p.amount_satang, 'bank', p.bank_label, 'due', p.due_at, 'since', p.requested_at,
        'late', p.due_at < clock()) order by p.due_at), '[]') from payouts p join shops s on s.id = p.shop_id where p.status = 'requested'),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'who', b.name, 'amount', r.amount_satang, 'order', o.no, 'since', r.created_at) order by r.created_at), '[]')
        from refunds r join orders o on o.id = r.order_id join people b on b.id = o.buyer_id where r.status = 'pending'),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'who', s.name, 'bio', s.bio, 'bank', b.bank_name || ' ••' || b.account_last4 || ' ' || b.account_name) order by s.name), '[]')
        from shops s join shop_private b on b.shop_id = s.id where s.status = 'in_review'),
    'disputes', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'who', b.name || ' → ' || s.name, 'order', o.no, 'amount', o.total_satang, 'reason', d.reason, 'detail', d.detail,
        'reply', d.shop_reply, 'since', d.opened_at) order by d.opened_at), '[]')
        from disputes d join orders o on o.id = d.order_id join people b on b.id = o.buyer_id join shops s on s.id = o.shop_id where d.outcome = ''),
    'late', (select count(*) from orders where status in ('paid', 'preparing') and ship_by < clock()),
    'bank', balance('bank'))
$$;

/* Income is counted when a commission becomes ours (order finished, Stripe cleared), days in Bangkok time. */
create function report(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  with l as (select * from ledger where bkk(at) between p_from and p_to), o as (select * from orders where bkk(paid_at) between p_from and p_to)
  select jsonb_build_object('from', p_from, 'to', p_to,
    'orders', (select count(*) from o), 'sales', (select coalesce(sum(total_satang), 0) from o),
    'commission', (select coalesce(-sum(amount_satang), 0) from l where account = 'commission'),
    'stripe', (select coalesce(sum(amount_satang), 0) from l where account = 'psp_fee'),
    'refunds', (select coalesce(sum(amount_satang), 0) from l where kind = 'refund_sent' and account = 'refund_payable'),
    'payouts', (select coalesce(sum(amount_satang), 0) from l where kind = 'payout_paid' and account = 'payout_pending'),
    'top', (select jsonb_build_object('title', i.title, 'n', sum(i.qty)) from order_items i join o on o.id = i.order_id group by i.title order by sum(i.qty) desc, i.title limit 1))
$$;

create function tax_year(p_year int) returns jsonb language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
begin
  if uid() is not null then perform need_admin(); end if;
  return jsonb_build_object('year', p_year, 'vat_from', 180000000,
    'total', report(make_date(p_year, 1, 1), make_date(p_year, 12, 31)),
    'months', (select jsonb_agg(report(d::date, (d + interval '1 month - 1 day')::date) order by d) from generate_series(make_date(p_year, 1, 1)::timestamp, make_date(p_year, 12, 1), interval '1 month') d));
end $$;

/* An artist's month: what the wallet had, what came in and went out, what is left. Money still held for open orders is not in it. */
create function statement_issue(p_shop uuid, p_from date, p_to date) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare s0 int; sales int; ship int; fee int; paid int; s1 int;
begin
  if exists (select 1 from documents where kind = 'statement' and user_id = p_shop and data->>'to_day' = p_to::text) then return; end if;
  -- 'seller_available' is what we owe, so it is stored as minus. A withdrawal asked for but not sent has left the wallet already.
  select coalesce(-sum(amount_satang) filter (where bkk(at) < p_from), 0), coalesce(-sum(amount_satang), 0) into s0, s1
    from ledger where account = 'seller_available' and shop_id = p_shop and bkk(at) <= p_to;
  select coalesce(sum(o.goods_satang), 0), coalesce(sum(o.shipping_satang), 0), coalesce(sum(o.commission_satang), 0) into sales, ship, fee
    from orders o join ledger l on l.order_id = o.id and l.kind = 'release' and l.account = 'seller_available' where o.shop_id = p_shop and bkk(l.at) between p_from and p_to;
  paid := s0 + sales + ship - fee - s1;
  if s0 = 0 and s1 = 0 and sales = 0 and paid = 0 then return; end if;
  perform doc_issue('statement', p_shop, null, null, s1, jsonb_build_object('from_day', p_from, 'to_day', p_to, 'lines', jsonb_build_array(
    jsonb_build_array('Balance brought forward', s0), jsonb_build_array('Works sold', sales), jsonb_build_array('Shipping', ship),
    jsonb_build_array('SAMECOR commission', -fee), jsonb_build_array('Withdrawals', -paid))));
end $$;

/* What the calendar brings. Asked every ten minutes; each key goes out once. */
create function remind() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record; t date := bkk(clock()); y int := extract(year from t); md text := to_char(t, 'MM-DD'); j jsonb := todo(); earned bigint; person boolean;
begin
  for r in select id from shops where status in ('approved', 'suspended') order by id loop
    perform statement_issue(r.id, (date_trunc('month', t::timestamp) - interval '1 month')::date, date_trunc('month', t::timestamp)::date - 1);
  end loop;
  if extract(hour from clock() at time zone 'Asia/Bangkok') < 9 then return; end if;
  -- Today's requests had their own card already; the list is for what has waited since yesterday or longer.
  if j->'shops' <> '[]' or exists (select 1 from jsonb_array_elements((j->'payouts') || (j->'refunds') || (j->'disputes')) x where bkk((x->>'since')::timestamptz) < t) then
    perform queue('todo:' || t, 'line', 'todo', '{}');
  end if;
  -- Two weeks without a sale or a transfer: nothing to say. The monthly one always comes.
  if extract(isodow from t) = 1 and exists (select 1 from ledger where bkk(at) between t - 14 and t - 1 and order_id is not null) then
    perform queue('week:' || t, 'line', 'report', jsonb_build_object('title', 'รายงานประจำสัปดาห์', 'now', report(t - 7, t - 1), 'before', report(t - 14, t - 8)));
  end if;
  if extract(day from t) = 1 then
    perform queue('month:' || t, 'line', 'report', jsonb_build_object('title', 'รายงานประจำเดือน',
      'now', report((t - interval '1 month')::date, t - 1), 'before', report((t - interval '2 months')::date, (t - interval '1 month')::date - 1)));
  end if;
  select coalesce(-sum(amount_satang), 0) into earned from ledger where account = 'commission' and extract(year from bkk(at)) = y;
  if earned > 180000000 then
    perform queue('vat:over:' || y, 'line', 'tax', jsonb_build_object('title', 'รายได้เกิน ฿1.8 ล้านแล้ว', 'body', 'ต้องยื่นจดทะเบียน VAT (ภ.พ.01) ภายใน 30 วันนับจากวันที่เกิน'));
  elsif earned > 144000000 then
    perform queue('vat:near:' || y, 'line', 'tax', jsonb_build_object('title', 'รายได้ถึง 80% ของเกณฑ์ VAT', 'body', 'เกิน ฿1.8 ล้านต่อปีเมื่อไร ต้องจด VAT ภายใน 30 วัน เริ่มคุยกับนักบัญชีได้เลย'));
  end if;
  select form = 'person' into person from platform;
  if person and md >= '09-01' and md <= '09-30' then
    perform queue('pnd94:' || y || case when md >= '09-20' then ':last' else '' end, 'line', 'tax',
      jsonb_build_object('title', 'ถึงรอบยื่น ภ.ง.ด.94', 'body', 'ภาษีครึ่งปี รายได้ ม.ค.–มิ.ย. ยื่นภายใน 30 ก.ย.', 'sum', report(make_date(y, 1, 1), make_date(y, 6, 30))));
  elsif person and md >= '01-05' and md <= '03-31' then
    perform queue('pnd90:' || y || case when md >= '03-15' then ':last' else '' end, 'line', 'tax',
      jsonb_build_object('title', 'ถึงรอบยื่น ภ.ง.ด.90', 'body', 'ภาษีทั้งปี ' || y - 1 || ' ยื่นภายใน 31 มี.ค.', 'sum', report(make_date(y - 1, 1, 1), make_date(y - 1, 12, 31))));
  end if;
end $$;

-- ---------------------------------------------------------------- for the bot
/* Takes what is waiting, so two runs at once never send the same thing. A run that died gives it back after 5 minutes. */
create function outbox_take(p_channel text, p_max int) returns setof outbox language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare room int;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_preview.outbox'));
  -- The LINE and mail plans are shared with samecor.com: a busy test day must not use them up.
  select case p_channel when 'line' then line_per_day else mail_per_day end
    - (select count(*) from outbox where channel = p_channel and bkk(coalesce(sent_at, taken_at)) = bkk(now()))::int into room from platform;
  return query update outbox set taken_at = now(), tries = tries + 1
    where id in (select id from outbox where channel = p_channel and sent_at is null and tries < 5 and (taken_at is null or taken_at < now() - interval '5 minutes')
      order by kind in ('todo', 'report', 'tax') desc, id limit greatest(0, least(p_max, room))) returning *;
end $$;
create function outbox_done(p_ids bigint[], p_error text) returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ update outbox set sent_at = case when p_error = '' then now() end, error = left(p_error, 300) where id = any(p_ids) $$;

/* The bot acts as our admin, so every rule and the audit log stay the same as on the page. */
create function as_admin() returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ select set_config('mkt.user', (select id::text from people where role = 'admin' order by id limit 1), true) $$;

create function plain_name(p text) returns text language sql immutable as
$$ select lower(regexp_replace(regexp_replace(coalesce(p, ''), '^\s*(นางสาว|น\.\s?ส\.|นาย|นาง|mr\.?|mrs\.?|ms\.?|miss|บจก\.?|บริษัท)\s*', '', 'i'), '[^[:alnum:]ก-๙]', '', 'g')) $$;

create function slip_use(p_slip uuid, p_target text) returns text language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare s slips; k text := split_part(p_target, ':', 1); v uuid := split_part(p_target, ':', 2)::uuid; amount int; r text;
begin
  select * into s from slips where id = p_slip for update;
  if s.id is null or s.target <> '' then raise exception 'slip_used'; end if;
  if s.ref <> '' and exists (select 1 from slips where ref = s.ref and target <> '') then raise exception 'slip_used'; end if;
  if k = 'payout' then select amount_satang into amount from payouts where id = v and status = 'requested';
  elsif k = 'refund' then select amount_satang into amount from refunds where id = v and status = 'pending'; end if;
  if amount is null then raise exception 'wrong_status'; end if;
  if amount <> s.amount_satang then raise exception 'slip_amount'; end if;
  perform as_admin();
  r := coalesce(nullif(s.ref, ''), 'LINE-' || left(s.id::text, 8));
  if k = 'payout' then perform payout_close(v, true, r); else perform refund_sent(v, r); end if;
  update slips set target = p_target where id = p_slip;
  return r;
end $$;

/* A slip as read from the picture. Closes the one job it clearly belongs to; otherwise says which ones to choose from.
   read: { amount (satang), ref, name, account (digits that show), at } */
create function slip_in(p_message text, p_read jsonb) returns jsonb language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare sid uuid; amt int := (p_read->>'amount')::int; r text := left(coalesce(p_read->>'ref', ''), 60); who text := plain_name(p_read->>'name');
  digits text := regexp_replace(coalesce(p_read->>'account', ''), '[^0-9]', '', 'g'); jobs jsonb; j jsonb;
begin
  insert into slips (message_id, ref, amount_satang, read) values (p_message, r, amt, p_read) on conflict (message_id) do nothing returning id into sid;
  if sid is null then return jsonb_build_object('state', 'seen'); end if;
  if r <> '' and exists (select 1 from slips where ref = r and target <> '') then return jsonb_build_object('state', 'used', 'ref', r); end if;
  select coalesce(jsonb_agg(x), '[]') into jobs from (
    select 'payout:' || p.id as target, s.name as who, p.bank_label as bank, p.amount_satang as amount, b.account_name as holder, b.account_last4 as last4, p.requested_at as since
      from payouts p join shops s on s.id = p.shop_id join shop_private b on b.shop_id = p.shop_id where p.status = 'requested' and p.amount_satang = amt
    union all select 'refund:' || f.id, c.name, o.no, f.amount_satang, c.name, '', f.created_at
      from refunds f join orders o on o.id = f.order_id join people c on c.id = o.buyer_id where f.status = 'pending' and f.amount_satang = amt) x;
  if jsonb_array_length(jobs) = 0 then
    return jsonb_build_object('state', 'none', 'amount', amt);
  end if;
  j := jobs->0;
  -- By itself only when nothing is in doubt: one job of that amount, a reference, and the receiver's name or account fits.
  -- Banks hide the account's last digit or show it, so three of the four are enough next to the amount.
  -- A slip older than the request belongs to something else (the preview's clock is turned by hand, so not checked there).
  if jsonb_array_length(jobs) = 1 and length(r) >= 8
     and ((select mode from settings) = 'test' or nullif(p_read->>'at', '')::timestamptz >= (j->>'since')::timestamptz - interval '10 minutes') and (
       (length(who) >= 4 and length(plain_name(j->>'holder')) >= 4 and (starts_with(plain_name(j->>'holder'), who) or starts_with(who, plain_name(j->>'holder'))))
       or (j->>'last4' <> '' and length(digits) >= 3 and (right(digits, 4) = j->>'last4' or right(digits, 3) = left(j->>'last4', 3)))) then
    return jsonb_build_object('state', 'closed', 'job', j, 'ref', slip_use(sid, j->>'target'));
  end if;
  return jsonb_build_object('state', 'choose', 'slip', sid, 'jobs', jobs, 'amount', amt, 'name', p_read->>'name');
end $$;

create function platform_save(p jsonb) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  if length(trim(coalesce(p->>'legal_name', ''))) < 2 then raise exception 'missing_fields'; end if;
  if coalesce(p->>'tax_id', '') !~ '^([0-9]{13})?$' then raise exception 'tax_id_13'; end if;
  update platform set legal_name = trim(p->>'legal_name'), tax_id = coalesce(p->>'tax_id', ''), address = trim(coalesce(p->>'address', '')),
    form = case when p->>'form' = 'company' then 'company' else 'person' end;
  perform note('platform_save', '');
end $$;

/* As in 001, and clears what this file added. Who we are (platform) stays. */
create or replace function reset_all() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  truncate settings, people, shops, shop_private, vacations, listings, cart_items, checkouts, orders, order_items, certificates, disputes, refunds,
    payouts, reviews, ledger, provider_events, notices, audit, documents, doc_counters, slips restart identity;
  -- What was sent today still counts towards today's limit.
  delete from outbox where sent_at is null or sent_at < now() - interval '1 day';
  update outbox set key = 'old:' || id where key not like 'old:%';
  alter sequence order_no restart;
  insert into settings default values;
end $$;

-- ---------------------------------------------------------------- who may do what
do $$ declare t text; begin
  foreach t in array array['platform', 'outbox', 'doc_counters', 'documents', 'slips'] loop
    execute format('alter table mkt_preview.%I enable row level security', t);
    execute format('revoke all on mkt_preview.%I from public, mkt_anon, mkt_user', t);
    execute format('grant select, insert, update, delete on mkt_preview.%I to mkt_service', t);
    execute format('create policy s on mkt_preview.%I to mkt_service using (true) with check (true)', t);
  end loop;
end $$;
grant select on documents to mkt_user;
grant select (id, legal_name, tax_id, address, form) on platform to mkt_user;
create policy r on documents for select using (user_id = uid() or is_admin());
create policy r on platform for select using (is_admin());
revoke execute on all functions in schema mkt_preview from public;
grant execute on all functions in schema mkt_preview to mkt_service;
grant execute on function tax_year(int), platform_save(jsonb) to mkt_user;
