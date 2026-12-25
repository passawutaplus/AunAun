-- Gifts for creators in baht (owner 2026-12-25): a buyer pays by PromptPay through Stripe, the money goes to
-- SAMECOR's account, the artist sees 90% in a wallet, asks to withdraw, and the team transfers it by hand.
--
-- Safety:
--  * starts in TEST mode: only admins can see or use it, and test money never mixes with real money (livemode).
--  * nobody reads or writes the tables directly; only the functions below touch them.
--  * the ledger only grows: a mistake is fixed with a new row, never by editing an old one.
-- Amounts are satang (100 = 1 baht). Replaces nothing: the old PX gifts (shared.gifts) are untouched.

begin;

create table if not exists shared.money_gift_settings (
  id boolean primary key default true check (id),
  mode text not null default 'test' check (mode in ('test', 'live')),
  -- Open to everyone. Only counts in live mode: test mode is always admins only.
  is_open boolean not null default false,
  fee_bps integer not null default 1000 check (fee_bps between 0 and 5000),
  min_withdraw_satang integer not null default 50000 check (min_withdraw_satang > 0),
  -- Days added after Stripe says the money is available, for its transfer to reach our bank.
  clear_extra_days integer not null default 2 check (clear_extra_days between 0 and 30),
  updated_at timestamptz not null default now()
);
insert into shared.money_gift_settings (id) values (true) on conflict do nothing;

create table if not exists shared.money_gifts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  livemode boolean not null,
  sender_id uuid not null,
  recipient_id uuid not null,
  gift_key text not null,
  amount_satang integer not null check (amount_satang > 0),
  fee_satang integer not null check (fee_satang >= 0),
  net_satang integer not null check (net_satang > 0),
  message text not null default '' check (char_length(message) <= 140),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  stripe_payment_intent text unique,
  stripe_fee_satang integer,
  refunded_satang integer not null default 0,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (amount_satang = fee_satang + net_satang),
  unique (sender_id, request_id)
);
create index if not exists money_gifts_recipient_idx on shared.money_gifts (recipient_id, livemode, paid_at desc);

create table if not exists shared.money_gift_payouts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  livemode boolean not null,
  user_id uuid not null,
  amount_satang integer not null check (amount_satang > 0),
  bank_name text not null,
  account_number text not null,
  account_name text not null,
  status text not null default 'requested' check (status in ('requested', 'transferring', 'transferred', 'rejected', 'cancelled')),
  transfer_ref text,
  note text not null default '',
  handled_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, request_id)
);
-- One open request per person, and one bank reference can close only one request.
create unique index if not exists money_gift_payouts_one_open on shared.money_gift_payouts (user_id, livemode)
  where status in ('requested', 'transferring');
create unique index if not exists money_gift_payouts_ref on shared.money_gift_payouts (transfer_ref)
  where transfer_ref is not null;

create table if not exists shared.money_gift_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  livemode boolean not null,
  kind text not null check (kind in ('gift', 'refund', 'withdraw', 'withdraw_back')),
  amount_satang integer not null check (amount_satang <> 0),
  -- When the money can be withdrawn (a refund carries the date of the gift it takes back).
  available_at timestamptz not null default now(),
  gift_id uuid references shared.money_gifts (id),
  payout_id uuid references shared.money_gift_payouts (id),
  -- The same event can never be written twice.
  event_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists money_gift_ledger_user_idx on shared.money_gift_ledger (user_id, livemode);

create or replace function shared.money_gift_ledger_locked() returns trigger
language plpgsql set search_path to '' as $$
begin
  raise exception 'money_gift_ledger only grows: add a correcting row instead';
end $$;
drop trigger if exists money_gift_ledger_locked on shared.money_gift_ledger;
create trigger money_gift_ledger_locked before update or delete or truncate on shared.money_gift_ledger
  for each statement execute function shared.money_gift_ledger_locked();

alter table shared.money_gift_settings enable row level security;
alter table shared.money_gifts enable row level security;
alter table shared.money_gift_payouts enable row level security;
alter table shared.money_gift_ledger enable row level security;
revoke all on shared.money_gift_settings, shared.money_gifts, shared.money_gift_payouts, shared.money_gift_ledger
  from public, anon, authenticated;

-- ---------- helpers (not callable from the web) ----------

create or replace function shared.money_gift_price(p_key text) returns integer
language sql immutable set search_path to '' as $$
  select case p_key when 'pencil' then 2000 when 'coffee' then 5000 when 'marker' then 10000
                    when 'palette' then 30000 when 'tablet' then 50000 when 'studio' then 100000 end;
$$;

