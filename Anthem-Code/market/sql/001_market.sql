-- SAMECOR marketplace, preview schema. Every table and function lives in mkt_preview, nothing touches the live tables.
-- The same file runs in the tests (PGlite) and in Supabase.
-- It has its own roles: the live site's anon / authenticated / service_role get nothing here, and these get nothing there.
--   mkt_anon  nobody signed in    mkt_user  a person (their id is in the setting mkt.user)    mkt_service  our server
-- NOT in Solo-Code/supabase/migrations on purpose: files there run on production when merged.
--
-- Money is in satang (integer). The ledger is double entry: each txn adds up to 0, debits are positive.
--   psp                 money sitting at Stripe            bank            money in our bank account (incl. reserve)
--   seller_held         owed to an artist, not yet theirs  seller_available  the artist can withdraw it
--   payout_pending      withdrawal asked for               refund_payable  owed back to a buyer
--   commission_pending / commission   our 10 %, before / after the order completes
--   psp_fee             Stripe's cut (ours to pay)         owner_reserve   what the owner put in
do $$ declare r text; begin
  foreach r in array array['mkt_anon', 'mkt_user', 'mkt_service'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema mkt_preview;
grant usage on schema mkt_preview to mkt_anon, mkt_user, mkt_service;
set search_path = mkt_preview;

create table settings (
  id boolean primary key default true check (id),
  mode text not null default 'test' check (mode in ('test', 'live')),
  clock_offset interval not null default '0',
  commission_bps int not null default 1000,
  ship_business_days int not null default 5,
  auto_receive_days int not null default 7,
  return_guard_days int not null default 3,
  reserve_minutes int not null default 30,
  proof_from_satang int not null default 100000,
  min_payout_satang int not null default 50000,
  payout_days int not null default 3,
  bank_change_hold_hours int not null default 72,
  vacation_notice_hours int not null default 24,
  vacation_max_days int not null default 30,
  vacation_year_days int not null default 60
);
insert into settings default values;

create table people (
  id uuid primary key,
  name text not null,
  handle text not null unique,
  role text not null default 'member' check (role in ('member', 'admin'))
);

create table shops (
  id uuid primary key references people,
  name text not null,
  bio text not null default '',
  status text not null default 'invited' check (status in ('invited', 'in_review', 'approved', 'suspended')),
  vacation_from timestamptz,
  vacation_until timestamptz,
  vacation_note text not null default '',
  vacation_warned boolean not null default false
);
-- Only the artist and admins read this one.
create table shop_private (
  shop_id uuid primary key references shops,
  bank_name text not null,
  account_name text not null,
  account_last4 text not null check (account_last4 ~ '^[0-9]{4}$'),
  bank_changed_at timestamptz not null
);
create table vacations (
  id bigint generated always as identity primary key,
  shop_id uuid not null references shops,
  starts_at timestamptz not null,
  ends_at timestamptz not null
);

create table listings (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops,
  kind text not null check (kind in ('original', 'print', 'digital')),
  title text not null check (length(trim(title)) between 1 and 120),
  story text not null default '',
  medium text not null default '',
  size text not null default '',
  image text not null default '',
  file_name text not null default '',
  ai_use text not null default 'none' check (ai_use in ('none', 'assisted', 'generated')),
  price_satang int not null check (price_satang between 2000 and 100000000),
  shipping_satang int not null default 0 check (shipping_satang between 0 and 500000),
  edition_total int check (edition_total between 1 and 10000),
  sold int not null default 0 check (sold >= 0),
  reserved int not null default 0 check (reserved >= 0),
  status text not null default 'active' check (status in ('active', 'hidden', 'removed')),
  created_at timestamptz not null default now(),
  check (kind <> 'original' or edition_total = 1),
  check (kind <> 'digital' or (edition_total is null and shipping_satang = 0)),
  check (edition_total is null or sold + reserved <= edition_total)
);
create index on listings (shop_id);

create table cart_items (
  buyer_id uuid not null references people,
  listing_id uuid not null references listings,
  qty int not null check (qty between 1 and 20),
  added_at timestamptz not null default now(),
  primary key (buyer_id, listing_id)
);

create table checkouts (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references people,
  request_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'cancelled')),
  total_satang int not null,
  ship_name text not null default '',
  ship_phone text not null default '',
  ship_address text not null default '',
  intent_id text,  -- Stripe's PaymentIntent
  intent_open boolean not null default false,  -- we still have to ask Stripe how it ended
  provider_ref text,
  psp_fee_satang int not null default 0,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  paid_at timestamptz,
  clears_at timestamptz,
  settled_at timestamptz,
  unique (buyer_id, request_id)
);

create sequence order_no start 1001;
create table orders (
  id uuid primary key default gen_random_uuid(),
  no text not null unique default 'SC-' || nextval('mkt_preview.order_no'),
  checkout_id uuid not null references checkouts,
  buyer_id uuid not null references people,
  shop_id uuid not null references shops,
  digital boolean not null,
  status text not null default 'unpaid' check (status in
    ('unpaid', 'paid', 'preparing', 'shipped', 'delivered', 'received', 'disputed', 'completed', 'cancelled', 'refunded')),
  money text not null default 'none' check (money in ('none', 'held', 'released', 'refunded')),
  goods_satang int not null,
  shipping_satang int not null,
  total_satang int not null,
  commission_satang int not null,
  net_satang int not null,
  ship_by timestamptz,
  carrier text not null default '',
  tracking text not null default '',
  pack_proof text not null default '',
  insured boolean not null default false,
  paid_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  received_at timestamptz,
  received_by text not null default '' check (received_by in ('', 'buyer', 'auto')),
  guard_until timestamptz,
  completed_at timestamptz,
  closed_reason text not null default '',
  created_at timestamptz not null,
  check (total_satang = goods_satang + shipping_satang),
  check (net_satang = total_satang - commission_satang)
);
create index on orders (buyer_id);
create index on orders (shop_id);
create index on orders (checkout_id);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders,
  listing_id uuid not null references listings,
  title text not null,
  image text not null,
  kind text not null,
  qty int not null,
  unit_satang int not null
);
create index on order_items (order_id);
create index on order_items (listing_id);

create table certificates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  order_item_id uuid not null references order_items,
  listing_id uuid not null references listings,
  edition_no int not null,
  status text not null default 'reserved' check (status in ('reserved', 'valid', 'void')),
  issued_at timestamptz
);
create unique index on certificates (listing_id, edition_no) where status <> 'void';

