-- What kind of thing a work is, and the facts a buyer asks for: a category, its details, more pictures. Runs after 010_stock.sql.
-- The categories and their questions live in src/market/specs.ts. Here: only the shape, and that facts stay true once somebody owns a copy.
set search_path = mkt_preview;

alter table listings add column category text not null default '' check (category ~ '^[a-z_]{0,30}$'),
  add column specs jsonb not null default '{}' check (jsonb_typeof(specs) = 'object' and length(specs::text) <= 8000),
  add column photos text[] not null default '{}' check (cardinality(photos) <= 8);
-- Prints that were already there are prints: the artist picks the exact category when editing.
create index on listings (category) where status = 'active';

create function specs_check() returns trigger language plpgsql set search_path = mkt_preview, pg_temp as $$
begin
  -- A price made in a chat is for a work that already has its facts.
  if tg_op = 'INSERT' and new.offer_of is not null then select category, specs, photos into new.category, new.specs, new.photos from listings where id = new.offer_of; end if;
  if exists (select 1 from jsonb_each(new.specs) e where e.key !~ '^[a-z_]{1,30}$' or jsonb_typeof(e.value) not in ('string', 'number', 'boolean') and not (
      jsonb_typeof(e.value) = 'array' and jsonb_array_length(e.value) <= 20 and not jsonb_path_exists(e.value, '$[*] ? (@.type() != "string")'))) then raise exception 'spec_wrong'; end if;
  if exists (select 1 from unnest(new.photos) x where length(x) > 700000 or x !~ '^(data:image/(jpeg|png|webp);base64,|/images/|https://)') then raise exception 'photo_wrong'; end if;
  -- Somebody owns one, or is paying: what was said stays, what was left empty may still be added.
  if tg_op = 'UPDATE' and old.kind <> 'digital' and old.sold + old.reserved > 0 then
    if (old.category <> '' and new.category <> old.category) or exists (select 1 from jsonb_each(old.specs) e where new.specs->e.key is distinct from e.value)
      then raise exception 'work_sold_locked'; end if;
  end if;
  return new;
end $$;
create trigger specs_check before insert or update of category, specs, photos on listings for each row execute function specs_check();

/* The form sends them with everything else. A call without them leaves them alone. */
alter function listing_save(uuid, jsonb) rename to listing_save_core;
create function listing_save(p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare v uuid := listing_save_core(p_id, p);
begin
  if p ?| array['category', 'specs', 'photos'] then
    update listings set category = coalesce(p->>'category', category), specs = coalesce(p->'specs', specs),
      photos = case when p ? 'photos' then array(select jsonb_array_elements_text(p->'photos')) else photos end where id = v;
  end if;
  return v;
end $$;

/* The artist picks what the Shop tab of their profile shows first. Everything else follows, newest first. */
alter table listings add column pinned_at timestamptz;
create function listing_pin(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update listings set pinned_at = case when p_on then coalesce(pinned_at, clock()) end where id = p_id and shop_id = need_shop() and for_buyer is null and status <> 'removed';
  if not found then raise exception 'not_found'; end if;
end $$;
revoke execute on function listing_pin(uuid, boolean) from public, mkt_anon, mkt_user;
grant execute on function listing_pin(uuid, boolean) to mkt_user, mkt_service;

grant select (category, specs, photos, pinned_at) on listings to mkt_anon, mkt_user;
revoke execute on function listing_save_core(uuid, jsonb), listing_save(uuid, jsonb), specs_check() from public, mkt_anon, mkt_user;
grant execute on function listing_save_core(uuid, jsonb), listing_save(uuid, jsonb), specs_check() to mkt_service;
grant execute on function listing_save(uuid, jsonb) to mkt_user;
reset search_path;