create or replace function shared.money_gift_allowed(p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select p_user is not null and (
    public.has_role(p_user, 'admin'::public.app_role)
    or exists (select 1 from shared.money_gift_settings s where s.mode = 'live' and s.is_open));
$$;

create or replace function shared.money_gift_notify(p_user uuid, p_kind text, p_title text, p_body text, p_meta jsonb) returns void
language plpgsql security definer set search_path to '' as $$
begin
  insert into shared.notifications (user_id, app, kind, title, body, link, metadata)
  values (p_user, 'anthem', p_kind, p_title, p_body, '/wallet', p_meta);
exception when others then
  raise warning 'money gift notification failed: %', sqlerrm; -- never undo money because of a notification
end $$;

-- ---------- for our server only (service role) ----------

create or replace function public.money_gift_create(p_sender uuid, p_recipient uuid, p_gift text, p_message text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  s shared.money_gift_settings;
  g shared.money_gifts;
  price integer := shared.money_gift_price(p_gift);
  msg text := btrim(coalesce(p_message, ''));
  fee integer;
begin
  if not shared.money_gift_allowed(p_sender) then raise exception 'gifts_closed'; end if;
  if price is null then raise exception 'invalid_gift'; end if;
  if p_request_id is null then raise exception 'invalid_request'; end if;
  if char_length(msg) > 140 then raise exception 'message_too_long'; end if;
  select * into strict s from shared.money_gift_settings;
  -- Test mode lets an admin send to themselves, to try the wallet.
  if p_sender = p_recipient and s.mode = 'live' then raise exception 'cannot_gift_yourself'; end if;
  if not exists (select 1 from public.profiles p where p.user_id = p_recipient and coalesce(p.account_status, 'active') = 'active') then
    raise exception 'recipient_unavailable';
  end if;
  if anthem.is_blocked_between(p_sender, p_recipient) then raise exception 'recipient_unavailable'; end if;

  perform pg_advisory_xact_lock(hashtextextended('money-gift-send:' || p_sender::text, 0));
  select * into g from shared.money_gifts where sender_id = p_sender and request_id = p_request_id;
  if found then
    if g.recipient_id <> p_recipient or g.gift_key <> p_gift then raise exception 'request_reused'; end if;
    return to_jsonb(g);
  end if;
  if (select count(*) from shared.money_gifts where sender_id = p_sender and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'too_many_gifts';
  end if;

  fee := round(price * s.fee_bps / 10000.0);
  insert into shared.money_gifts (request_id, livemode, sender_id, recipient_id, gift_key, amount_satang, fee_satang, net_satang, message)
  values (p_request_id, s.mode = 'live', p_sender, p_recipient, p_gift, price, fee, price - fee, msg)
  returning * into g;
  return to_jsonb(g);
end $$;

create or replace function public.money_gift_get(p_id uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select to_jsonb(g) from shared.money_gifts g where g.id = p_id;
$$;

create or replace function public.money_gift_attach(p_id uuid, p_intent text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update shared.money_gifts set stripe_payment_intent = p_intent
   where id = p_id and (stripe_payment_intent is null or stripe_payment_intent = p_intent);
  if not found then raise exception 'intent_mismatch'; end if;
end $$;

-- Paid: called by the webhook and by the page's own check. Safe to call any number of times.
create or replace function public.money_gift_settle(
  p_id uuid, p_intent text, p_amount integer, p_currency text, p_livemode boolean, p_stripe_fee integer, p_available_on timestamptz)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  g shared.money_gifts;
  extra integer;
  sender_name text;
begin
  select * into g from shared.money_gifts where id = p_id for update;
  if not found then raise exception 'gift_missing'; end if;
  if g.stripe_payment_intent is not null and g.stripe_payment_intent <> p_intent then raise exception 'intent_mismatch'; end if;
  if g.livemode is distinct from p_livemode then raise exception 'mode_mismatch'; end if;
  if lower(p_currency) is distinct from 'thb' or g.amount_satang is distinct from p_amount then raise exception 'amount_mismatch'; end if;
  if g.status in ('paid', 'refunded') then return to_jsonb(g); end if;

  select clear_extra_days into strict extra from shared.money_gift_settings;
  update shared.money_gifts
     set status = 'paid', paid_at = now(), stripe_payment_intent = p_intent, stripe_fee_satang = p_stripe_fee
   where id = g.id returning * into g;
  insert into shared.money_gift_ledger (user_id, livemode, kind, amount_satang, available_at, gift_id, event_key)
  values (g.recipient_id, g.livemode, 'gift', g.net_satang,
          -- Stripe's date when known; otherwise a careful 7 days.
          coalesce(p_available_on, now() + interval '7 days') + make_interval(days => extra), g.id, 'gift:' || g.id);

  if g.livemode then
    select coalesce(nullif(btrim(p.display_name), ''), p.username, 'SAMECOR') into sender_name from public.profiles p where p.user_id = g.sender_id;
    perform shared.money_gift_notify(g.recipient_id, 'payment.gift', coalesce(sender_name, 'SAMECOR'),
      'ส่งของขวัญ ฿' || to_char(g.amount_satang / 100, 'FM999,999') || ' ให้คุณ' || case when g.message <> '' then ': ' || g.message else '' end,
      jsonb_build_object('gift_id', g.id, 'actor_id', g.sender_id));
  end if;
  return to_jsonb(g);
end $$;

-- Not paid in time or refused by the bank. A late payment can still settle it afterwards.
create or replace function public.money_gift_fail(p_id uuid, p_intent text) returns void
language sql security definer set search_path to '' as $$
  update shared.money_gifts set status = 'failed'
   where id = p_id and status = 'pending' and (stripe_payment_intent is null or stripe_payment_intent = p_intent);
$$;

-- p_refunded_total is Stripe's running total, so repeats and out-of-order calls are harmless.
create or replace function public.money_gift_refund(p_id uuid, p_intent text, p_refunded_total integer) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  g shared.money_gifts;
  before_net integer;
  after_net integer;
  cleared timestamptz;
begin
  select * into g from shared.money_gifts where id = p_id for update;
  if not found then raise exception 'gift_missing'; end if;
  if g.stripe_payment_intent is distinct from p_intent then raise exception 'intent_mismatch'; end if;
  if g.status not in ('paid', 'refunded') then raise exception 'gift_not_paid'; end if;
  if p_refunded_total is null or p_refunded_total > g.amount_satang then raise exception 'amount_mismatch'; end if;
  if p_refunded_total <= g.refunded_satang then return to_jsonb(g); end if;

  before_net := round(g.net_satang::numeric * g.refunded_satang / g.amount_satang);
  after_net := round(g.net_satang::numeric * p_refunded_total / g.amount_satang);
  select available_at into cleared from shared.money_gift_ledger where event_key = 'gift:' || g.id;
  if after_net > before_net then
    insert into shared.money_gift_ledger (user_id, livemode, kind, amount_satang, available_at, gift_id, event_key)
    values (g.recipient_id, g.livemode, 'refund', before_net - after_net, coalesce(cleared, now()), g.id, 'refund:' || g.id || ':' || p_refunded_total);
  end if;
  update shared.money_gifts
     set refunded_satang = p_refunded_total, status = case when p_refunded_total = amount_satang then 'refunded' else status end
   where id = g.id returning * into g;
  return to_jsonb(g);
end $$;

-- ---------- for signed-in people ----------

create or replace function public.money_gift_access() returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'allowed', shared.money_gift_allowed(auth.uid()),
    'is_open', s.mode = 'live' and s.is_open,
    'mode', s.mode, 'fee_bps', s.fee_bps, 'min_withdraw_satang', s.min_withdraw_satang)
  from shared.money_gift_settings s;
$$;

create or replace function shared.money_wallet_available(p_user uuid, p_live boolean) returns bigint
language sql stable security definer set search_path to '' as $$
  -- Money taken out or refunded counts at once; money in counts from its clearing date. A refund of a gift that has
  -- not cleared yet waits with it, so it does not eat into other gifts.
  select coalesce(sum(amount_satang), 0) from shared.money_gift_ledger
   where user_id = p_user and livemode = p_live and available_at <= now();
$$;

create or replace function public.money_wallet() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare
  uid uuid := auth.uid();
  s shared.money_gift_settings;
  live boolean;
  b shared.payout_profiles;
begin
  if uid is null then raise exception 'auth_required'; end if;
  select * into strict s from shared.money_gift_settings;
  live := s.mode = 'live';
  -- In live mode an artist always reaches their own money, even when new gifts are closed.
  if not live and not shared.money_gift_allowed(uid) then raise exception 'gifts_closed'; end if;
  select * into b from shared.payout_profiles where user_id = uid;
  return jsonb_build_object(
    'mode', s.mode,
    'min_withdraw_satang', s.min_withdraw_satang,
    'available_satang', shared.money_wallet_available(uid, live),
    'pending_satang', (select coalesce(sum(amount_satang), 0) from shared.money_gift_ledger
                        where user_id = uid and livemode = live and available_at > now()),
    'withdrawn_satang', (select coalesce(sum(amount_satang), 0) from shared.money_gift_payouts
                          where user_id = uid and livemode = live and status = 'transferred'),
    'bank', case
      when b.verified_at is not null then jsonb_build_object('name', b.bank_name, 'last4', right(b.account_number, 4))
      when not live then jsonb_build_object('name', 'TEST', 'last4', '0000') end,
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'amount_satang', p.amount_satang, 'status', p.status,
                    'bank_name', p.bank_name, 'last4', right(p.account_number, 4), 'transfer_ref', p.transfer_ref, 'note', p.note, 'created_at', p.created_at)
                    order by p.created_at desc), '[]')
                from (select * from shared.money_gift_payouts where user_id = uid and livemode = live order by created_at desc limit 20) p),
    'gifts', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'gift_key', g.gift_key, 'net_satang', g.net_satang, 'message', g.message,
                    'status', g.status, 'paid_at', g.paid_at, 'sender', coalesce(nullif(btrim(pr.display_name), ''), pr.username, 'SAMECOR'))
                    order by g.paid_at desc), '[]')
              from (select * from shared.money_gifts where recipient_id = uid and livemode = live and status in ('paid', 'refunded')
                    order by paid_at desc limit 50) g
              left join public.profiles pr on pr.user_id = g.sender_id));
