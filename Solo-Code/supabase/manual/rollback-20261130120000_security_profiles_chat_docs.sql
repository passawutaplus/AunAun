-- Rollback for 20261130120000_security_profiles_chat_docs.sql (restores the 2026-11-30 state).
begin;

drop trigger if exists trg_studio_documents_guard_client_fields on shared.studio_documents;
drop function if exists shared.studio_documents_guard_client_fields();

drop trigger if exists trg_conversations_guard_client_update on shared.conversations;
drop function if exists shared.conversations_guard_client_update();

grant select (bio, contact_email, experience, facebook, instagram, line_id, location,
              opportunity_note, skills, website)
  on public.profiles to anon;

create or replace view public.profiles_public
with (security_barrier = true) as
select p.user_id, p.id, p.display_name, p.username, p.avatar_url, p.bio, p.role, p.skills,
  p.experience, p.website, p.instagram, p.facebook, p.line_id, p.social_links, p.cover_url,
  p.is_verified, p.location, p.profile_address, p.opportunity_status, p.opportunity_types,
  p.opportunity_note, p.open_for_work, p.open_for_work_badge, p.preferred_categories,
  p.created_at, p.updated_at, p.availability_status, p.hourly_rate_min, p.daily_rate_min,
  p.project_rate_note, p.last_active_at, p.cv_photo_url, public.cv_public_projection(p.cv) as cv,
  p.public_visibility, p.sc_categories, p.contact_email
from public.profiles p
where coalesce(p.account_status, 'active') = 'active';

commit;
