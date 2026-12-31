-- survey_stats: optional _min (smallest count shown per choice). Default 3 keeps the old behaviour.
-- Named after the version that recorded it in production (20261231153012), and safe to run again.
drop function if exists public.survey_stats(text[], boolean);
create or replace function public.survey_stats(_keys text[], _test boolean default false, _min integer default 3)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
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
    from (select key, choice, count(*) as c from picks group by key, choice having count(*) >= greatest(1, coalesce(_min, 3))) t
    group by key
  )
  select jsonb_build_object(
    'total', (select count(*) from rows),
    'questions', coalesce((select jsonb_object_agg(a.key, jsonb_build_object('n', a.n, 'choices', coalesce(c.choices, '{}'::jsonb)))
                           from answered a left join counts c on c.key = a.key), '{}'::jsonb)
  );
$function$;
revoke all on function public.survey_stats(text[], boolean, integer) from public;
grant execute on function public.survey_stats(text[], boolean, integer) to anon, authenticated, service_role;