end $$;

create or replace function public.money_wallet_withdraw(p_amount_satang integer, p_request_id uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  uid uuid := auth.uid();
  s shared.money_gift_settings;
  live boolean;
  b shared.payout_profiles;
  pid uuid;
begin
  if uid is null then raise exception 'auth_required'; end if;
  if p_request_id is null then raise exception 'invalid_request'; end if;
  select * into strict s from shared.money_gift_settings;
  live := s.mode = 'live';
  if not live and not shared.money_gift_allowed(uid) then raise exception 'gifts_closed'; end if;
  -- One at a time per person: two taps or two tabs cannot take the same money.
  perform pg_advisory_xact_lock(hashtextextended('money-wallet:' || uid::text, 0));
  select id into pid from shared.money_gift_payouts where user_id = uid and request_id = p_request_id;
  if found then return pid; end if;

  if not exists (select 1 from public.profiles p where p.user_id = uid and coalesce(p.account_status, 'active') = 'active') then
    raise exception 'account_not_active';
  end if;
  select * into b from shared.payout_profiles where user_id = uid;
  if b.verified_at is null then
    if live then raise exception 'bank_not_verified'; end if;
    b.bank_name := 'TEST'; b.account_number := '0000000000'; b.account_name := 'TEST';
  end if;
  if exists (select 1 from shared.money_gift_payouts where user_id = uid and livemode = live and status in ('requested', 'transferring')) then
    raise exception 'withdraw_in_progress';
  end if;
  if p_amount_satang is null or p_amount_satang < s.min_withdraw_satang then raise exception 'below_minimum'; end if;
  if p_amount_satang > shared.money_wallet_available(uid, live) then raise exception 'not_enough'; end if;

  insert into shared.money_gift_payouts (request_id, livemode, user_id, amount_satang, bank_name, account_number, account_name)
  values (p_request_id, live, uid, p_amount_satang, b.bank_name, b.account_number, b.account_name) returning id into pid;
  insert into shared.money_gift_ledger (user_id, livemode, kind, amount_satang, payout_id, event_key)
  values (uid, live, 'withdraw', -p_amount_satang, pid, 'withdraw:' || pid);
  return pid;
end $$;

-- The money goes back to the wallet. Only for a request that was not transferred.
create or replace function shared.money_payout_return(p shared.money_gift_payouts) returns void
language sql security definer set search_path to '' as $$
  insert into shared.money_gift_ledger (user_id, livemode, kind, amount_satang, payout_id, event_key)
  values (p.user_id, p.livemode, 'withdraw_back', p.amount_satang, p.id, 'withdraw_back:' || p.id);
$$;

create or replace function public.money_wallet_withdraw_cancel(p_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare p shared.money_gift_payouts;
begin
  update shared.money_gift_payouts set status = 'cancelled', updated_at = now()
   where id = p_id and user_id = auth.uid() and status = 'requested' returning * into p;
  if not found then raise exception 'cannot_cancel'; end if;
  perform shared.money_payout_return(p);
end $$;

-- ---------- back office (admins) ----------

create or replace function public.money_gift_admin_overview() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare live boolean;
begin
  if not public.is_admin_user() then raise exception 'admin_only'; end if;
  select mode = 'live' into strict live from shared.money_gift_settings;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from shared.money_gift_settings s),
    'owed_satang', (select coalesce(sum(amount_satang), 0) from shared.money_gift_ledger where livemode = live),
    'cleared_satang', (select coalesce(sum(amount_satang), 0) from shared.money_gift_ledger where livemode = live and available_at <= now()),
    'fees_satang', (select coalesce(sum(fee_satang - round(fee_satang::numeric * refunded_satang / amount_satang)), 0)
                     from shared.money_gifts where livemode = live and status in ('paid', 'refunded')),
    'stripe_fees_satang', (select coalesce(sum(stripe_fee_satang), 0) from shared.money_gifts where livemode = live and status in ('paid', 'refunded')),
    'payouts', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('display_name', pr.display_name, 'username', pr.username)
                    order by p.status in ('requested', 'transferring') desc, p.created_at desc), '[]')
                from (select * from shared.money_gift_payouts where livemode = live
                      order by status in ('requested', 'transferring') desc, created_at desc limit 100) p
                left join public.profiles pr on pr.user_id = p.user_id),
    'gifts', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'gift_key', g.gift_key, 'amount_satang', g.amount_satang, 'net_satang', g.net_satang,
                    'status', g.status, 'created_at', g.created_at, 'stripe_payment_intent', g.stripe_payment_intent,
                    'sender', sp.display_name, 'recipient', rp.display_name) order by g.created_at desc), '[]')
              from (select * from shared.money_gifts where livemode = live order by created_at desc limit 50) g
              left join public.profiles sp on sp.user_id = g.sender_id
              left join public.profiles rp on rp.user_id = g.recipient_id));
