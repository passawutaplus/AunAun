-- Options, the way big shops do them: up to two headings (Size, Paper), a price and a stock for every combination. After 014.
-- Each combination is a listing of its own that points at the work (`variant_of`), so the cart, the parcel, the stock, the refund and
-- the certificate go on counting what they always counted. The work itself is what the shop window shows, and can't be bought directly.
set search_path = mkt_preview;

alter table listings add column options jsonb not null default '[]' check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 2),
  add column variant_of uuid references listings, add column pick text[] not null default '{}',
  add constraint listings_variant check (variant_of is null or (options = '[]' and for_buyer is null and cardinality(pick) between 1 and 2));
create index on listings (variant_of) where variant_of is not null;
create unique index listings_pick on listings (variant_of, pick) where variant_of is not null;
grant select (options, variant_of, pick) on listings to mkt_anon, mkt_user;

/* A combination is saved by the same function as a work. While it is, `mkt.variant` says which work it belongs to. */
create function variant_new() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare w listings;
begin
  if new.for_buyer is not null or coalesce(current_setting('mkt.variant', true), '') = '' then return new; end if;
  select * into w from listings where id = current_setting('mkt.variant')::uuid;
  new.variant_of := w.id;
  new.pick := array(select jsonb_array_elements_text(current_setting('mkt.pick')::jsonb));
  new.sku := left(w.sku, 26) || '-' || (select count(*) + 1 from listings where variant_of = w.id);
  new.status := w.status; new.number_look := w.number_look; new.number_order := w.number_order;
  return new;
end $$;
create trigger a_variant before insert on listings for each row execute function variant_new();

-- One new work is one piece of news, however many options it has.
drop trigger work_new on listings;
create trigger work_new after insert on listings for each row when (new.status = 'active' and new.for_buyer is null and new.variant_of is null) execute function work_new();
drop trigger price_less on listings;
create trigger price_less after update of price_satang on listings for each row when (new.price_satang < old.price_satang and new.status = 'active' and new.for_buyer is null and new.variant_of is null) execute function price_less();

create function picks_ok(p_options jsonb, p_pick text[]) returns boolean language sql immutable set search_path = mkt_preview, pg_temp as $$
  select jsonb_array_length(p_options) = cardinality(p_pick) and not exists (select 1 from unnest(p_pick) with ordinality x(v, i) where not (p_options->(i::int - 1)->'values') ? x.v)
$$;

/* Shown, hidden or taken down together. An option the artist dropped (its pick is no longer in the work's options) stays away. */
create function variant_status() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update listings v set status = new.status where v.variant_of = new.id and v.status is distinct from new.status and picks_ok(new.options, v.pick);
  return null;
end $$;
create trigger variant_status after update of status on listings for each row when (new.variant_of is null and new.options <> '[]' and new.status <> old.status) execute function variant_status();

/* The work itself is not a thing in a box: the buyer picks an option first. */
create or replace function cart_private() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if exists (select 1 from listings where id = new.listing_id and for_buyer <> new.buyer_id) then raise exception 'not_for_sale'; end if;
  if exists (select 1 from listings where id = new.listing_id and options <> '[]') then raise exception 'choose_option'; end if;
  return new;
end $$;
do $$ declare d text := pg_get_functiondef('mkt_preview.offer_send(uuid, text, integer, integer, uuid)'::regprocedure); was text := 'raise exception ''not_found''; end if;'; begin
  if position(was in d) = 0 then raise exception 'offer_send is not the one from 005'; end if;
  execute replace(d, was, was || ' if p_about is not null and w.options <> ''[]'' then raise exception ''choose_option''; end if;');
end $$;

/* The form sends the work, its `options` [{name, values}] and one `variants` line for each combination:
   {pick, price_satang, edition_total, stock, and, only when it differs from the work: shipping_satang, shipping_extra_satang, weight_g, image, size, specs}.
   `options: []` = a work without any. A work that has options can't be saved by a call that doesn't know about them. */
