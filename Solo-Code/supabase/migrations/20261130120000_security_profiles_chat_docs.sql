-- Security hardening found by the 2026-11 pre-launch audit (re-checked on the live DB 2026-11-30).
-- Rollback: Solo-Code/supabase/manual/rollback-20261130120000_security_profiles_chat_docs.sql
--
-- 1. profiles_public obeys the privacy switches in profiles.public_visibility
--    (bio / skills / location / socials). Before this the switches only hid fields in the UI.
-- 2. Signed-out visitors can no longer read personal columns straight from public.profiles
--    (they still get them through profiles_public, masked as above). Signed-out code only
--    reads user_id / display_name / username / avatar_url / is_verified from the table.
-- 3. shared.conversations: a chat member could UPDATE any column (move the room to other
--    people, change its kind). Direct client updates may now only change the pinned message.
--    RPCs and triggers run as SECURITY DEFINER (current_user = owner) and are not affected.
-- 4. shared.studio_documents: the issuer could write the client's fields (marked paid,
--    payment note, responded at) or point a document at any user. Those fields now change
--    only through studio_doc_client_respond (SECURITY DEFINER).

begin;

-- 1 ------------------------------------------------------------------------------------
create or replace view public.profiles_public
with (security_barrier = true) as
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

-- 2 ------------------------------------------------------------------------------------
revoke select (bio, contact_email, experience, facebook, instagram, line_id, location,
               opportunity_note, skills, website)
  on public.profiles from anon;

-- 3 ------------------------------------------------------------------------------------
create or replace function shared.conversations_guard_client_update()
returns trigger
language plpgsql
set search_path = shared, pg_temp
as $$
begin
  -- SECURITY INVOKER on purpose: current_user is the API role only for direct client writes.
  if current_user in ('anon', 'authenticated') then
    if (new.id, new.kind, new.conversation_type, new.request_id, new.client_id,
        new.freelancer_id, new.created_by, new.studio_id, new.project_id, new.service_id,
        new.project_title, new.title, new.group_tag, new.last_message_at, new.created_at)
       is distinct from
       (old.id, old.kind, old.conversation_type, old.request_id, old.client_id,
        old.freelancer_id, old.created_by, old.studio_id, old.project_id, old.service_id,
        old.project_title, old.title, old.group_tag, old.last_message_at, old.created_at)
    then
      raise exception 'CONVERSATION_FIELDS_LOCKED' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_conversations_guard_client_update on shared.conversations;
create trigger trg_conversations_guard_client_update
  before update on shared.conversations
  for each row execute function shared.conversations_guard_client_update();

-- 4 ------------------------------------------------------------------------------------
create or replace function shared.studio_documents_guard_client_fields()
returns trigger
language plpgsql
set search_path = shared, public, pg_temp
as $$
begin
  -- SECURITY INVOKER on purpose: studio_doc_client_respond (SECURITY DEFINER) is not checked.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.client_marked_paid_at is not null
       or new.client_payment_note is not null
       or new.responded_at is not null then
      raise exception 'STUDIO_DOC_CLIENT_FIELDS' using errcode = '42501';
    end if;
  else
    if (new.owner_id, new.conversation_id, new.client_user_id, new.kind, new.quote_id,
        new.invoice_id, new.doc_number, new.client_marked_paid_at, new.client_payment_note,
        new.responded_at)
       is distinct from
       (old.owner_id, old.conversation_id, old.client_user_id, old.kind, old.quote_id,
        old.invoice_id, old.doc_number, old.client_marked_paid_at, old.client_payment_note,
        old.responded_at)
    then
      raise exception 'STUDIO_DOC_FIELDS_LOCKED' using errcode = '42501';
    end if;
  end if;

  -- A document may only name a client who is in its chat (and is not the issuer).
  if new.client_user_id is not null and (
       new.conversation_id is null
       or new.client_user_id = new.owner_id
       or not shared.user_in_conversation(new.conversation_id, new.client_user_id)) then
    raise exception 'STUDIO_DOC_CLIENT_NOT_IN_CHAT' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_studio_documents_guard_client_fields on shared.studio_documents;
create trigger trg_studio_documents_guard_client_fields
  before insert or update on shared.studio_documents
  for each row execute function shared.studio_documents_guard_client_fields();

commit;
