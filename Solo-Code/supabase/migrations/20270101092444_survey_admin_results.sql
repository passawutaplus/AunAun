-- /survey/results (owner 2027-01-01): the owner's own results page. Admins only: answers per day and per
-- source, and the words people typed (the "other" boxes, future_how, more). No email, device or IP.
-- Read-only. Safe to run again.
-- Named after the version that recorded it in production (20270101092444).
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
      select r.answers, r.source, r.created_at
      from anthem.survey_responses r
      where r.survey = 'community-2027' and r.test = coalesce(_test, false)
    ),
    texts as (
      select e.key, e.value #>> '{}' as text, rows.created_at as at
      from rows, jsonb_each(rows.answers) e
      where jsonb_typeof(e.value) = 'string'
        and (e.key like '%\_other' or e.key in ('future_how', 'more'))
        and length(btrim(e.value #>> '{}')) > 0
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
        select jsonb_agg(jsonb_build_object('k', key, 't', left(text, 2000), 'at', at) order by at desc)
        from (select * from texts order by at desc limit 500) x
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function public.survey_admin_results(boolean) from public, anon;
grant execute on function public.survey_admin_results(boolean) to authenticated, service_role;