create table disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders,
  reason text not null check (reason in ('not_arrived', 'damaged', 'not_as_described', 'changed_mind', 'file_problem')),
  detail text not null,
  shop_reply text not null default '',
  outcome text not null default '' check (outcome in ('', 'refund_returned', 'refund_kept', 'release')),
  note text not null default '',
  opened_at timestamptz not null,
  resolved_at timestamptz
);

create table refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders,
  amount_satang int not null check (amount_satang > 0),
  status text not null default 'pending' check (status in ('pending', 'sent')),
  reference text not null default '',
  created_at timestamptz not null,
  sent_at timestamptz
);

create table payouts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops,
  request_id uuid not null,
  amount_satang int not null check (amount_satang > 0),
  bank_label text not null,
  status text not null default 'requested' check (status in ('requested', 'paid', 'rejected')),
  reference text not null default '',
  requested_at timestamptz not null,
  due_at timestamptz not null,
  closed_at timestamptz,
  unique (shop_id, request_id)
);

create table reviews (
  order_item_id uuid primary key references order_items,
  listing_id uuid not null references listings,
  buyer_name text not null,
  stars int not null check (stars between 1 and 5),
  body text not null default '' check (length(body) <= 1000),
  created_at timestamptz not null
);

create table ledger (
  id bigint generated always as identity primary key,
  txn uuid not null,
  kind text not null,
  account text not null check (account in ('psp', 'bank', 'seller_held', 'seller_available', 'payout_pending',
    'refund_payable', 'commission_pending', 'commission', 'psp_fee', 'owner_reserve')),
  shop_id uuid references shops,
  amount_satang int not null check (amount_satang <> 0),
  order_id uuid references orders,
  at timestamptz not null
);
create index on ledger (account, shop_id);

create table provider_events (
  event_id text primary key,
  checkout_id uuid not null references checkouts,
  provider_ref text not null,
  result text not null default '',
  at timestamptz not null
);

create table notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references people,
  kind text not null,
  title text not null,
  body text not null default '',
  order_id uuid references orders,
  read boolean not null default false,
  at timestamptz not null
);
create index on notices (user_id);

create table audit (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target text not null default '',
  detail jsonb not null default '{}',
  at timestamptz not null
);

-- ---------------------------------------------------------------- helpers

create function clock() returns timestamptz language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select now() + clock_offset from settings $$;

create function uid() returns uuid language sql stable set search_path = mkt_preview, pg_temp as
$$ select nullif(current_setting('mkt.user', true), '')::uuid $$;

create function is_admin() returns boolean language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select exists (select 1 from people where id = uid() and role = 'admin') $$;

create function need_user() returns uuid language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
begin
  if not exists (select 1 from people where id = uid()) then raise exception 'sign_in'; end if;
  return uid();
end $$;

create function need_admin() returns uuid language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
begin
  if not is_admin() then raise exception 'admin_only'; end if;
  return uid();
end $$;

create function need_shop() returns uuid language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
begin
  if not exists (select 1 from shops where id = uid() and status = 'approved') then raise exception 'shop_not_approved'; end if;
  return uid();
end $$;

create function business_days_after(p_from timestamptz, p_days int) returns timestamptz language plpgsql stable set search_path = mkt_preview, pg_temp as $$
declare d timestamptz := p_from; n int := 0;
begin
  while n < p_days loop
    d := d + interval '1 day';
    if extract(isodow from d at time zone 'Asia/Bangkok') < 6 then n := n + 1; end if;
  end loop;
  return d;
end $$;

create function on_vacation(p_shop uuid) returns boolean language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select exists (select 1 from shops where id = p_shop and vacation_from <= clock() and vacation_until > clock()) $$;

create function tell(p_user uuid, p_kind text, p_title text, p_body text, p_order uuid default null) returns void
language sql security definer set search_path = mkt_preview, pg_temp as
$$ insert into notices (user_id, kind, title, body, order_id, at) values (p_user, p_kind, p_title, p_body, p_order, clock()) $$;

create function tell_admins(p_kind text, p_title text, p_body text, p_order uuid default null) returns void
language sql security definer set search_path = mkt_preview, pg_temp as
$$ select tell(id, p_kind, p_title, p_body, p_order) from people where role = 'admin' $$;

