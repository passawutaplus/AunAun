-- Redesign chat, group extras (owner 2026-12-06): polls, invite links, several pinned messages,
-- and "notify me only when mentioned". New tables only; one new column on conversation_prefs (default keeps
-- today's behaviour); the mute trigger learns the mentions mode. Nothing existing is deleted.
-- Client tables must also be listed in Anthem-Code/src/integrations/supabase/tableRouting.ts (SHARED_TABLE_NAMES).

-- 1) Polls ----------------------------------------------------------------------------------------
create table if not exists shared.chat_polls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references shared.conversations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 140),
  options text[] not null check (array_length(options, 1) between 2 and 6),
  multi boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chat_polls_conv_idx on shared.chat_polls (conversation_id, created_at desc);
alter table shared.chat_polls enable row level security;
drop policy if exists chat_polls_read on shared.chat_polls;
create policy chat_polls_read on shared.chat_polls
  for select to authenticated using (shared.is_conversation_participant(conversation_id));
drop policy if exists chat_polls_insert on shared.chat_polls;
create policy chat_polls_insert on shared.chat_polls
  for insert to authenticated
  with check (created_by = (select auth.uid()) and shared.is_conversation_participant(conversation_id));
drop policy if exists chat_polls_close_own on shared.chat_polls;
create policy chat_polls_close_own on shared.chat_polls
  for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
grant select, insert on shared.chat_polls to authenticated;
grant update (closed_at) on shared.chat_polls to authenticated;
grant all on shared.chat_polls to service_role;

create table if not exists shared.chat_poll_votes (
  poll_id uuid not null references shared.chat_polls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_idx smallint not null check (option_idx between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id, option_idx)
);
alter table shared.chat_poll_votes enable row level security;
drop policy if exists chat_poll_votes_read on shared.chat_poll_votes;
create policy chat_poll_votes_read on shared.chat_poll_votes
  for select to authenticated
  using (exists (select 1 from shared.chat_polls p where p.id = poll_id and shared.is_conversation_participant(p.conversation_id)));
drop policy if exists chat_poll_votes_insert_own on shared.chat_poll_votes;
create policy chat_poll_votes_insert_own on shared.chat_poll_votes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from shared.chat_polls p
      where p.id = poll_id and p.closed_at is null
        and option_idx < array_length(p.options, 1)
        and shared.is_conversation_participant(p.conversation_id)
    )
  );
drop policy if exists chat_poll_votes_delete_own on shared.chat_poll_votes;
create policy chat_poll_votes_delete_own on shared.chat_poll_votes
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on shared.chat_poll_votes to authenticated;
grant all on shared.chat_poll_votes to service_role;

-- 2) Invite links for plain groups ----------------------------------------------------------------
create table if not exists shared.group_invites (
  code text primary key default replace(gen_random_uuid()::text, '-', ''),
  conversation_id uuid not null references shared.conversations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz
);
create index if not exists group_invites_conv_idx on shared.group_invites (conversation_id);
alter table shared.group_invites enable row level security;
drop policy if exists group_invites_read on shared.group_invites;
create policy group_invites_read on shared.group_invites
  for select to authenticated using (shared.is_conversation_participant(conversation_id));
drop policy if exists group_invites_insert on shared.group_invites;
create policy group_invites_insert on shared.group_invites
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and shared.is_conversation_participant(conversation_id)
    and exists (select 1 from shared.conversations c where c.id = conversation_id and c.conversation_type = 'group' and c.group_tag is null)
  );
drop policy if exists group_invites_revoke on shared.group_invites;
create policy group_invites_revoke on shared.group_invites
  for update to authenticated
  using (shared.is_conversation_participant(conversation_id))
  with check (shared.is_conversation_participant(conversation_id));
grant select, insert on shared.group_invites to authenticated;
grant update (revoked_at) on shared.group_invites to authenticated;
grant all on shared.group_invites to service_role;

-- Preview before joining (name + member count), for someone who is not a member yet.
create or replace function public.group_invite_preview(p_code text)
returns table (conversation_id uuid, title text, members integer, valid boolean)
language sql stable security definer set search_path to ''
as $$
  select c.id, c.title,
    (select count(*)::int from shared.conversation_members m where m.conversation_id = c.id),
    (i.revoked_at is null and i.expires_at > now())
  from shared.group_invites i
  join shared.conversations c on c.id = i.conversation_id
  where i.code = p_code and auth.uid() is not null;
