-- Address on the public profile (owner 2026-12-22): hidden, province only, or the full address.
-- Before: Settings > Privacy > Location was on/off and "on" sent the whole address (house number and postal code)
-- to anyone who reads profiles_public, signed in or not. Now the full address leaves the database only when the
-- person picks it: public_visibility.location_detail = 'full'. Everyone who has not chosen shows the province.
-- `location: false` still hides it. Nothing is deleted: the person's own row in public.profiles is unchanged.
-- Rollback: Solo-Code/supabase/manual/rollback-20261222120000_profile_location_detail.sql

begin;

-- 'hidden' | 'province' | 'full'. Anything unknown or never chosen is 'province', never the full address.
create or replace function public.profile_location_mode(_visibility jsonb)
returns text
language sql
immutable parallel safe
set search_path to ''
as $$
  select case
    when _visibility ->> 'location' = 'false' then 'hidden'
    when _visibility ->> 'location_detail' = 'full' then 'full'
    else 'province'
  end;
$$;

-- The province of a saved address; an older profile only has the text "district, province", so its last part is used.
create or replace function public.profile_province(_address jsonb, _location text)
returns text
language sql
immutable parallel safe
set search_path to ''
as $$
  select coalesce(
    nullif(btrim(_address ->> 'province'), ''),
    nullif(btrim(regexp_replace(_location, '^.*,', '')), '')
  );
$$;

revoke all on function public.profile_location_mode(jsonb) from public;
revoke all on function public.profile_province(jsonb, text) from public;
grant execute on function public.profile_location_mode(jsonb) to anon, authenticated, service_role;
grant execute on function public.profile_province(jsonb, text) to anon, authenticated, service_role;

-- profiles_public as in 20261212160000_profile_cover_phone.sql; only location and profile_address change.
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
  case public.profile_location_mode(p.public_visibility)
    when 'full' then p.location
    when 'province' then public.profile_province(p.profile_address, p.location)
  end as location,
  case public.profile_location_mode(p.public_visibility)
    when 'full' then p.profile_address
    when 'province' then jsonb_strip_nulls(jsonb_build_object('province', public.profile_province(p.profile_address, p.location)))
    else '{}'::jsonb
  end as profile_address,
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
