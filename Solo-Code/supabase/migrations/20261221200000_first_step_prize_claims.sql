-- SAMECOR Creative First Step · Open Call 2027: telling the winners and getting a delivery address (owner 2026-12-21).
-- After results day (28 Feb 2027) the team sends each winner one notice in three places: a chat message from the team
-- account, an e-mail and a notification on the site (edge function first-step-winners). The notice links to
-- /firststep/prize, where the winner types where to send the prize. The winner may also answer in the chat.
--
-- Address data is kept to the minimum (recipient name, phone, address) and wiped 30 days after the team marks the
-- prize shipped (daily cron first-step-purge-addresses), so a lost parcel can still be traced. Nothing else is
-- stored about the person. New table and functions only; nothing existing changes.
begin;

create table if not exists anthem.first_step_prize_claims (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  prize text not null check (prize in ('samecor-pick', 'popular-vote', 'sponsor-pick')),
  -- What the winner sees, e.g. "SAMECOR Pick" or "XPPen Pick". Set by the team.
  prize_label text not null check (char_length(prize_label) between 1 and 80),
  notified_at timestamptz,
  -- Filled by the winner on /firststep/prize (first_step_submit_address). Wiped 30 days after shipped_at.
  recipient_name text check (recipient_name is null or char_length(recipient_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 30),
  address text check (address is null or char_length(address) <= 600),
  submitted_at timestamptz,
  shipped_at timestamptz,
  address_purged_at timestamptz,
  created_at timestamptz not null default now(),
  -- One prize label per work (a work can't win the same Sponsor Pick twice).
  unique (work_id, prize_label)
);

create index if not exists first_step_prize_claims_user_idx on anthem.first_step_prize_claims (user_id);

alter table anthem.first_step_prize_claims enable row level security;

-- A winner sees only their own rows; the team (admin role) sees all. All writes go through the functions below.
drop policy if exists first_step_claims_read on anthem.first_step_prize_claims;
create policy first_step_claims_read on anthem.first_step_prize_claims
  for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'::public.app_role));

revoke all on anthem.first_step_prize_claims from anon, authenticated;
grant select on anthem.first_step_prize_claims to authenticated;
grant all on anthem.first_step_prize_claims to service_role;

-- The winner gives (or corrects) where to send the prize. Allowed until the team marks it shipped.
create or replace function public.first_step_submit_address(
  p_claim_id uuid,
  p_recipient_name text,
  p_phone text,
  p_address text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_recipient_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_row anthem.first_step_prize_claims%rowtype;
begin
  if v_uid is null then
    raise exception 'AUTH: กรุณาเข้าสู่ระบบก่อน' using errcode = 'P0001';
  end if;
  select * into v_row from anthem.first_step_prize_claims where id = p_claim_id for update;
  if not found or v_row.user_id <> v_uid then
    raise exception 'NOT_FOUND: ไม่พบรางวัลนี้ในบัญชีของคุณ' using errcode = 'P0001';
  end if;
  if v_row.shipped_at is not null then
    raise exception 'SHIPPED: ส่งของรางวัลแล้ว แก้ที่อยู่ไม่ได้ ทักทีม SAMECOR ในแชทได้เลย' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 2 and 120
     or v_phone !~ '^[0-9+() -]{9,30}$'
     or char_length(v_address) not between 10 and 600 then
    raise exception 'INVALID: กรอกชื่อ เบอร์โทร และที่อยู่ให้ครบ' using errcode = 'P0001';
  end if;
  update anthem.first_step_prize_claims
     set recipient_name = v_name, phone = v_phone, address = v_address, submitted_at = now()
   where id = p_claim_id;
end;
$$;
revoke all on function public.first_step_submit_address(uuid, text, text, text) from public, anon;
grant execute on function public.first_step_submit_address(uuid, text, text, text) to authenticated;

-- The team marks a prize shipped. Its address is wiped 30 days later.
create or replace function public.first_step_mark_shipped(p_claim_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  update anthem.first_step_prize_claims set shipped_at = coalesce(shipped_at, now()) where id = p_claim_id;
end;
$$;
revoke all on function public.first_step_mark_shipped(uuid) from public, anon;
grant execute on function public.first_step_mark_shipped(uuid) to authenticated;

-- Wipes the name, phone and address of prizes shipped more than 30 days ago.
create or replace function public.first_step_purge_addresses()
returns integer
language sql
security definer
set search_path = ''
as $$
  with done as (
    update anthem.first_step_prize_claims
       set recipient_name = null, phone = null, address = null, address_purged_at = now()
     where shipped_at < now() - interval '30 days'
       and address_purged_at is null
    returning 1
  )
  select count(*)::int from done;
$$;
revoke all on function public.first_step_purge_addresses() from public, anon, authenticated;

select cron.unschedule('first-step-purge-addresses')
 where exists (select 1 from cron.job where jobname = 'first-step-purge-addresses');
select cron.schedule('first-step-purge-addresses', '30 19 * * *', $$select public.first_step_purge_addresses()$$);

-- Sends the winner notices through the edge function first-step-winners (service role only, e.g. the SQL editor):
--   select public.first_step_send_winner_notices(
--     '<team account user id>',
--     '[{"work_id":"…","prize":"samecor-pick","prize_label":"SAMECOR Pick"}]'::jsonb,
--     true);  -- true = dry run: only lists who would get it
-- The function answers asynchronously; read the result in net._http_response.
create or replace function public.first_step_send_winner_notices(p_sender uuid, p_winners jsonb, p_dry_run boolean default true)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'push_dispatch_secret' limit 1;
  if v_secret is null then
    raise exception 'no push_dispatch_secret in vault';
  end if;
  return net.http_post(
    url := 'https://zkflkpbmbozrchqncpzi.supabase.co/functions/v1/first-step-winners',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
    body := jsonb_build_object('sender_id', p_sender, 'winners', p_winners, 'dry_run', p_dry_run),
    timeout_milliseconds := 60000
  );
end;
$$;
revoke all on function public.first_step_send_winner_notices(uuid, jsonb, boolean) from public, anon, authenticated;

commit;
