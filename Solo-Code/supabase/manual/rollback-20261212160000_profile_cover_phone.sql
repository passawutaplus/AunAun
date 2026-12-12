-- Rollback of 20261212160000_profile_cover_phone.sql (drops every phone cover crop; the wide covers stay).
-- A view cannot lose a column with CREATE OR REPLACE, so profiles_public is dropped and recreated exactly as
-- in 20261130120000_security_profiles_chat_docs.sql, with its grants from 20261013120000.

begin;

drop view if exists public.profiles_public;

create view public.profiles_public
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
  p.contact_email
from public.profiles p
where coalesce(p.account_status, 'active') = 'active';

revoke all on public.profiles_public from public, anon, authenticated;
grant select on public.profiles_public to anon, authenticated;
grant all on public.profiles_public to service_role;

drop trigger if exists profiles_cover_phone_reset on public.profiles;
drop function if exists public.profiles_cover_phone_reset();

alter table public.profiles drop column if exists cover_phone_url;

commit;

notify pgrst, 'reload schema';
