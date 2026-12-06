-- New chat extras (owner 2026-11-29, approved): edit within 15 minutes, away auto-reply, quick replies,
-- private room labels, comments pinned on a picture, event invites / meetups with RSVP and reminders.
-- Only additions: no existing row or column changes meaning.

-- ───────────── edit a message (15 minutes, "แก้ไขแล้ว") ─────────────
alter table shared.messages add column if not exists edited_at timestamptz;
-- Auto-replies are marked so they never answer each other.
alter table shared.messages add column if not exists auto_reply boolean not null default false;

create or replace function public.edit_message(p_message_id uuid, p_content text)
returns void
language plpgsql
security definer
set search_path to 'shared', 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_text text := btrim(coalesce(p_content, ''));
  v_updated integer;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if length(v_text) = 0 or length(v_text) > 4000 or shared.is_reserved_chat_content(v_text) or left(v_text, 9) = '__APLUS1_' or left(v_text, 12) = '__SC_PLAN__:' then
    raise exception 'EDIT_TEXT_INVALID';
  end if;

  update shared.messages
     set content = v_text,
         edited_at = now()
   where id = p_message_id
     and sender_id = v_uid
     and deleted_at is null
     and coalesce(message_type, 'text') = 'text'
     and not auto_reply
     and left(coalesce(content, ''), 9) <> '__APLUS1_'
     and left(coalesce(content, ''), 12) <> '__SC_PLAN__:'
     and created_at > now() - interval '15 minutes';

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'EDIT_NOT_ALLOWED';
  end if;
end;
$$;
revoke all on function public.edit_message(uuid, text) from public, anon;
grant execute on function public.edit_message(uuid, text) to authenticated;

-- ───────────── who else is in a room ─────────────
create or replace function shared.chat_others(p_conversation_id uuid, p_me uuid)
returns setof uuid
language sql
stable
security definer
set search_path to 'shared', 'public'
as $$
  select distinct u from (
    select c.client_id as u from shared.conversations c where c.id = p_conversation_id
    union all
    select c.freelancer_id from shared.conversations c where c.id = p_conversation_id
    union all
    select m.user_id from shared.conversation_members m where m.conversation_id = p_conversation_id
  ) x
  where u is not null and u is distinct from p_me;
$$;
revoke all on function shared.chat_others(uuid, uuid) from public, anon, authenticated;

-- ───────────── quick replies (my saved texts) ─────────────
create table if not exists shared.chat_quick_replies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 40),
  body text not null check (length(btrim(body)) between 1 and 1000),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists chat_quick_replies_user_idx on shared.chat_quick_replies (user_id, sort);
alter table shared.chat_quick_replies enable row level security;
drop policy if exists chat_quick_replies_own on shared.chat_quick_replies;
create policy chat_quick_replies_own on shared.chat_quick_replies
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on shared.chat_quick_replies to authenticated;

-- ───────────── away auto-reply (1:1 rooms, once per room every 12 hours) ─────────────
create table if not exists shared.chat_away (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  message text not null default '' check (length(message) <= 500),
  until timestamptz,
  updated_at timestamptz not null default now()
);
alter table shared.chat_away enable row level security;
drop policy if exists chat_away_own on shared.chat_away;
create policy chat_away_own on shared.chat_away
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on shared.chat_away to authenticated;

