-- The parts of Supabase and of our database that money_gifts touches (shapes copied from production 2026-12-25).
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth; create schema shared; create schema anthem;
grant usage on schema public, auth, shared, anthem to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema shared grant select on tables to anon;
alter default privileges in schema shared grant all on tables to service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated, service_role;
create type public.app_role as enum ('admin', 'user');
create table public.user_roles (user_id uuid, role public.app_role);
create function public.has_role(_user_id uuid, _role public.app_role) returns boolean language sql stable security definer set search_path to 'public' as
  $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
create function public.is_admin_user() returns boolean language sql stable security definer set search_path to 'public' as
  $$ select coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) $$;
create table public.profiles (user_id uuid, display_name text, username text, account_status text);
create table anthem.user_blocks (blocker_id uuid, blocked_id uuid);
create function anthem.is_blocked_between(_a uuid, _b uuid) returns boolean language sql stable security definer set search_path to 'anthem' as
  $$ select exists (select 1 from anthem.user_blocks b where (b.blocker_id=_a and b.blocked_id=_b) or (b.blocker_id=_b and b.blocked_id=_a)) $$;
create table shared.payout_profiles (user_id uuid primary key, bank_name text not null, account_number text not null, account_name text not null, bank_book_path text, verified_at timestamptz, updated_at timestamptz not null default now());
create table shared.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, app text not null, kind text not null, title text not null, body text not null default '', link text not null default '', metadata jsonb not null default '{}', is_read bool not null default false, is_dismissed bool not null default false, created_at timestamptz not null default now());
create table shared.admin_audit_log (id uuid primary key default gen_random_uuid(), actor_id uuid not null, action text not null, target_type text not null default '', target_id text not null default '', metadata jsonb not null default '{}', created_at timestamptz not null default now());
-- a = admin, b = artist, c = buyer, d = blocked by b
insert into public.user_roles values ('00000000-0000-0000-0000-00000000000a', 'admin');
insert into public.profiles values ('00000000-0000-0000-0000-00000000000a','Admin','admin','active'),('00000000-0000-0000-0000-00000000000b','Artist','artist','active'),
  ('00000000-0000-0000-0000-00000000000c','Mina','mina',null),('00000000-0000-0000-0000-00000000000d','Dan','dan','active');
insert into anthem.user_blocks values ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000d');
