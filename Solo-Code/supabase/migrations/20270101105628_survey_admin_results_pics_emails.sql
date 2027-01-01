-- /survey/results, round 2 (owner 2027-01-01): admins also see the pictures people attached to their
-- feedback and the emails they left for the Marketplace launch note. Still admins only; device and IP stay out.
-- Safe to run again.
-- Named after the version that recorded it in production (20270101105628).
create or replace function public.survey_admin_results(_test boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (
    with rows as (
      select r.id, r.answers, r.source, r.email, r.created_at
      from anthem.survey_responses r
      where r.survey = 'community-2027' and r.test = coalesce(_test, false)
    ),
    texts as (
      select rows.id, e.key, e.value #>> '{}' as text, rows.created_at as at
      from rows, jsonb_each(rows.answers) e
      where jsonb_typeof(e.value) = 'string'
        and (e.key like '%\_other' or e.key in ('future_how', 'more'))
        and length(btrim(e.value #>> '{}')) > 0
    ),
    pics as (
      select rows.id, rows.created_at as at, array_agg(o.name order by o.name) as files
      from rows
      join storage.objects o on o.bucket_id = 'survey-uploads' and split_part(o.name, '/', 1) = rows.id::text
      group by rows.id, rows.created_at
    )
    select jsonb_build_object(
      'total', (select count(*) from rows),
      'last_at', (select max(created_at) from rows),
      'by_day', coalesce((
        select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d)
        from (select (created_at at time zone 'Asia/Bangkok')::date as d, count(*) as n from rows group by 1) x
      ), '[]'::jsonb),
      'by_source', coalesce((
        select jsonb_agg(jsonb_build_object('s', s, 'n', n) order by n desc)
        from (select coalesce(source, '') as s, count(*) as n from rows group by 1) x
      ), '[]'::jsonb),
      'texts', coalesce((
        select jsonb_agg(jsonb_build_object('r', id, 'k', key, 't', left(text, 2000), 'at', at) order by at desc)
        from (select * from texts order by at desc limit 500) x
      ), '[]'::jsonb),
      'pics', coalesce((
        select jsonb_agg(jsonb_build_object('r', id, 'at', at, 'f', to_jsonb(files)) order by at desc)
        from (select * from pics order by at desc limit 200) x
      ), '[]'::jsonb),
      'emails', coalesce((
        select jsonb_agg(jsonb_build_object('e', email, 'at', created_at) order by created_at desc)
        from (select email, created_at from rows where email is not null and length(btrim(email)) > 0 order by created_at desc limit 1000) x
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function public.survey_admin_results(boolean) from public, anon;
grant execute on function public.survey_admin_results(boolean) to authenticated, service_role;

-- Admins may open the attached pictures (signed links from the admin page). Nobody else can read them.
drop policy if exists "survey-uploads admin read" on storage.objects;
create policy "survey-uploads admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'survey-uploads' and public.has_role(auth.uid(), 'admin'::public.app_role));
