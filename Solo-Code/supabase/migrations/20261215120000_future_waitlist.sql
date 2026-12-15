-- Future tab waitlist (owner 2026-12-15): who wants to hear when Jobs (Q2 2027) or Shops (Q4 2027) open, and as
-- which role. One row per person per feature. Signed-in members only, each sees and changes only their own row;
-- the team reads the list with the service role. No email is stored here: email_ok says whether the person wants an
-- email too, sent to their account's address. New table only; nothing existing changes.
begin;

create table if not exists anthem.future_waitlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('jobs', 'shops')),
  roles text[] not null check (
    cardinality(roles) between 1 and 2
    and (
      (feature = 'jobs' and roles <@ array['seek', 'hire']::text[])
      or (feature = 'shops' and roles <@ array['sell', 'buy']::text[])
    )
  ),
  email_ok boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, feature)
);

alter table anthem.future_waitlist enable row level security;

drop policy if exists future_waitlist_read_own on anthem.future_waitlist;
create policy future_waitlist_read_own on anthem.future_waitlist
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists future_waitlist_insert_own on anthem.future_waitlist;
create policy future_waitlist_insert_own on anthem.future_waitlist
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists future_waitlist_update_own on anthem.future_waitlist;
create policy future_waitlist_update_own on anthem.future_waitlist
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists future_waitlist_delete_own on anthem.future_waitlist;
create policy future_waitlist_delete_own on anthem.future_waitlist
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on anthem.future_waitlist from anon;
grant select, insert, update, delete on anthem.future_waitlist to authenticated;
grant all on anthem.future_waitlist to service_role;

commit;
