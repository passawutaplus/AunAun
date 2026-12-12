-- Phone cover (owner 2026-12-12): on phones the redesign profile shows the cover at 4:3 landscape with the
-- profile picture over its bottom. The owner crops it separately in My Studio > Profile (StudioCover.tsx);
-- desktop keeps the wide crop in cover_url. Additive only: one nullable column, its column grants, a trigger
-- that drops a stale phone crop, and profiles_public with the column appended at the end.
-- The app works before this runs (selects fall back to the columns without cover_phone_url).
-- Rollback: Solo-Code/supabase/manual/rollback-20261212160000_profile_cover_phone.sql

begin;

alter table public.profiles add column if not exists cover_phone_url text;

-- Same column-grant pattern as the other redesign profile columns (anon reads are column-scoped).
grant select (cover_phone_url) on public.profiles to anon, authenticated;
grant update (cover_phone_url) on public.profiles to authenticated;

-- A phone crop belongs to one picture. When the cover is removed or a new picture comes in (new original),
-- from any client (old site, account deletion scrub) and the same update did not set a phone crop, clear it.
-- Repositioning the wide crop alone (same original) keeps it.
create or replace function public.profiles_cover_phone_reset()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.cover_phone_url is not distinct from old.cover_phone_url
     and (new.cover_url is null or new.cover_original_url is distinct from old.cover_original_url) then
    new.cover_phone_url := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_cover_phone_reset on public.profiles;
create trigger profiles_cover_phone_reset
  before update of cover_url, cover_original_url on public.profiles
  for each row execute function public.profiles_cover_phone_reset();

-- profiles_public as in 20261130120000_security_profiles_chat_docs.sql, cover_phone_url appended last.
create or replace view public.profiles_public
with (security_barrier = true, security_invoker = false) as
select
  p.user_id,
  p.id,
  p.display_name,
  p.username,
  p.avatar_url,
  case when coalesce(p.public_visibility ->> 'bio', 'true') = 'false' then null else p.bio end as bio,
  p.role,
  case when coalesce(p.public_visibility ->> 'skills', 'true') = 'false' then null else p.skills end as skills,
  p.experience,
  case when coalesce(p.public_visibility ->> 'socials', 'true') = 'false' then null else p.website end as website,
  case when coalesce(p.public_visibility ->> 'socials', 'true') = 'false' then null else p.instagram end as instagram,
  case when coalesce(p.public_visibility ->> 'socials', 'true') = 'false' then null else p.facebook end as facebook,
  case when coalesce(p.public_visibility ->> 'socials', 'true') = 'false' then null else p.line_id end as line_id,
  case when coalesce(p.public_visibility ->> 'socials', 'true') = 'false' then '[]'::jsonb else p.social_links end as social_links,
  p.cover_url,
  p.is_verified,
  case when coalesce(p.public_visibility ->> 'location', 'true') = 'false' then null else p.location end as location,
  case when coalesce(p.public_visibility ->> 'location', 'true') = 'false' then '{}'::jsonb else p.profile_address end as profile_address,
  p.opportunity_status,
  p.opportunity_types,
  p.opportunity_note,
  p.open_for_work,
  p.open_for_work_badge,
  p.preferred_categories,
  p.created_at,
  p.updated_at,
  p.availability_status,
  p.hourly_rate_min,
  p.daily_rate_min,
  p.project_rate_note,
  p.last_active_at,
  p.cv_photo_url,
  public.cv_public_projection(p.cv) as cv,
  p.public_visibility,
  p.sc_categories,
  p.contact_email,
  p.cover_phone_url
from public.profiles p
where coalesce(p.account_status, 'active') = 'active';

commit;

notify pgrst, 'reload schema';