create function note(p_action text, p_target text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = mkt_preview, pg_temp as
$$ insert into audit (actor, action, target, detail, at) values (uid(), p_action, p_target, p_detail, clock()) $$;

-- One txn. p_lines = [[account, amount], ...]; seller accounts get p_shop.
create function post(p_kind text, p_shop uuid, p_order uuid, p_lines jsonb) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare t uuid := gen_random_uuid();
begin
  if (select sum((l->>1)::bigint) from jsonb_array_elements(p_lines) l) <> 0 then raise exception 'ledger_unbalanced'; end if;
  insert into ledger (txn, kind, account, shop_id, amount_satang, order_id, at)
  select t, p_kind, l->>0, case when l->>0 in ('seller_held', 'seller_available', 'payout_pending') then p_shop end,
         (l->>1)::int, p_order, clock()
  from jsonb_array_elements(p_lines) l where (l->>1)::int <> 0;
end $$;

create function balance(p_account text, p_shop uuid default null) returns int
language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select coalesce(sum(amount_satang), 0)::int from ledger where account = p_account and (p_shop is null or shop_id = p_shop) $$;

-- ---------------------------------------------------------------- shops

create function shop_invite(p_user uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  insert into shops (id, name) select id, name from people where id = p_user and role = 'member' on conflict do nothing;
  if not found then raise exception 'already_invited'; end if;
  perform tell(p_user, 'kyc.invited', 'คุณได้รับเชิญให้เปิดร้าน', 'ยืนยันตัวตนและใส่บัญชีรับเงินเพื่อเริ่มขาย');
  perform note('shop_invite', p_user::text);
end $$;

create function shop_apply(p_name text, p_bio text, p_bank text, p_account_name text, p_last4 text) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); s text;
begin
  select status into s from shops where id = u for update;
  if s is null then raise exception 'invite_only'; end if;
  if s <> 'invited' then raise exception 'wrong_status'; end if;
  if length(trim(p_name)) < 2 or length(trim(p_bank)) < 2 or length(trim(p_account_name)) < 2 or p_last4 !~ '^[0-9]{4}$' then
    raise exception 'missing_fields'; end if;
  insert into shop_private values (u, trim(p_bank), trim(p_account_name), p_last4, clock() - interval '30 days')
    on conflict (shop_id) do update set bank_name = excluded.bank_name, account_name = excluded.account_name, account_last4 = excluded.account_last4;
  update shops set name = trim(p_name), bio = trim(p_bio), status = 'in_review' where id = u;
  perform tell_admins('kyc.review', 'มีร้านรอตรวจ', trim(p_name));
end $$;

create function shop_decide(p_shop uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  update shops set status = case when p_approve then 'approved' else 'invited' end where id = p_shop and status = 'in_review';
  if not found then raise exception 'wrong_status'; end if;
  perform tell(p_shop, 'kyc.result', case when p_approve then 'ร้านของคุณผ่านแล้ว' else 'ข้อมูลร้านยังไม่ผ่าน' end,
    case when p_approve then 'เริ่มลงผลงานขายได้เลย' else coalesce(nullif(trim(p_note), ''), 'แก้ข้อมูลแล้วส่งใหม่ได้') end);
  perform note(case when p_approve then 'shop_approve' else 'shop_return' end, p_shop::text);
end $$;

create function shop_suspend(p_shop uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  update shops set status = case when p_on then 'suspended' else 'approved' end
   where id = p_shop and status = case when p_on then 'approved' else 'suspended' end;
  if not found then raise exception 'wrong_status'; end if;
  perform tell(p_shop, 'security.shop', case when p_on then 'ร้านถูกพักการขาย' else 'ร้านกลับมาขายได้แล้ว' end,
    case when p_on then 'การถอนเงินหยุดไว้ก่อน ติดต่อ support@samecor.com' else '' end);
  perform note(case when p_on then 'shop_suspend' else 'shop_restore' end, p_shop::text);
end $$;

create function bank_change(p_bank text, p_account_name text, p_last4 text) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if length(trim(p_bank)) < 2 or length(trim(p_account_name)) < 2 or p_last4 !~ '^[0-9]{4}$' then raise exception 'missing_fields'; end if;
  update shop_private set bank_name = trim(p_bank), account_name = trim(p_account_name), account_last4 = p_last4, bank_changed_at = clock()
   where shop_id = u;
  perform tell(u, 'security.bank', 'เปลี่ยนบัญชีรับเงินแล้ว', 'เพื่อความปลอดภัย ถอนเงินได้อีกครั้งใน 72 ชม. ถ้าไม่ใช่คุณ แจ้งเราทันที');
  perform note('bank_change', u::text);
end $$;

create function vacation_set(p_from timestamptz, p_days int, p_note text default '') returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); s settings; used numeric; f timestamptz; r record;
begin
  select * into s from settings;
  perform 1 from shops where id = u for update;
  if exists (select 1 from shops where id = u and vacation_until > clock()) then raise exception 'vacation_exists'; end if;
  -- A form filled in a minute ago still counts as 24 hours ahead.
  f := greatest(p_from, clock() + make_interval(hours => s.vacation_notice_hours));
  if f > p_from + interval '10 minutes' then raise exception 'vacation_notice'; end if;
  if p_days not between 1 and s.vacation_max_days then raise exception 'vacation_too_long'; end if;
  select coalesce(sum(extract(epoch from ends_at - starts_at)) / 86400, 0) into used
    from vacations where shop_id = u and starts_at > clock() - interval '1 year';
  if used + p_days > s.vacation_year_days then raise exception 'vacation_year_limit'; end if;
  insert into vacations (shop_id, starts_at, ends_at) values (u, f, f + make_interval(days => p_days));
  update shops set vacation_from = f, vacation_until = f + make_interval(days => p_days), vacation_note = left(trim(p_note), 300),
    vacation_warned = false where id = u;
  for r in select id, no, buyer_id from orders where shop_id = u and status in ('paid', 'preparing') loop
    perform tell(r.buyer_id, 'order.vacation', 'ร้านกำลังจะพักร้อน', 'ออเดอร์ ' || r.no || ' ยังส่งตามกำหนดเดิม', r.id);
  end loop;
end $$;

create function vacation_end() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); f timestamptz;
begin
  select vacation_from into f from shops where id = u and vacation_until > clock() for update;
  if f is null then raise exception 'no_vacation'; end if;
  -- Only the days really taken count against the year.
  if f > clock() then delete from vacations where shop_id = u and starts_at = f;
  else update vacations set ends_at = clock() where shop_id = u and starts_at = f; end if;
  update shops set vacation_from = null, vacation_until = null, vacation_note = '' where id = u;
end $$;

-- ---------------------------------------------------------------- listings

create function listing_save(p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); k text := p->>'kind'; l listings; total int; ship int; v uuid;
begin
  if p_id is not null then
    select * into l from listings where id = p_id and shop_id = u and status <> 'removed' for update;
    if not found then raise exception 'not_found'; end if;
    if l.sold + l.reserved > 0 then k := l.kind; end if;
  end if;
  if k is null or k not in ('original', 'print', 'digital') or length(trim(coalesce(p->>'title', ''))) = 0 then raise exception 'missing_fields'; end if;
  if k <> 'digital' and length(trim(coalesce(p->>'size', ''))) = 0 then raise exception 'size_needed'; end if;
  if k = 'digital' and length(trim(coalesce(p->>'file_name', ''))) = 0 then raise exception 'file_needed'; end if;
  if (p->>'price_satang')::int not between 2000 and 100000000 then raise exception 'price_range'; end if;
  total := case k when 'original' then 1 when 'digital' then null else (p->>'edition_total')::int end;
  ship := case when k = 'digital' then 0 else coalesce((p->>'shipping_satang')::int, 0) end;
  if total is not null and total < coalesce(l.sold + l.reserved, 0) then raise exception 'edition_too_small'; end if;
  if p_id is null then
    insert into listings (shop_id, kind, title, story, medium, size, image, file_name, ai_use, price_satang, shipping_satang, edition_total, created_at)
    values (u, k, trim(p->>'title'), coalesce(p->>'story', ''), coalesce(p->>'medium', ''), coalesce(p->>'size', ''), coalesce(p->>'image', ''),
      coalesce(p->>'file_name', ''), coalesce(p->>'ai_use', 'none'), (p->>'price_satang')::int, ship, total, clock()) returning id into v;
    return v;
  end if;
  update listings set kind = k, title = trim(p->>'title'), story = coalesce(p->>'story', ''), medium = coalesce(p->>'medium', ''),
    size = coalesce(p->>'size', ''), image = coalesce(nullif(p->>'image', ''), image), file_name = coalesce(p->>'file_name', ''),
    ai_use = coalesce(p->>'ai_use', 'none'), price_satang = (p->>'price_satang')::int, shipping_satang = ship, edition_total = total
   where id = p_id;
  return p_id;
end $$;

create function listing_show(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update listings set status = case when p_on then 'active' else 'hidden' end where id = p_id and shop_id = need_shop() and status <> 'removed';
  if not found then raise exception 'not_found'; end if;
end $$;

create function listing_remove(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings;
begin
  perform need_admin();
  update listings set status = 'removed' where id = p_id returning * into l;
  if l.id is null then raise exception 'not_found'; end if;
  perform tell(l.shop_id, 'listing.removed', 'ผลงานถูกนำออก', l.title || ': ' || p_reason);
  perform note('listing_remove', p_id::text, jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------- cart and checkout

create function cart_set(p_listing uuid, p_qty int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); l listings;
begin
  if p_qty <= 0 then delete from cart_items where buyer_id = u and listing_id = p_listing; return; end if;
  select * into l from listings where id = p_listing and status = 'active';
  if not found then raise exception 'not_for_sale'; end if;
  if l.shop_id = u then raise exception 'own_work'; end if;
  if l.edition_total is not null and l.edition_total - l.sold < p_qty then raise exception 'sold_out'; end if;
  insert into cart_items values (u, p_listing, case when l.kind = 'digital' then 1 else least(p_qty, 20) end, clock())
    on conflict (buyer_id, listing_id) do update set qty = excluded.qty;
end $$;

-- Give back what an unpaid checkout was holding. The caller has locked the listings.
create function checkout_drop(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update checkouts set status = p_status where id = p_id and status = 'pending';
  if not found then return; end if;
  update listings l set reserved = l.reserved - i.qty
    from (select listing_id, sum(qty)::int qty from order_items oi join orders o on o.id = oi.order_id where o.checkout_id = p_id group by 1) i
   where l.id = i.listing_id;
  update orders set status = 'cancelled', closed_reason = p_status where checkout_id = p_id;
end $$;

-- One payment for the whole cart; one order per artist (files apart from parcels), so each ships, refunds and pays out alone.
create function checkout_start(p_request uuid, p_name text, p_phone text, p_address text) returns uuid
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); s settings; c uuid; g record; r record; o uuid; fee int; phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  select * into s from settings;
  perform 1 from people where id = u for update;
  select id into c from checkouts where buyer_id = u and request_id = p_request;
  if c is not null then return c; end if;
  if not exists (select 1 from cart_items where buyer_id = u) then raise exception 'cart_empty'; end if;
  -- Always lock in id order, so two buyers can't wait for each other.
  perform 1 from listings where id in (
    select listing_id from cart_items where buyer_id = u
    union select i.listing_id from order_items i join orders o2 on o2.id = i.order_id join checkouts k on k.id = o2.checkout_id
      where k.buyer_id = u and k.status = 'pending') order by id for update;
  for r in select id from checkouts where buyer_id = u and status = 'pending' for update loop perform checkout_drop(r.id, 'cancelled'); end loop;

  for r in select l.*, i.qty from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u loop
    if r.status <> 'active' or not exists (select 1 from shops where id = r.shop_id and status = 'approved') then raise exception 'not_for_sale'; end if;
    if on_vacation(r.shop_id) then raise exception 'shop_on_vacation'; end if;
    if r.edition_total is not null and r.edition_total - r.sold - r.reserved < r.qty then raise exception 'sold_out'; end if;
  end loop;
  if exists (select 1 from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u and l.kind <> 'digital')
     and (length(trim(coalesce(p_name, ''))) < 2 or phone !~ '^[0-9]{9,10}$' or length(trim(coalesce(p_address, ''))) < 8) then
    raise exception 'address_needed'; end if;

  insert into checkouts (buyer_id, request_id, total_satang, ship_name, ship_phone, ship_address, created_at, expires_at)
  values (u, p_request, 0, trim(coalesce(p_name, '')), phone, trim(coalesce(p_address, '')), clock(), clock() + make_interval(mins => s.reserve_minutes))
  returning id into c;
  for g in
    -- Parcels from one artist travel together: the highest shipping price, once.
    select l.shop_id, l.kind = 'digital' as digital, sum(l.price_satang::bigint * i.qty)::int goods, max(l.shipping_satang) ship
      from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u group by 1, 2 order by 1, 2
  loop
    fee := round(g.goods::numeric * s.commission_bps / 10000)::int;
    insert into orders (checkout_id, buyer_id, shop_id, digital, goods_satang, shipping_satang, total_satang, commission_satang, net_satang, created_at)
    values (c, u, g.shop_id, g.digital, g.goods, g.ship, g.goods + g.ship, fee, g.goods + g.ship - fee, clock()) returning id into o;
    insert into order_items (order_id, listing_id, title, image, kind, qty, unit_satang)
    select o, l.id, l.title, l.image, l.kind, i.qty, l.price_satang from cart_items i join listings l on l.id = i.listing_id
     where i.buyer_id = u and l.shop_id = g.shop_id and (l.kind = 'digital') = g.digital;
  end loop;
  update listings l set reserved = l.reserved + i.qty from cart_items i where i.buyer_id = u and i.listing_id = l.id;
  update checkouts set total_satang = (select sum(total_satang) from orders where checkout_id = c) where id = c;
  return c;
end $$;

create function checkout_cancel(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if not exists (select 1 from checkouts where id = p_id and buyer_id = need_user()) then raise exception 'not_found'; end if;
  perform 1 from listings where id in (select i.listing_id from order_items i join orders o on o.id = i.order_id where o.checkout_id = p_id) order by id for update;
  perform 1 from checkouts where id = p_id for update;
  perform checkout_drop(p_id, 'cancelled');
end $$;

-- Full refund of one order while its money is still held.
create function order_refund(p_order uuid, p_status text, p_reason text, p_restock boolean) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if o.money <> 'held' then raise exception 'money_not_held'; end if;
  perform post('refund', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('seller_held', o.net_satang),
    jsonb_build_array('commission_pending', o.commission_satang), jsonb_build_array('refund_payable', -o.total_satang)));
  insert into refunds (order_id, amount_satang, created_at) values (o.id, o.total_satang, clock());
  update orders set status = p_status, money = 'refunded', closed_reason = p_reason where id = o.id;
  if p_restock then
    update listings l set sold = l.sold - i.qty from order_items i where i.order_id = o.id and l.id = i.listing_id;
  end if;
  update certificates set status = 'void' where order_item_id in (select id from order_items where order_id = o.id);
  perform tell(o.buyer_id, 'refund.started', 'กำลังคืนเงินให้คุณ', o.no || ' จำนวน ฿' || to_char(o.total_satang / 100.0, 'FM999,999,990.00'), o.id);
  perform tell_admins('refund.todo', 'มีเงินต้องคืนลูกค้า', o.no, o.id);
end $$;

-- Our server remembers which PaymentIntent belongs to a checkout, and when Stripe has nothing more to say about it.
create function checkout_intent(p_id uuid, p_intent text, p_open boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update checkouts set intent_id = p_intent, intent_open = p_open where id = p_id and (intent_id is null or intent_id = p_intent);
  if not found then raise exception 'not_found'; end if;
end $$;

-- Called by our server after Stripe says the money is in. Safe to repeat: an event counts once, a checkout is paid once.
create function payment_succeeded(p_event text, p_checkout uuid, p_ref text, p_amount int, p_currency text, p_fee int, p_clears timestamptz)
returns text language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare c checkouts; o orders; i order_items; late boolean; short boolean; n int; s settings; res text := 'paid';
begin
  insert into provider_events (event_id, checkout_id, provider_ref, at) values (p_event, p_checkout, p_ref, clock()) on conflict do nothing;
  if not found then return 'seen'; end if;
  select * into s from settings;
  perform 1 from listings where id in (select oi.listing_id from order_items oi join orders o2 on o2.id = oi.order_id where o2.checkout_id = p_checkout) order by id for update;
  select * into c from checkouts where id = p_checkout for update;
  if lower(p_currency) <> 'thb' or p_amount <> c.total_satang then raise exception 'amount_mismatch'; end if;
  if c.status = 'paid' then
    if c.provider_ref is distinct from p_ref then
      perform tell_admins('payment.double', 'ลูกค้าจ่ายซ้ำ ต้องตรวจ', p_ref);
      res := 'double_payment';
    else res := 'already_paid'; end if;
    update provider_events set result = res where event_id = p_event;
    return res;
  end if;
  late := c.status <> 'pending';
  update checkouts set status = 'paid', provider_ref = p_ref, psp_fee_satang = p_fee, paid_at = clock(), clears_at = p_clears where id = c.id;
  perform post('psp_fee', null, null, jsonb_build_array(jsonb_build_array('psp_fee', p_fee), jsonb_build_array('psp', -p_fee)));

  for o in select * from orders where checkout_id = c.id order by no loop
    perform post('payment', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('psp', o.total_satang),
      jsonb_build_array('seller_held', -o.net_satang), jsonb_build_array('commission_pending', -o.commission_satang)));
    -- Paid after the 30 minutes were up: the work may be gone.
    short := late and exists (select 1 from order_items oi join listings l on l.id = oi.listing_id
      where oi.order_id = o.id and l.edition_total - l.sold - l.reserved < oi.qty);
    if short then
      update orders set money = 'held', paid_at = clock() where id = o.id;
      perform order_refund(o.id, 'refunded', 'sold_out_after_late_payment', false);
      res := 'paid_late_part_refunded';
      continue;
    end if;
    update listings l set sold = l.sold + oi.qty, reserved = l.reserved - case when late then 0 else oi.qty end
      from order_items oi where oi.order_id = o.id and l.id = oi.listing_id;
    for i in select * from order_items where order_id = o.id and kind <> 'digital' loop
      for n in 1..i.qty loop
        insert into certificates (code, order_item_id, listing_id, edition_no)
        select 'SCA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), i.id, i.listing_id,
          (select min(x) from generate_series(1, 1 + (select count(*)::int from certificates where listing_id = i.listing_id and status <> 'void')) x
            where not exists (select 1 from certificates k where k.listing_id = i.listing_id and k.status <> 'void' and k.edition_no = x));
      end loop;
    end loop;
    if o.digital then
      update orders set status = 'received', money = 'held', paid_at = clock(), delivered_at = clock(), received_at = clock(), received_by = 'auto',
        closed_reason = '', guard_until = clock() + make_interval(days => s.return_guard_days) where id = o.id;
      perform tell(o.buyer_id, 'payment.ok', 'จ่ายเงินสำเร็จ', o.no || ' ดาวน์โหลดไฟล์ได้เลย', o.id);
      perform tell(o.shop_id, 'order.new', 'ขายไฟล์ได้แล้ว', o.no, o.id);
    else
      update orders set status = 'paid', money = 'held', paid_at = clock(), closed_reason = '', ship_by = business_days_after(clock(), s.ship_business_days) where id = o.id;
      perform tell(o.buyer_id, 'payment.ok', 'จ่ายเงินสำเร็จ', o.no || ' รอศิลปินเตรียมของ', o.id);
      perform tell(o.shop_id, 'order.new', 'มีออเดอร์ใหม่', o.no || ' ส่งภายใน ' || s.ship_business_days || ' วันทำการ', o.id);
    end if;
  end loop;
  delete from cart_items where buyer_id = c.buyer_id and listing_id in (select oi.listing_id from order_items oi join orders o3 on o3.id = oi.order_id where o3.checkout_id = c.id);
  update provider_events set result = res where event_id = p_event;
  return res;
end $$;

-- ---------------------------------------------------------------- orders

create function shop_order(p_id uuid) returns orders language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_id and shop_id = need_user() for update;
  if not found then raise exception 'not_found'; end if;
  return o;
end $$;
create function buyer_order(p_id uuid) returns orders language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_id and buyer_id = need_user() for update;
  if not found then raise exception 'not_found'; end if;
  return o;
end $$;

create function order_accept(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_id);
begin
  if o.status <> 'paid' then raise exception 'wrong_status'; end if;
  update orders set status = 'preparing' where id = p_id;
  perform tell(o.buyer_id, 'order.preparing', 'ศิลปินกำลังเตรียมของ', o.no, o.id);
end $$;

create function order_reject(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_id);
begin
  if o.status not in ('paid', 'preparing') then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_needed'; end if;
  perform order_refund(p_id, 'cancelled', 'ศิลปินยกเลิก: ' || trim(p_reason), true);
end $$;

create function order_ship(p_id uuid, p_carrier text, p_tracking text, p_proof text, p_insured boolean) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_id);
begin
  if o.status not in ('paid', 'preparing') then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_carrier, ''))) = 0 or length(trim(coalesce(p_tracking, ''))) < 4 then raise exception 'tracking_needed'; end if;
  if o.goods_satang > (select proof_from_satang from settings) and (coalesce(p_proof, '') = '' or not coalesce(p_insured, false)) then
    raise exception 'proof_needed'; end if;
  update orders set status = 'shipped', carrier = trim(p_carrier), tracking = trim(p_tracking), pack_proof = coalesce(p_proof, ''),
    insured = coalesce(p_insured, false), shipped_at = clock() where id = p_id;
  perform tell(o.buyer_id, 'shipping.sent', 'ของออกเดินทางแล้ว', o.no || ' · ' || trim(p_carrier) || ' ' || trim(p_tracking), o.id);
