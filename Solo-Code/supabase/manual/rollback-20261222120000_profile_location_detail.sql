-- Rollback of 20261222120000_profile_location_detail.sql: profiles_public sends the full address again.
-- This makes house numbers public again for everyone who has not hidden their location.

begin;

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

drop function if exists public.profile_location_mode(jsonb);
drop function if exists public.profile_province(jsonb, text);

commit;

notify pgrst, 'reload schema';