alter function listing_save(uuid, jsonb) rename to listing_save_facts;
create function listing_save(p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); w listings; o jsonb := p->'options'; vs jsonb := coalesce(p->'variants', '[]'); r jsonb; one jsonb; base jsonb := p - 'options' - 'variants'; c listings; v uuid; id_ uuid; want int; said text;
begin
  if p_id is not null then
    -- The options themselves can't be opened as works.
    select * into w from listings where id = p_id and shop_id = u and variant_of is null and status <> 'removed' for update;
    if not found then raise exception 'not_found'; end if;
  end if;
  o := coalesce(o, w.options, '[]');
  if o = '[]' or not p ? 'options' then
    if o = '[]' and exists (select 1 from listings where variant_of = p_id and sold + reserved > 0) then raise exception 'options_sold'; end if;
    if o <> '[]' then raise exception 'choose_option'; end if;
    v := listing_save_facts(p_id, base);
    if w.options <> '[]' then
      update listings set options = '[]' where id = v;
      update listings set status = 'removed' where variant_of = v and status <> 'removed';
    end if;
    return v;
  end if;

  if p->>'kind' is distinct from 'print' then raise exception 'options_print'; end if;
  if w.sold + w.reserved > 0 then raise exception 'options_late'; end if;
  if jsonb_typeof(o) <> 'array' or jsonb_array_length(o) not between 1 and 2 or jsonb_typeof(vs) <> 'array' then raise exception 'options_wrong'; end if;
  for r in select * from jsonb_array_elements(o) loop
    if length(trim(coalesce(r->>'name', ''))) not between 1 and 30 or jsonb_typeof(r->'values') is distinct from 'array' or jsonb_array_length(r->'values') not between 1 and 20
      or exists (select 1 from jsonb_array_elements(r->'values') x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') not between 1 and 30 or trim(x #>> '{}') <> x #>> '{}')
      or (select count(distinct lower(x)) from jsonb_array_elements_text(r->'values') x) <> jsonb_array_length(r->'values') then raise exception 'options_wrong'; end if;
  end loop;
  if jsonb_array_length(o) = 2 and lower(trim(o->0->>'name')) = lower(trim(o->1->>'name')) then raise exception 'options_wrong'; end if;
  o := (select jsonb_agg(jsonb_build_object('name', trim(x->>'name'), 'values', x->'values') order by i) from jsonb_array_elements(o) with ordinality y(x, i));
  want := jsonb_array_length(o->0->'values') * coalesce(jsonb_array_length(o->1->'values'), 1);
  if want > 50 then raise exception 'options_many'; end if;
  -- Every combination once, none twice, none that isn't there.
  if jsonb_array_length(vs) <> want or (select count(distinct x->'pick') from jsonb_array_elements(vs) x) <> want
    or exists (select 1 from jsonb_array_elements(vs) x where jsonb_typeof(x->'pick') is distinct from 'array' or not picks_ok(o, array(select jsonb_array_elements_text(x->'pick')))) then raise exception 'options_wrong'; end if;

  v := listing_save_facts(p_id, base || jsonb_build_object('edition_total', null, 'stock', null, 'price_satang', (select min((x->>'price_satang')::int) from jsonb_array_elements(vs) x)));
  update listings set options = o where id = v returning * into w;
  delete from cart_items where listing_id = v;
  -- An option that is gone leaves the shop, unless somebody is paying for it. What was sold of it stays on record.
  if exists (select 1 from listings where variant_of = v and reserved > 0 and not picks_ok(o, pick)) then raise exception 'options_paying'; end if;
  update listings set status = 'removed' where variant_of = v and status <> 'removed' and not picks_ok(o, pick);

  for r in select * from jsonb_array_elements(vs) loop
    select * into c from listings where variant_of = v and pick = array(select jsonb_array_elements_text(r->'pick')) for update;
    id_ := c.id;
    said := (select string_agg(x, ', ' order by i) from jsonb_array_elements_text(r->'pick') with ordinality y(x, i));
    if c.status = 'removed' then update listings set status = w.status where id = id_; end if;
    one := base - 'photos' || jsonb_strip_nulls(r - 'pick' - 'specs' - 'edition_total' - 'stock' - 'shipping_extra_satang') || jsonb_build_object('edition_total', r->'edition_total', 'stock', r->'stock',
      'title', left(w.title, 117 - length(said)) || ' · ' || said, 'specs', w.specs || coalesce(r->'specs', '{}'), 'category', w.category, 'image', coalesce(nullif(r->>'image', ''), w.image));
    if r ? 'shipping_satang' then one := one || jsonb_build_object('shipping_extra_satang', r->'shipping_extra_satang'); end if;
    perform set_config('mkt.variant', v::text, true), set_config('mkt.pick', (r->'pick')::text, true);
    perform listing_save_facts(id_, one);
    perform set_config('mkt.variant', '', true);
  end loop;
  return v;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('variant_new', 'variant_status', 'picks_ok', 'listing_save', 'listing_save_facts') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function listing_save(uuid, jsonb) to mkt_user;
reset search_path;