end $$;

-- From the carrier later on; from an admin or the preview's button for now.
create function order_delivered(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  if uid() is not null then perform need_admin(); end if;
  update orders set status = 'delivered', delivered_at = clock() where id = p_id and status = 'shipped' returning * into o;
  if o.id is null then raise exception 'wrong_status'; end if;
  perform tell(o.buyer_id, 'shipping.delivered', 'ของถึงแล้ว เปิดดูแล้วกดรับ',
    'ถ้าไม่กด ระบบรับให้เองใน ' || (select auto_receive_days from settings) || ' วัน', o.id);
end $$;

create function order_receive(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_id);
begin
  if o.status not in ('shipped', 'delivered') then raise exception 'wrong_status'; end if;
  update orders set status = 'received', delivered_at = coalesce(delivered_at, clock()), received_at = clock(), received_by = 'buyer', guard_until = clock() where id = p_id;
  perform order_finish(p_id);
end $$;

create function order_cancel(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_id);
begin
  if not (o.status = 'paid' or (o.status = 'preparing' and o.ship_by < clock())) then raise exception 'too_late_to_cancel'; end if;
  perform order_refund(p_id, 'cancelled', case when o.ship_by < clock() then 'ศิลปินส่งไม่ทันกำหนด' else 'ลูกค้ายกเลิก' end, true);
  perform tell(o.shop_id, 'order.cancelled', 'ลูกค้ายกเลิกออเดอร์', o.no, o.id);
end $$;

create function order_finish(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  update orders set status = 'completed', completed_at = clock() where id = p_id and status in ('received', 'disputed') returning * into o;
  if o.id is null then return; end if;
  update certificates set status = 'valid', issued_at = clock() where status = 'reserved' and order_item_id in (select id from order_items where order_id = p_id);
  perform order_release(p_id);
end $$;

-- The artist's share becomes withdrawable: order finished AND Stripe has cleared the payment.
create function order_release(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  update orders x set money = 'released' from checkouts c
   where x.id = p_id and c.id = x.checkout_id and x.status = 'completed' and x.money = 'held' and c.clears_at <= clock() returning x.* into o;
  if o.id is null then return; end if;
  perform post('release', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('seller_held', o.net_satang), jsonb_build_array('seller_available', -o.net_satang),
    jsonb_build_array('commission_pending', o.commission_satang), jsonb_build_array('commission', -o.commission_satang)));
  perform tell(o.shop_id, 'wallet.in', 'เงินเข้ากระเป๋าแล้ว', o.no || ' ฿' || to_char(o.net_satang / 100.0, 'FM999,999,990.00') || ' ถอนได้เลย', o.id);
end $$;

create function dispute_open(p_id uuid, p_reason text, p_detail text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_id);
begin
  if o.status not in ('shipped', 'delivered', 'received') or (o.guard_until is not null and o.guard_until <= clock()) then raise exception 'too_late_to_report'; end if;
  if length(trim(coalesce(p_detail, ''))) < 5 then raise exception 'reason_needed'; end if;
  insert into disputes (order_id, reason, detail, opened_at) values (p_id, p_reason, trim(p_detail), clock());
  update orders set status = 'disputed' where id = p_id;
  perform tell(o.shop_id, 'dispute.opened', 'ลูกค้าแจ้งปัญหา', o.no || ' เงินถูกพักไว้จนกว่าจะสรุป', o.id);
  perform tell_admins('dispute.opened', 'ข้อพิพาทใหม่', o.no, o.id);
end $$;

create function dispute_reply(p_order uuid, p_text text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform shop_order(p_order);
  if length(trim(coalesce(p_text, ''))) < 3 then raise exception 'reason_needed'; end if;
  update disputes set shop_reply = trim(p_text) where order_id = p_order and outcome = '';
  if not found then raise exception 'wrong_status'; end if;
end $$;

create function dispute_resolve(p_order uuid, p_outcome text, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders;
begin
  perform need_admin();
  if p_outcome not in ('refund_returned', 'refund_kept', 'release') then raise exception 'missing_fields'; end if;
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_needed'; end if;
  select * into o from orders where id = p_order and status = 'disputed' for update;
  if not found then raise exception 'wrong_status'; end if;
  update disputes set outcome = p_outcome, note = trim(p_note), resolved_at = clock() where order_id = p_order;
  if p_outcome = 'release' then perform order_finish(p_order);
  else perform order_refund(p_order, 'refunded', trim(p_note), p_outcome = 'refund_returned'); end if;
  perform tell(o.buyer_id, 'dispute.result', 'สรุปผลที่คุณแจ้ง', trim(p_note), o.id);
  perform tell(o.shop_id, 'dispute.result', 'สรุปผลข้อพิพาท', trim(p_note), o.id);
  perform note('dispute_resolve', o.no, jsonb_build_object('outcome', p_outcome));
end $$;

create function refund_sent(p_id uuid, p_reference text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r refunds; o orders;
begin
  perform need_admin();
  if length(trim(coalesce(p_reference, ''))) < 4 then raise exception 'reference_needed'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_preview.bank'));
  select * into r from refunds where id = p_id and status = 'pending' for update;
  if not found then raise exception 'wrong_status'; end if;
  if balance('bank') < r.amount_satang then raise exception 'bank_too_low'; end if;
  select * into o from orders where id = r.order_id;
  perform post('refund_sent', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('refund_payable', r.amount_satang), jsonb_build_array('bank', -r.amount_satang)));
  update refunds set status = 'sent', reference = trim(p_reference), sent_at = clock() where id = p_id;
  perform tell(o.buyer_id, 'refund.sent', 'คืนเงินแล้ว', o.no || ' อ้างอิง ' || trim(p_reference), o.id);
  perform note('refund_sent', o.no);
end $$;

create function review_save(p_item uuid, p_stars int, p_body text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); i order_items;
begin
  select oi.* into i from order_items oi join orders o on o.id = oi.order_id where oi.id = p_item and o.buyer_id = u and o.status = 'completed';
  if i.id is null then raise exception 'wrong_status'; end if;
  if p_stars not between 1 and 5 then raise exception 'missing_fields'; end if;
  insert into reviews values (p_item, i.listing_id, (select name from people where id = u), p_stars, trim(coalesce(p_body, '')), clock())
    on conflict (order_item_id) do update set stars = excluded.stars, body = excluded.body;
end $$;

-- ---------------------------------------------------------------- wallet

create function wallet() returns table (held int, clearing int, available int, pending int, paid int)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce((select sum(net_satang) from orders where shop_id = uid() and money = 'held' and status <> 'completed'), 0)::int,
         coalesce((select sum(net_satang) from orders where shop_id = uid() and money = 'held' and status = 'completed'), 0)::int,
         case when uid() is null then 0 else -balance('seller_available', uid()) end,
         case when uid() is null then 0 else -balance('payout_pending', uid()) end,
         coalesce((select sum(amount_satang) from payouts where shop_id = uid() and status = 'paid'), 0)::int
$$;

create function payout_request(p_amount int, p_request uuid) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); b shop_private; s settings; v uuid;
begin
  select * into s from settings;
  select * into b from shop_private where shop_id = u for update;  -- one withdrawal at a time per shop
  select id into v from payouts where shop_id = u and request_id = p_request;
  if v is not null then return v; end if;
  if p_amount is null or p_amount < s.min_payout_satang then raise exception 'payout_minimum'; end if;
  if b.bank_changed_at > clock() - make_interval(hours => s.bank_change_hold_hours) then raise exception 'bank_just_changed'; end if;
  if p_amount > -balance('seller_available', u) then raise exception 'payout_too_much'; end if;
  insert into payouts (shop_id, request_id, amount_satang, bank_label, requested_at, due_at)
  values (u, p_request, p_amount, b.bank_name || ' ••' || b.account_last4 || ' ' || b.account_name, clock(), clock() + make_interval(days => s.payout_days)) returning id into v;
  perform post('payout_request', u, null, jsonb_build_array(jsonb_build_array('seller_available', p_amount), jsonb_build_array('payout_pending', -p_amount)));
  perform tell_admins('payout.todo', 'ศิลปินขอถอนเงิน', '฿' || to_char(p_amount / 100.0, 'FM999,999,990.00'));
  return v;
end $$;

create function payout_close(p_id uuid, p_paid boolean, p_reference text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare p payouts;
begin
  perform need_admin();
  if length(trim(coalesce(p_reference, ''))) < 4 then raise exception 'reference_needed'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_preview.bank'));
  select * into p from payouts where id = p_id and status = 'requested' for update;
  if not found then raise exception 'wrong_status'; end if;
  if p_paid then
    if (select status from shops where id = p.shop_id) = 'suspended' then raise exception 'shop_suspended'; end if;
    if balance('bank') < p.amount_satang then raise exception 'bank_too_low'; end if;
  end if;
  perform post(case when p_paid then 'payout_paid' else 'payout_rejected' end, p.shop_id, null, jsonb_build_array(
    jsonb_build_array('payout_pending', p.amount_satang), jsonb_build_array(case when p_paid then 'bank' else 'seller_available' end, -p.amount_satang)));
  update payouts set status = case when p_paid then 'paid' else 'rejected' end, reference = trim(p_reference), closed_at = clock() where id = p_id;
  perform tell(p.shop_id, 'payout.result', case when p_paid then 'โอนเงินให้คุณแล้ว' else 'คำขอถอนไม่ผ่าน เงินกลับเข้ากระเป๋า' end,
    '฿' || to_char(p.amount_satang / 100.0, 'FM999,999,990.00') || ' · ' || trim(p_reference));
  perform note(case when p_paid then 'payout_paid' else 'payout_rejected' end, p_id::text, jsonb_build_object('amount', p.amount_satang));
end $$;

create function reserve_add(p_amount int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  if p_amount is null or p_amount <= 0 then raise exception 'missing_fields'; end if;
  perform post('reserve', null, null, jsonb_build_array(jsonb_build_array('bank', p_amount), jsonb_build_array('owner_reserve', -p_amount)));
  perform note('reserve_add', '', jsonb_build_object('amount', p_amount));
end $$;

-- What must always be true. An empty result means the books are fine.
create function books_check() returns table (problem text, detail text) language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
begin
  if uid() is not null then perform need_admin(); end if;
  return query
    select 'txn_unbalanced', txn::text from ledger group by txn having sum(amount_satang) <> 0
    union all select 'seller_minus', shop_id::text from ledger where account in ('seller_held', 'seller_available', 'payout_pending') group by account, shop_id having sum(amount_satang) > 0
    union all select 'held_mismatch', s.id::text from shops s
      where -balance('seller_held', s.id) <> coalesce((select sum(net_satang) from orders where shop_id = s.id and money = 'held'), 0)
    union all select 'payout_mismatch', '' where -balance('payout_pending') <> coalesce((select sum(amount_satang) from payouts where status = 'requested'), 0)
    union all select 'refund_mismatch', '' where -balance('refund_payable') <> coalesce((select sum(amount_satang) from refunds where status = 'pending'), 0)
    union all select 'bank_minus', '' where balance('bank') < 0
    union all select 'stock_mismatch', l.title from listings l where l.reserved <> coalesce((select sum(i.qty) from order_items i join orders o on o.id = i.order_id
      join checkouts c on c.id = o.checkout_id where i.listing_id = l.id and c.status = 'pending'), 0);
end $$;

-- ---------------------------------------------------------------- time: run every few minutes

create function tick() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record; s settings;
begin
  if not pg_try_advisory_xact_lock(hashtext('mkt_preview.tick')) then return; end if;
  select * into s from settings;
  for r in select id from checkouts where status = 'pending' and expires_at <= clock() loop
    perform 1 from listings where id in (select i.listing_id from order_items i join orders o on o.id = i.order_id where o.checkout_id = r.id) order by id for update;
    perform 1 from checkouts where id = r.id for update;
    perform checkout_drop(r.id, 'expired');
  end loop;
  -- Stripe pays our bank.
  for r in update checkouts set settled_at = clock() where status = 'paid' and settled_at is null and clears_at <= clock() returning total_satang - psp_fee_satang as net loop
    perform post('settle', null, null, jsonb_build_array(jsonb_build_array('bank', r.net), jsonb_build_array('psp', -r.net)));
  end loop;
  for r in update orders set status = 'received', received_at = delivered_at + make_interval(days => s.auto_receive_days), received_by = 'auto',
             guard_until = delivered_at + make_interval(days => s.auto_receive_days + s.return_guard_days)
           where status = 'delivered' and delivered_at + make_interval(days => s.auto_receive_days) <= clock() returning id, no, buyer_id loop
    perform tell(r.buyer_id, 'order.auto_received', 'ระบบกดรับของให้แล้ว', r.no || ' ยังแจ้งปัญหาได้อีก ' || s.return_guard_days || ' วัน', r.id);
  end loop;
  for r in select id from orders where status = 'received' and guard_until <= clock() for update loop perform order_finish(r.id); end loop;
  for r in select o.id from orders o join checkouts c on c.id = o.checkout_id where o.status = 'completed' and o.money = 'held' and c.clears_at <= clock() loop
    perform order_release(r.id);
  end loop;
  for r in update shops set vacation_warned = true where not vacation_warned and vacation_from <= clock()
             and vacation_until > clock() and vacation_until <= clock() + interval '3 days' returning id loop
    perform tell(r.id, 'order.vacation_end', 'พักร้อนใกล้ครบกำหนด', 'ร้านจะเปิดอัตโนมัติ');
  end loop;
  update shops set vacation_from = null, vacation_until = null, vacation_note = '' where vacation_until <= clock();
end $$;

create function clock_skip(p_hours int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  update settings set clock_offset = clock_offset + make_interval(hours => p_hours);
end $$;

create function reset_all() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  truncate settings, people, shops, shop_private, vacations, listings, cart_items, checkouts, orders, order_items, certificates, disputes, refunds,
    payouts, reviews, ledger, provider_events, notices, audit restart identity;
  alter sequence order_no restart;
  insert into settings default values;
end $$;

create function notices_read() returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ update notices set read = true where user_id = uid() and not read $$;

create function certificate_find(p_code text) returns table (code text, title text, image text, artist text, edition_no int, edition_total int, status text, issued_at timestamptz)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.code, l.title, l.image, s.name, c.edition_no, l.edition_total, c.status, c.issued_at
    from certificates c join listings l on l.id = c.listing_id join shops s on s.id = l.shop_id where c.code = upper(trim(p_code))
$$;

create function file_for(p_item uuid) returns text language plpgsql stable security definer set search_path = mkt_preview, pg_temp as $$
declare f text;
begin
  select l.file_name into f from order_items i join orders o on o.id = i.order_id join listings l on l.id = i.listing_id
   where i.id = p_item and o.buyer_id = uid() and o.money in ('held', 'released') and i.kind = 'digital';
  if f is null then raise exception 'not_found'; end if;
  return f;
end $$;

-- ---------------------------------------------------------------- who may read and call what

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'mkt_preview' loop
    execute format('alter table mkt_preview.%I enable row level security', t);
    execute format('revoke all on mkt_preview.%I from public, mkt_anon, mkt_user', t);
    execute format('grant select, insert, update, delete on mkt_preview.%I to mkt_service', t);
    execute format('create policy s on mkt_preview.%I to mkt_service using (true) with check (true)', t);
  end loop;
end $$;
grant select on settings, people, shops, reviews to mkt_anon, mkt_user;
-- file_name stays out: only a buyer gets it, through file_for().
grant select (id, shop_id, kind, title, story, medium, size, image, ai_use, price_satang, shipping_satang, edition_total, sold, reserved, status, created_at) on listings to mkt_anon, mkt_user;
grant select on shop_private, vacations, cart_items, checkouts, orders, order_items, certificates, disputes, refunds, payouts, ledger, notices, audit to mkt_user;

create policy r on settings for select using (true);
create policy r on people for select using (true);
create policy r on shops for select using (true);
create policy r on reviews for select using (true);
create policy r on listings for select using ((status = 'active' and exists (select 1 from shops s where s.id = shop_id and s.status = 'approved')) or shop_id = uid() or is_admin());
create policy r on shop_private for select using (shop_id = uid() or is_admin());
create policy r on vacations for select using (shop_id = uid() or is_admin());
create policy r on cart_items for select using (buyer_id = uid());
create policy r on checkouts for select using (buyer_id = uid() or is_admin());
create policy r on orders for select using (buyer_id = uid() or (shop_id = uid() and paid_at is not null) or is_admin());
create policy r on order_items for select using (exists (select 1 from orders o where o.id = order_id));
create policy r on certificates for select using (exists (select 1 from order_items i where i.id = order_item_id));
create policy r on disputes for select using (exists (select 1 from orders o where o.id = order_id));
create policy r on refunds for select using (exists (select 1 from orders o where o.id = order_id));
create policy r on payouts for select using (shop_id = uid() or is_admin());
create policy r on ledger for select using (is_admin());
create policy r on notices for select using (user_id = uid());
create policy r on audit for select using (is_admin());

-- The artist sees where to send a parcel, and nothing else of the checkout.
create function ship_to(p_order uuid) returns table (name text, phone text, address text) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.ship_name, c.ship_phone, c.ship_address from orders o join checkouts c on c.id = o.checkout_id
   where o.id = p_order and not o.digital and o.paid_at is not null and (o.buyer_id = uid() or o.shop_id = uid() or is_admin())
$$;

revoke execute on all functions in schema mkt_preview from public, mkt_anon, mkt_user;
grant execute on all functions in schema mkt_preview to mkt_service;
grant execute on function clock(), uid(), is_admin(), on_vacation(uuid), certificate_find(text) to mkt_anon, mkt_user;
grant execute on function shop_invite(uuid), shop_apply(text, text, text, text, text), shop_decide(uuid, boolean, text), shop_suspend(uuid, boolean),
  bank_change(text, text, text), vacation_set(timestamptz, int, text), vacation_end(), listing_save(uuid, jsonb), listing_show(uuid, boolean), listing_remove(uuid, text),
  cart_set(uuid, int), checkout_start(uuid, text, text, text), checkout_cancel(uuid),
  order_accept(uuid), order_reject(uuid, text), order_ship(uuid, text, text, text, boolean), order_delivered(uuid), order_receive(uuid), order_cancel(uuid),
  dispute_open(uuid, text, text), dispute_reply(uuid, text), dispute_resolve(uuid, text, text), refund_sent(uuid, text), review_save(uuid, int, text),
  wallet(), payout_request(int, uuid), payout_close(uuid, boolean, text), reserve_add(int), books_check(), notices_read(), file_for(uuid), ship_to(uuid)
  to mkt_user;
reset search_path;
