-- "See it in place": up to three pictures the artist makes for it, with the background cut away, and a switch to leave it out.
-- After 019_decide_and_tools.sql (020 or not).
set search_path = mkt_preview;
alter table extras add column views text[] not null default '{}' check (photos_ok(views)), add column place_off boolean not null default false;
create or replace function listing_extra(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if not exists (select 1 from listings where id = p_id and shop_id = u and variant_of is null and for_buyer is null and status <> 'removed') then raise exception 'not_found'; end if;
  insert into extras (listing_id, colours, rooms, ask, ask_max, ask_must) values (p_id, array(select distinct jsonb_array_elements_text(coalesce(p->'colours', '[]'))), array(select distinct jsonb_array_elements_text(coalesce(p->'rooms', '[]'))),
    trim(coalesce(p->>'ask', '')), coalesce((p->>'ask_max')::int, 30), coalesce((p->>'ask_must')::boolean, false) and trim(coalesce(p->>'ask', '')) <> '')
    on conflict (listing_id) do update set colours = excluded.colours, rooms = excluded.rooms, ask = excluded.ask, ask_max = excluded.ask_max, ask_must = excluded.ask_must;
  -- Only what was sent: an older page knows nothing of these.
  update extras set views = case when p ? 'views' then array(select v from jsonb_array_elements_text(p->'views') with ordinality x(v, n) order by n) else views end,
    place_off = coalesce((p->>'place_off')::boolean, place_off) where listing_id = p_id;
exception when check_violation or invalid_text_representation then raise exception 'bad_value';
end $$;
reset search_path;