create table if not exists shared.chat_away_log (
  conversation_id uuid not null references shared.conversations(id) on delete cascade,
  user_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
alter table shared.chat_away_log enable row level security;

create or replace function shared.trg_chat_away_reply()
returns trigger
language plpgsql
security definer
set search_path to 'shared', 'public'
as $$
declare
  conv shared.conversations%rowtype;
  v_to uuid;
  a shared.chat_away%rowtype;
begin
  if new.auto_reply or new.deleted_at is not null or coalesce(new.message_type, 'text') = 'system' then
    return new;
  end if;
  select * into conv from shared.conversations where id = new.conversation_id;
  if not found or coalesce(conv.conversation_type, '') = 'group' or coalesce(conv.kind, '') in ('group', 'studio') then
    return new;
  end if;
  v_to := case when conv.client_id = new.sender_id then conv.freelancer_id else conv.client_id end;
  if v_to is null or v_to = new.sender_id then
    return new;
  end if;
  select * into a from shared.chat_away where user_id = v_to;
  if not found or not a.enabled or btrim(a.message) = '' or (a.until is not null and a.until <= now()) then
    return new;
  end if;
  if exists (
    select 1 from shared.chat_away_log l
    where l.conversation_id = new.conversation_id and l.user_id = v_to and l.sent_at > now() - interval '12 hours'
  ) then
    return new;
  end if;

  insert into shared.chat_away_log (conversation_id, user_id, sent_at)
  values (new.conversation_id, v_to, now())
  on conflict (conversation_id, user_id) do update set sent_at = excluded.sent_at;

  -- Never block the message that came in (e.g. a locked room refuses the reply).
  begin
    insert into shared.messages (conversation_id, sender_id, content, message_type, auto_reply)
    values (new.conversation_id, v_to, btrim(a.message), 'text', true);
  exception when others then
    null;
  end;
  return new;
end;
$$;
drop trigger if exists trg_chat_away_reply on shared.messages;
create trigger trg_chat_away_reply
  after insert on shared.messages
  for each row execute function shared.trg_chat_away_reply();

-- ───────────── private room label (only its owner sees it) ─────────────
alter table shared.conversation_prefs add column if not exists label text;
alter table shared.conversation_prefs drop constraint if exists conversation_prefs_label_check;
alter table shared.conversation_prefs add constraint conversation_prefs_label_check
  check (label is null or label in ('inquiry', 'working', 'awaiting_payment', 'done'));

-- ───────────── comments pinned on a picture ─────────────
create table if not exists shared.message_annotations (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references shared.messages(id) on delete cascade,
  conversation_id uuid not null references shared.conversations(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  x real not null check (x >= 0 and x <= 1),
  y real not null check (y >= 0 and y <= 1),
  body text not null check (length(btrim(body)) between 1 and 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists message_annotations_msg_idx on shared.message_annotations (message_id, created_at);
create index if not exists message_annotations_conv_idx on shared.message_annotations (conversation_id);
alter table shared.message_annotations enable row level security;
drop policy if exists message_annotations_read on shared.message_annotations;
create policy message_annotations_read on shared.message_annotations
  for select to authenticated
  using (shared.is_conversation_participant(conversation_id));
drop policy if exists message_annotations_insert on shared.message_annotations;
create policy message_annotations_insert on shared.message_annotations
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and shared.is_conversation_participant(conversation_id)
    and exists (
      select 1 from shared.messages m
      where m.id = message_id and m.conversation_id = message_annotations.conversation_id
        and m.message_type = 'image' and m.deleted_at is null
    )
  );
-- Anyone in the room can mark a comment done (or open it again).
drop policy if exists message_annotations_update on shared.message_annotations;
create policy message_annotations_update on shared.message_annotations
  for update to authenticated
  using (shared.is_conversation_participant(conversation_id))
  with check (shared.is_conversation_participant(conversation_id));
drop policy if exists message_annotations_delete_own on shared.message_annotations;
create policy message_annotations_delete_own on shared.message_annotations
  for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, insert, update, delete on shared.message_annotations to authenticated;

create or replace function shared.trg_message_annotation_notify()
returns trigger
language plpgsql
security definer
set search_path to 'shared', 'public'
as $$
declare
  v_name text;
  v_to uuid;
begin
  select coalesce(nullif(btrim(p.display_name), ''), p.username, 'มีคอมเมนต์ใหม่') into v_name
  from public.profiles p where p.user_id = new.user_id limit 1;
  for v_to in select shared.chat_others(new.conversation_id, new.user_id) loop
    insert into shared.notifications (user_id, app, kind, title, body, link, metadata, is_read, is_dismissed)
    values (
      v_to, 'anthem', 'chat.annotation', coalesce(v_name, 'มีคอมเมนต์ใหม่'),
      'คอมเมนต์บนรูป: ' || left(btrim(new.body), 100),
      '/chat/' || new.conversation_id::text,
      jsonb_build_object('conversation_id', new.conversation_id, 'message_id', new.message_id,
        'sender_id', new.user_id, 'idempotency_key', 'annot-' || new.id::text),
      false, false
    );
  end loop;
  return new;
end;
$$;
drop trigger if exists trg_message_annotation_notify on shared.message_annotations;
create trigger trg_message_annotation_notify
  after insert on shared.message_annotations
  for each row execute function shared.trg_message_annotation_notify();

-- ───────────── event invites and meetups (RSVP + reminders) ─────────────
create table if not exists shared.chat_plans (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references shared.conversations(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('event', 'meetup')),
  event_id uuid references anthem.events(id) on delete set null,
  title text not null check (length(btrim(title)) between 1 and 120),
  starts_at timestamptz,
  place text check (place is null or length(place) <= 200),
  note text check (note is null or length(note) <= 500),
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chat_plans_conv_idx on shared.chat_plans (conversation_id, created_at desc);
create index if not exists chat_plans_starts_idx on shared.chat_plans (starts_at) where cancelled_at is null;
alter table shared.chat_plans enable row level security;
drop policy if exists chat_plans_read on shared.chat_plans;
create policy chat_plans_read on shared.chat_plans
  for select to authenticated
  using (shared.is_conversation_participant(conversation_id));
drop policy if exists chat_plans_insert on shared.chat_plans;
create policy chat_plans_insert on shared.chat_plans
  for insert to authenticated
  with check (created_by = (select auth.uid()) and shared.is_conversation_participant(conversation_id));
drop policy if exists chat_plans_update_own on shared.chat_plans;
create policy chat_plans_update_own on shared.chat_plans
  for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
grant select, insert, update on shared.chat_plans to authenticated;

create table if not exists shared.chat_plan_rsvps (
  plan_id uuid not null references shared.chat_plans(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'no')),
  updated_at timestamptz not null default now(),
  reminded_day boolean not null default false,
  reminded_hour boolean not null default false,
  primary key (plan_id, user_id)
);
alter table shared.chat_plan_rsvps enable row level security;
drop policy if exists chat_plan_rsvps_read on shared.chat_plan_rsvps;
create policy chat_plan_rsvps_read on shared.chat_plan_rsvps
  for select to authenticated
  using (exists (select 1 from shared.chat_plans p where p.id = plan_id and shared.is_conversation_participant(p.conversation_id)));
drop policy if exists chat_plan_rsvps_insert_own on shared.chat_plan_rsvps;
create policy chat_plan_rsvps_insert_own on shared.chat_plan_rsvps
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from shared.chat_plans p where p.id = plan_id and shared.is_conversation_participant(p.conversation_id))
  );
drop policy if exists chat_plan_rsvps_update_own on shared.chat_plan_rsvps;
create policy chat_plan_rsvps_update_own on shared.chat_plan_rsvps
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update (status, updated_at) on shared.chat_plan_rsvps to authenticated;

-- The person who made the plan hears each answer.
create or replace function shared.trg_chat_plan_rsvp_notify()
returns trigger
language plpgsql
security definer
set search_path to 'shared', 'public'
as $$
declare
  p shared.chat_plans%rowtype;
  v_name text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then
    return new;
  end if;
  select * into p from shared.chat_plans where id = new.plan_id;
  if not found or p.created_by = new.user_id then
    return new;
  end if;
  select coalesce(nullif(btrim(pr.display_name), ''), pr.username, 'มีคนตอบนัด') into v_name
  from public.profiles pr where pr.user_id = new.user_id limit 1;
  insert into shared.notifications (user_id, app, kind, title, body, link, metadata, is_read, is_dismissed)
  values (
    p.created_by, 'anthem', 'chat.plan_rsvp', coalesce(v_name, 'มีคนตอบนัด'),
    case new.status when 'going' then 'ไปด้วย: ' when 'maybe' then 'ยังไม่แน่ใจ: ' else 'ไปไม่ได้: ' end || p.title,
    '/chat/' || p.conversation_id::text,
    jsonb_build_object('conversation_id', p.conversation_id, 'plan_id', p.id, 'sender_id', new.user_id,
      'idempotency_key', 'rsvp-' || p.id::text || '-' || new.user_id::text || '-' || new.status),
    false, false
  );
  return new;
end;
$$;
drop trigger if exists trg_chat_plan_rsvp_notify on shared.chat_plan_rsvps;
create trigger trg_chat_plan_rsvp_notify
  after insert or update of status on shared.chat_plan_rsvps
  for each row execute function shared.trg_chat_plan_rsvp_notify();

-- Reminders for people who said "ไป": the day before, and 1 hour before a meetup.
create or replace function shared.run_chat_plan_reminders()
returns integer
language plpgsql
security definer
set search_path to 'shared', 'public'
as $$
declare
  r record;
  n integer := 0;
  v_at text;
begin
  for r in
    select rv.plan_id, rv.user_id, p.title, p.place, p.starts_at, p.kind, p.conversation_id,
           (not rv.reminded_hour and p.kind = 'meetup' and now() >= p.starts_at - interval '1 hour') as hour_due
    from shared.chat_plan_rsvps rv
    join shared.chat_plans p on p.id = rv.plan_id
    where rv.status = 'going'
      and p.cancelled_at is null
      and p.starts_at is not null
      and p.starts_at > now()
      and (
        (not rv.reminded_day and now() >= p.starts_at - interval '24 hours' and now() < p.starts_at - interval '2 hours')
        or (not rv.reminded_hour and p.kind = 'meetup' and now() >= p.starts_at - interval '1 hour')
      )
  loop
    v_at := to_char(r.starts_at at time zone 'Asia/Bangkok', 'HH24:MI');
    insert into shared.notifications (user_id, app, kind, title, body, link, metadata, is_read, is_dismissed)
    values (
      r.user_id, 'anthem', 'chat.plan_reminder', r.title,
      case
        when r.hour_due then 'อีก 1 ชั่วโมง · ' || v_at || ' น.'
        when r.kind = 'event' then 'พรุ่งนี้มีอีเวนต์ที่คุณจะไป'
        else 'พรุ่งนี้ ' || v_at || ' น.'
      end || coalesce(' · ' || nullif(btrim(r.place), ''), ''),
      '/chat/' || r.conversation_id::text,
      jsonb_build_object('conversation_id', r.conversation_id, 'plan_id', r.plan_id,
        'idempotency_key', 'plan-' || r.plan_id::text || '-' || r.user_id::text || case when r.hour_due then '-h' else '-d' end),
      false, false
    );
    update shared.chat_plan_rsvps
       set reminded_hour = reminded_hour or r.hour_due,
           reminded_day = true
     where plan_id = r.plan_id and user_id = r.user_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function shared.run_chat_plan_reminders() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'samecor-chat-plan-reminders') then
    perform cron.unschedule('samecor-chat-plan-reminders');
  end if;
  perform cron.schedule('samecor-chat-plan-reminders', '*/15 * * * *', 'select shared.run_chat_plan_reminders()');
end $$;

-- ───────────── chat push preview for plan cards and auto-replies ─────────────
do $$
declare
  d text;
begin
  d := pg_get_functiondef('shared.trg_messages_bump_and_notify'::regproc);
  if position('__SC_PLAN__' in d) = 0 then
    d := replace(
      d,
      $q$  ELSIF content_text LIKE '%__APLUS1_%' THEN$q$,
      $q$  ELSIF left(content_text, 12) = '__SC_PLAN__:' THEN
    preview := CASE WHEN content_text LIKE '%"kind":"meetup"%' THEN 'ชวนนัดเจอ' ELSE 'ชวนไปอีเวนต์ด้วยกัน' END;
  ELSIF content_text LIKE '%__APLUS1_%' THEN$q$
    );
    if position('__SC_PLAN__' in d) = 0 then
      raise exception 'chat preview patch did not apply';
    end if;
    execute d;
  end if;
end $$;
