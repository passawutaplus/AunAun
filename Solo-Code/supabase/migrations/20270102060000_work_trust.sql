-- Close what 20 test bots could do to artists' works (owner approved 2027-01-02).
-- 1. Strangers can no longer list the files of the picture store (public links keep working: the bucket is public).
-- 2. Posting date, counters and team names cannot be set by the owner through the API.
-- 3. A username can belong to one person only.
-- 4. Copied pictures: each published picture leaves a fingerprint; a near copy of someone else's earlier work opens a
--    report for the team (LINE card + /admin/reports). Nothing is hidden and nobody else is told.
begin;

-- 1. ------------------------------------------------------------------------------------------------------------
drop policy if exists "anthem media public read" on storage.objects;
drop policy if exists "anthem media admin read" on storage.objects;
create policy "anthem media admin read" on storage.objects for select to authenticated
  using (
    bucket_id = 'project-media'
    and (storage.foldername(name))[1] = 'anthem'
    and (storage.foldername(name))[2] not in ('kyc', 'chat')
    and (storage.foldername(name))[3] is distinct from 'cv'
    and public.has_role((select auth.uid()), 'admin'::public.app_role)
  );

-- 2. ------------------------------------------------------------------------------------------------------------
alter table anthem.projects add column if not exists published_at timestamptz;
comment on column anthem.projects.published_at is 'First time the work went public; used to tell which of two alike works came first. Set by guard_project_counters only.';

create or replace function anthem.guard_project_counters()
returns trigger
language plpgsql
set search_path = public, anthem
as $$
begin
  -- Only what the person sends from the app is guarded; definer functions, the service role and admins pass.
  if current_user in ('authenticated', 'anon')
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.has_role(auth.uid(), 'admin'::public.app_role) then
    if tg_op = 'INSERT' then
      new.views := 0;
      new.likes := 0;
      new.created_at := now();
      new.published_at := null;
      new.collab_user_ids := '{}';
      new.credited_user_ids := null;
    else
      new.views := old.views;
      new.likes := old.likes;
      new.created_at := old.created_at;
      new.published_at := old.published_at;
      -- A name gets on through the invitation (respond_project_collab_invite); the owner may only take names off.
      if new.collab_user_ids is distinct from old.collab_user_ids then
        new.collab_user_ids := array(
          select x from unnest(coalesce(new.collab_user_ids, '{}')) x where x = any (coalesce(old.collab_user_ids, '{}')));
      end if;
      if new.credited_user_ids is distinct from old.credited_user_ids then
        new.credited_user_ids := array(
          select x from unnest(coalesce(new.credited_user_ids, '{}')) x where x = any (coalesce(old.credited_user_ids, '{}')));
      end if;
    end if;
  end if;
  if new.status = 'Published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

-- Works already out: the later of "row made" and "rights confirmed in the Publish dialog", never later than the first
-- like or comment someone left on it (a later edit confirms the rights again).
update anthem.projects p
   set published_at = greatest(p.created_at, least(
         coalesce(p.rights_attested_at, p.created_at),
         (select min(l.created_at) from anthem.project_likes l where l.project_id = p.id and l.user_id <> p.owner_id),
         (select min(c.created_at) from anthem.project_comments c where c.project_id = p.id)))
 where p.status = 'Published' and p.published_at is null;

drop trigger if exists trg_guard_project_counters on anthem.projects;
create trigger trg_guard_project_counters
  before insert or update on anthem.projects
  for each row execute function anthem.guard_project_counters();

-- 3. ------------------------------------------------------------------------------------------------------------
create unique index if not exists profiles_username_one_owner
  on public.profiles (lower(username)) where username is not null and username <> '';

-- Sign-up: a name that is taken falls back to an automatic one (the insert would otherwise be skipped).
create or replace function anthem.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = anthem, shared, public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  email_name text := nullif(split_part(coalesce(new.email, ''), '@', 1), '');
  wanted text := nullif(btrim(meta->>'username'), '');