$$;
revoke all on function public.group_invite_preview(text) from public, anon;
grant execute on function public.group_invite_preview(text) to authenticated;

create or replace function public.join_group_by_invite(p_code text)
returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  uid uuid := auth.uid();
  conv uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select i.conversation_id into conv
  from shared.group_invites i
  join shared.conversations c on c.id = i.conversation_id
  where i.code = p_code and i.revoked_at is null and i.expires_at > now()
    and c.conversation_type = 'group' and c.group_tag is null;
  if conv is null then raise exception 'INVITE_INVALID'; end if;
  if exists (select 1 from shared.conversation_members where conversation_id = conv and user_id = uid) then
    return conv;
  end if;
  if (select count(*) from shared.conversation_members where conversation_id = conv) >= 50 then
    raise exception 'GROUP_FULL';
  end if;
  insert into shared.conversation_members (conversation_id, user_id, role) values (conv, uid, 'member');
  delete from shared.conversation_hides where conversation_id = conv and user_id = uid;
  return conv;
end;
$$;
revoke all on function public.join_group_by_invite(text) from public, anon;
grant execute on function public.join_group_by_invite(text) to authenticated;

-- 3) Several pinned messages (the old single pin on conversations stays as the first one) -----------
create table if not exists shared.chat_pins (
  conversation_id uuid not null references shared.conversations(id) on delete cascade,
  message_id uuid not null references shared.messages(id) on delete cascade,
  text text not null check (char_length(text) <= 280),
  pinned_by uuid not null references auth.users(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (conversation_id, message_id)
);
alter table shared.chat_pins enable row level security;
drop policy if exists chat_pins_read on shared.chat_pins;
create policy chat_pins_read on shared.chat_pins
  for select to authenticated using (shared.is_conversation_participant(conversation_id));
drop policy if exists chat_pins_insert on shared.chat_pins;
create policy chat_pins_insert on shared.chat_pins
  for insert to authenticated
  with check (
    pinned_by = (select auth.uid())
    and shared.is_conversation_participant(conversation_id)
    and (select count(*) from shared.chat_pins x where x.conversation_id = chat_pins.conversation_id) < 5
  );
drop policy if exists chat_pins_delete on shared.chat_pins;
create policy chat_pins_delete on shared.chat_pins
  for delete to authenticated using (shared.is_conversation_participant(conversation_id));
grant select, insert, delete on shared.chat_pins to authenticated;
grant all on shared.chat_pins to service_role;

-- 4) "Only when mentioned" --------------------------------------------------------------------------
alter table shared.conversation_prefs
  add column if not exists notify text not null default 'all';
do $$ begin
  alter table shared.conversation_prefs
    add constraint conversation_prefs_notify_check check (notify in ('all', 'mentions'));
exception when duplicate_object then null; end $$;

create or replace function shared.skip_muted_chat_notification()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_conv text := new.metadata ->> 'conversation_id';
  v_msg text := new.metadata ->> 'message_id';
  v_pref record;
  v_name text;
  v_body text;
begin
  if v_conv is null
     or v_conv !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return new;
  end if;
  select p.muted, p.notify into v_pref
  from shared.conversation_prefs p
  where p.conversation_id = v_conv::uuid and p.user_id = new.user_id;
  if not found then return new; end if;
  if v_pref.muted then return null; end if;
  if v_pref.notify = 'mentions' then
    if v_msg is null or v_msg !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return null;
    end if;
    select coalesce(nullif(pr.username, ''), nullif(trim(pr.display_name), '')) into v_name
    from public.profiles pr where pr.user_id = new.user_id;
    select m.content into v_body from shared.messages m where m.id = v_msg::uuid;
    if v_name is null or v_body is null or position(lower('@' || v_name) in lower(v_body)) = 0 then
      return null;
    end if;
  end if;
  return new;
end;
$function$;

notify pgrst, 'reload schema';

-- down -----------------------------------------------------------------------------------------
-- see Solo-Code/supabase/manual/rollback-20261206120000_redesign_group_chat_extras.sql
