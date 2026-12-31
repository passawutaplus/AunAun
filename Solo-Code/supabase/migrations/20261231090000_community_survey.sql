-- Community survey at samecor.com/survey (owner 2026-12-31): anyone can answer without an account, once per
-- device (and once per account when signed in). Answers are kept for statistics; the page shows only counts
-- of a few questions, through survey_stats. Optional pictures go to the private bucket survey-uploads, under
-- the answer's id, up to 3, and only in the first 30 minutes after answering. Rows sent from a test site are
-- marked test = true so they can be left out of the real numbers. New table, functions and bucket only;
-- nothing existing changes. Safe to run twice.
begin;

create table if not exists anthem.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey text not null default 'community-2027',
  device_hash text not null,
  user_id uuid references auth.users(id) on delete set null,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  email text check (email is null or length(email) <= 254),
  source text check (source is null or length(source) <= 40),
  ip_hash text,
  test boolean not null default false,
  created_at timestamptz not null default now(),
  unique (survey, device_hash)
);

create unique index if not exists survey_responses_one_per_user
  on anthem.survey_responses (survey, user_id) where user_id is not null;
create index if not exists survey_responses_ip_recent
  on anthem.survey_responses (ip_hash, created_at);

alter table anthem.survey_responses enable row level security;
revoke all on anthem.survey_responses from anon, authenticated;
grant all on anthem.survey_responses to service_role;

-- One answer per device: _device is a random id the page keeps in localStorage (only its hash is stored).
create or replace function public.survey_submit(_device text, _answers jsonb, _source text default null, _test boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _hash text;
  _ip text;
  _ip_hash text;
  _uid uuid := auth.uid();
  _email text;
  _clean jsonb;
  _id uuid;
begin
  if _device is null or _device !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'INVALID: ข้อมูลไม่ครบ ลองโหลดหน้าใหม่อีกครั้ง';
  end if;
  if _answers is null or jsonb_typeof(_answers) <> 'object' or octet_length(_answers::text) > 20000 then
    raise exception 'INVALID: คำตอบยาวเกินไป';
  end if;

  _hash := encode(sha256(convert_to('samecor-survey:' || _device, 'UTF8')), 'hex');
  if exists (select 1 from anthem.survey_responses r where r.survey = 'community-2027' and r.device_hash = _hash)
     or (_uid is not null and exists (select 1 from anthem.survey_responses r where r.survey = 'community-2027' and r.user_id = _uid)) then
    raise exception 'DONE: คุณตอบแบบสอบถามนี้แล้ว ขอบคุณมากครับ';
  end if;

  -- Many people may share one network (a university, a café), so the limit per network is loose.
  _ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1);
  if _ip <> '' then
    _ip_hash := encode(sha256(convert_to('samecor-survey-ip:' || trim(_ip), 'UTF8')), 'hex');
    if (select count(*) from anthem.survey_responses r where r.ip_hash = _ip_hash and r.created_at > now() - interval '1 hour') >= 30 then
      raise exception 'RATE_LIMIT: มีคนตอบจากเครือข่ายนี้เยอะมาก ลองใหม่อีกครั้งในภายหลัง';
    end if;
  end if;

  -- The email is kept apart from the answers, so it can be removed on its own.
  _email := nullif(trim(coalesce(_answers ->> 'mail', '')), '');
  if _email is not null and (length(_email) > 254 or _email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    _email := null;
  end if;
  _clean := _answers - 'mail';

  insert into anthem.survey_responses (device_hash, user_id, answers, email, source, ip_hash, test)
  values (_hash, _uid, _clean, _email, left(nullif(trim(coalesce(_source, '')), ''), 40), _ip_hash, coalesce(_test, false))
  returning id into _id;
  return _id;
end;
$$;

-- Counts for the results on the thank-you page: how many answered, and for each asked question how many
-- picked each choice. A choice picked by fewer than 3 people is left out, so typed "other" text never shows.
create or replace function public.survey_stats(_keys text[], _test boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with rows as (
    select r.answers from anthem.survey_responses r
    where r.survey = 'community-2027' and (r.test = false or coalesce(_test, false))
  ),
  picks as (
    select k.key, v.value as choice
    from rows, unnest(coalesce(_keys, '{}')::text[]) as k(key)
    cross join lateral (
      select x as value from jsonb_array_elements_text(case when jsonb_typeof(rows.answers -> k.key) = 'array' then rows.answers -> k.key else '[]'::jsonb end) as x
      union all
      select rows.answers ->> k.key where jsonb_typeof(rows.answers -> k.key) = 'string'
    ) v
    where cardinality(_keys) <= 10 and length(v.value) <= 60
  ),
  answered as (
    select k.key, count(*) filter (where rows.answers ? k.key and rows.answers -> k.key not in ('null'::jsonb, '[]'::jsonb, '""'::jsonb)) as n
    from rows, unnest(coalesce(_keys, '{}')::text[]) as k(key)
    where cardinality(_keys) <= 10
    group by k.key
  ),
  counts as (
    select key, jsonb_object_agg(choice, c) as choices
    from (select key, choice, count(*) as c from picks group by key, choice having count(*) >= 3) t
    group by key
  )
  select jsonb_build_object(
    'total', (select count(*) from rows),
    'questions', coalesce((select jsonb_object_agg(a.key, jsonb_build_object('n', a.n, 'choices', coalesce(c.choices, '{}'::jsonb)))
                           from answered a left join counts c on c.key = a.key), '{}'::jsonb)
  );
$$;

revoke all on function public.survey_submit(text, jsonb, text, boolean) from public;
revoke all on function public.survey_stats(text[], boolean) from public;
grant execute on function public.survey_submit(text, jsonb, text, boolean) to anon, authenticated, service_role;
grant execute on function public.survey_stats(text[], boolean) to anon, authenticated, service_role;

-- Pictures: private bucket, pictures only, 3 MB each (the page shrinks them first).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('survey-uploads', 'survey-uploads', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- An upload is allowed only as <answer id>/<1-3>.<ext>, within 30 minutes of that answer, 3 files at most.
create or replace function public.survey_can_upload(_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  _folder text := split_part(_name, '/', 1);
begin
  if _name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-3]\.(jpg|jpeg|png|webp)$' then
    return false;
  end if;
  if not exists (select 1 from anthem.survey_responses r where r.id = _folder::uuid and r.created_at > now() - interval '30 minutes') then
    return false;
  end if;
  return (select count(*) from storage.objects o where o.bucket_id = 'survey-uploads' and o.name like _folder || '/%') < 3;
end;
$$;

revoke all on function public.survey_can_upload(text) from public;
grant execute on function public.survey_can_upload(text) to anon, authenticated, service_role;

drop policy if exists "survey-uploads insert" on storage.objects;
create policy "survey-uploads insert" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'survey-uploads' and public.survey_can_upload(name));

commit;