end $$;

-- start: "I am transferring this now" (the artist can no longer cancel) · done: needs the bank reference · reject: money goes back.
create or replace function public.money_gift_admin_payout(p_id uuid, p_action text, p_ref text default null, p_note text default '') returns void
language plpgsql security definer set search_path to '' as $$
declare
  p shared.money_gift_payouts;
  ref text := nullif(btrim(coalesce(p_ref, '')), '');
  why text := btrim(coalesce(p_note, ''));
begin
  if not public.is_admin_user() then raise exception 'admin_only'; end if;
  select * into p from shared.money_gift_payouts where id = p_id for update;
  if not found then raise exception 'payout_missing'; end if;

  if p_action = 'start' and p.status = 'requested' then
    update shared.money_gift_payouts set status = 'transferring', handled_by = auth.uid(), updated_at = now() where id = p.id;
  elsif p_action = 'done' and p.status = 'transferring' then
    if ref is null then raise exception 'ref_required'; end if;
    if exists (select 1 from shared.money_gift_payouts where transfer_ref = ref) then raise exception 'ref_used'; end if;
    update shared.money_gift_payouts set status = 'transferred', transfer_ref = ref, note = why, handled_by = auth.uid(), updated_at = now() where id = p.id;
    if p.livemode then
      perform shared.money_gift_notify(p.user_id, 'payout.gift', 'โอนเงินให้คุณแล้ว',
        '฿' || to_char(p.amount_satang / 100.0, 'FM999,999,990.00') || ' เข้าบัญชี ' || p.bank_name || ' ลงท้าย ' || right(p.account_number, 4),
        jsonb_build_object('payout_id', p.id));
    end if;
  elsif p_action = 'reject' and p.status in ('requested', 'transferring') then
    if why = '' then raise exception 'note_required'; end if;
    update shared.money_gift_payouts set status = 'rejected', note = why, handled_by = auth.uid(), updated_at = now() where id = p.id;
    perform shared.money_payout_return(p);
    if p.livemode then
      perform shared.money_gift_notify(p.user_id, 'payout.gift', 'ยังโอนเงินให้ไม่ได้', 'เงินกลับเข้ากระเป๋าแล้ว: ' || why, jsonb_build_object('payout_id', p.id));
    end if;
  else
    raise exception 'wrong_status';
  end if;

  insert into shared.admin_audit_log (actor_id, action, target_type, target_id, metadata)
  values (auth.uid(), 'money_gift_payout_' || p_action, 'money_gift_payout', p.id::text,
          jsonb_build_object('amount_satang', p.amount_satang, 'livemode', p.livemode, 'ref', ref, 'note', why));
end $$;

-- ---------- who may call what (Supabase grants every new function to everyone by default) ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'shared') and (p.proname like 'money\_gift%' or p.proname like 'money\_wallet%' or p.proname = 'money_payout_return')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

grant execute on function public.money_gift_access(), public.money_wallet(), public.money_wallet_withdraw(integer, uuid),
  public.money_wallet_withdraw_cancel(uuid), public.money_gift_admin_overview(), public.money_gift_admin_payout(uuid, text, text, text)
  to authenticated;

commit;

notify pgrst, 'reload schema';