begin
  if wanted is not null and exists (select 1 from public.profiles p where lower(p.username) = lower(wanted)) then
    wanted := null;
  end if;
  insert into public.profiles (id, user_id, display_name, email, username, avatar_url, created_at, updated_at)
  values (
    new.id, new.id,
    left(coalesce(nullif(btrim(meta->>'display_name'), ''), nullif(btrim(meta->>'full_name'), ''),
                  nullif(btrim(meta->>'name'), ''), email_name, 'SAMECOR creator'), 80),
    new.email,
    coalesce(wanted, anthem.new_auto_handle()),
    coalesce(nullif(meta->>'avatar_url', ''), nullif(meta->>'picture', '')),
    now(), now()
  )
  on conflict do nothing;
  return new;
end;
$$;

-- 4. ------------------------------------------------------------------------------------------------------------
-- kind 0 = the picture as it is; 1..n = the same picture mirrored / cropped (src/lib/picturePrint.ts).
create table if not exists anthem.work_prints (
  project_id uuid not null references anthem.projects (id) on delete cascade,
  picture text not null,
  kind smallint not null,
  print bit(64) not null,
  primary key (project_id, picture, kind)
);
alter table anthem.work_prints enable row level security;
revoke all on anthem.work_prints from public, anon, authenticated;
grant all on anthem.work_prints to service_role;

-- _prints: [{"u": picture url, "h": [16 hex digits, …]}], kind = place in h.
create or replace function public.check_copied_pictures(_project_id uuid, _prints jsonb)
returns void
language plpgsql
security definer
set search_path = anthem, public
as $$
declare
  w record;
  hit record;
  robot constant uuid := '00000000-0000-0000-0000-000000000000';
begin
  select id, owner_id, title, status, published_at, collab_user_ids into w from anthem.projects where id = _project_id;
  if not found or w.status is distinct from 'Published' or auth.uid() is null
     or not (w.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'::public.app_role)) then
    return;
  end if;
  if jsonb_typeof(_prints) is distinct from 'array' or jsonb_array_length(_prints) > 80 or pg_column_size(_prints) > 200000 then
    return;
  end if;

  delete from anthem.work_prints where project_id = w.id;
  insert into anthem.work_prints (project_id, picture, kind, print)
  select w.id, left(p->>'u', 600), (h.n - 1)::smallint, ('x' || h.v)::bit(64)
    from jsonb_array_elements(_prints) p
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(p->'h') = 'array' then p->'h' else '[]'::jsonb end) with ordinality h(v, n)
   where p->>'u' is not null and h.n <= 16 and h.v ~ '^[0-9a-f]{16}$'
  on conflict do nothing;

  for hit in
    select o.id, o.title, pr.username, min(bit_count(mine.print # theirs.print)) as far
      from anthem.work_prints mine
      join anthem.work_prints theirs on theirs.project_id <> mine.project_id
      join anthem.projects o on o.id = theirs.project_id
      left join public.profiles pr on pr.user_id = o.owner_id
     where mine.project_id = w.id and mine.kind = 0
       and bit_count(mine.print # theirs.print) <= 9
       and o.status = 'Published' and o.owner_id <> w.owner_id
       and o.published_at < w.published_at
       and not (o.owner_id = any (coalesce(w.collab_user_ids, '{}')))
     group by 1, 2, 3
     order by far
     limit 3
  loop
    -- Once per pair of works, also after the team closed it.
    continue when exists (
      select 1 from anthem.user_reports r
       where r.reporter_id = robot and r.target_id = w.id and position(hit.id::text in r.details) > 0);
    insert into anthem.user_reports (reporter_id, target_type, target_id, target_owner_id, reason, details, status)
    values (robot, 'project', w.id, w.owner_id, 'copyright',
      format('ระบบจับภาพซ้ำ: งาน "%s" มีภาพเหมือนงานที่ลงก่อนของ @%s https://samecor.com/showcase/%s',
             left(coalesce(w.title, ''), 30), coalesce(hit.username, '-'), hit.id),
      'open');
  end loop;
exception when others then
  raise warning 'check_copied_pictures: %', sqlerrm; -- never in the way of publishing
end;
$$;
revoke all on function public.check_copied_pictures(uuid, jsonb) from public, anon;
grant execute on function public.check_copied_pictures(uuid, jsonb) to authenticated, service_role;

commit;
