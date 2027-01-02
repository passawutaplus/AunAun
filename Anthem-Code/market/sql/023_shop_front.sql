-- The shop's own page and the shop's chat: a cover, categories the artist makes, deals with an end, and one button that sends works, posts and coupons into a conversation.
-- After 022_pay_popup.sql. Everything here is the preview (schema mkt_preview); nothing of samecor.com is touched.
set search_path = mkt_preview;
create function patch(f regprocedure, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f);
begin
  if position(was in d) = 0 then raise exception 'not the version this file expects: %', f; end if;
  execute replace(d, was, now_);
end $$;

-- ---------------------------------------------------------------- how the shop looks
-- hide: the rows that fill themselves (deals, new works, best sellers) this artist doesn't want.
create table shop_look (shop_id uuid primary key references shops, cover text not null default '', cover_y int not null default 50 check (cover_y between 0 and 100), hide text[] not null default '{}', replies text[], hello text not null default '');
/* One line of words: no doubled spaces, nothing that can't be seen, nothing that turns the text around. */
create function plain(t text) returns text language sql immutable as $$ select trim(regexp_replace(regexp_replace(coalesce(t, ''), '[\u00ad\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufffc\ufffd]', '', 'g'), '[\s\u00a0\u3000]+', ' ', 'g')) $$;
create function shop_cover(p_cover text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if not photo_ok(coalesce(p_cover, '')) then raise exception 'photo_wrong'; end if;
  insert into shop_look (shop_id, cover) values (u, coalesce(p_cover, '')) on conflict (shop_id) do update set cover = excluded.cover, cover_y = 50;
end $$;
/* Which part of the cover shows: 0 = its top, 100 = its bottom. */
create function shop_cover_at(p_y int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if p_y is null or p_y not between 0 and 100 then raise exception 'missing_fields'; end if;
  update shop_look set cover_y = p_y where shop_id = need_shop();
end $$;
/* The first answer, sent by itself when a buyer writes and the shop has not written for a day. Empty = none. */
create function hello_save(p_text text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); t text := plain(p_text);
begin
  if length(t) > 300 then raise exception 'reply_length'; end if;
  insert into shop_look (shop_id, hello) values (u, t) on conflict (shop_id) do update set hello = excluded.hello;
end $$;
create function shop_row(p_row text, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if p_on is null or p_row is null or p_row not in ('deals', 'new', 'best') then raise exception 'missing_fields'; end if;
  insert into shop_look (shop_id) values (u) on conflict do nothing;
  update shop_look set hide = array_remove(hide, p_row) || case when p_on then '{}'::text[] else array[p_row] end where shop_id = u;
end $$;
/* Answers the shop gives often, one tap in the chat. */
create function replies_save(p_replies text[]) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if p_replies is null or cardinality(p_replies) > 12 then raise exception 'replies_full'; end if;
  if exists (select 1 from unnest(p_replies) x where length(plain(x)) not between 1 and 300) then raise exception 'reply_length'; end if;
  insert into shop_look (shop_id, replies) values (u, array(select plain(x) from unnest(p_replies) with ordinality y(x, i) order by i)) on conflict (shop_id) do update set replies = excluded.replies;
end $$;

/* Only the shop itself reads what it has ready to say. */
create function my_replies() returns table (replies text[], hello text) language sql stable security definer set search_path = mkt_preview, pg_temp as $$ select l.replies, l.hello from shop_look l where l.shop_id = uid() $$;

-- ---------------------------------------------------------------- categories the artist makes
create table shop_cats (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops,
  title text not null check (length(trim(title)) between 1 and 40),
  works uuid[] not null default '{}',
  place int not null,
  created_at timestamptz not null
);
create unique index on shop_cats (shop_id, lower(trim(title)));
create function shop_cat_save(p_id uuid, p_title text, p_works uuid[], p_was uuid[] default null) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); t text := plain(p_title); w uuid[]; v uuid;
begin
  -- One change at a time for each shop, so two taps can't make a thirteenth or the same name twice.
  perform 1 from shops where id = u for update;
  if length(t) not between 1 and 40 then raise exception 'cat_name'; end if;
  if lower(t) in ('shop', 'all works', 'hot deals', 'new', 'best sellers', 'picks', 'reviews') or exists (select 1 from shop_cats where shop_id = u and lower(trim(title)) = lower(t) and id is distinct from p_id) then raise exception 'cat_twice'; end if;
  if cardinality(p_works) > 500 then raise exception 'missing_fields'; end if;
  -- p_was = what the form opened with. Works put in from another window since then stay.
  if p_id is not null and p_was is not null then p_works := coalesce(p_works, '{}') || array(select x from shop_cats c, unnest(c.works) x where c.id = p_id and c.shop_id = u and not x = any(p_was) and not x = any(coalesce(p_works, '{}'))); end if;
  -- Kept in the order they were picked; what isn't this shop's is left out.
  select coalesce(array_agg(x.id order by x.i), '{}') into w from (select y.id, min(y.i) i from unnest(coalesce(p_works, '{}')) with ordinality y(id, i)
    join listings l on l.id = y.id and l.shop_id = u and l.variant_of is null and l.for_buyer is null and l.status <> 'removed' group by y.id) x;
  if p_id is null then
    if (select count(*) from shop_cats where shop_id = u) >= 12 then raise exception 'cats_full'; end if;
    insert into shop_cats (shop_id, title, works, place, created_at) values (u, t, w, (select coalesce(max(place), 0) + 1 from shop_cats where shop_id = u), clock()) returning id into v;
  else
    update shop_cats set title = t, works = w where id = p_id and shop_id = u returning id into v;
    if v is null then raise exception 'not_found'; end if;
  end if;
  return v;
end $$;
create function shop_cat_remove(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin delete from shop_cats where id = p_id and shop_id = need_shop(); if not found then raise exception 'not_found'; end if; end $$;
create function shop_cats_order(p_ids uuid[]) returns void language sql security definer set search_path = mkt_preview, pg_temp as $$
  update shop_cats c set place = x.i from unnest(p_ids) with ordinality x(id, i) where c.id = x.id and c.shop_id = need_shop() $$;
/* From the work's side: the categories it is in. */
create function shop_cats_of(p_listing uuid, p_cats uuid[]) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if not exists (select 1 from listings where id = p_listing and shop_id = u and variant_of is null and for_buyer is null and status <> 'removed') then raise exception 'not_found'; end if;
  update shop_cats set works = array_remove(works, p_listing) where shop_id = u and p_listing = any(works) and not id = any(coalesce(p_cats, '{}'));
  update shop_cats set works = array_prepend(p_listing, works) where shop_id = u and id = any(p_cats) and not p_listing = any(works);
end $$;

-- ---------------------------------------------------------------- deals: a lower price until a date, then the old price by itself
-- was = the price of the work and of each option before. ended_at = over; the row stays, so the same work isn't "on sale" for ever.
create table deals (
  listing_id uuid primary key references listings,
  shop_id uuid not null references shops,
  pct int not null check (pct between 5 and 70),
  was jsonb not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  ended_at timestamptz
);
create index on deals (shop_id);
-- A price that just went up can't be "cut" back to where it was.
alter table listings add column price_up_at timestamptz;
create function deal_price() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if coalesce(current_setting('mkt.deal', true), '') = 'on' then return new; end if;
  if exists (select 1 from deals where listing_id = coalesce(new.variant_of, new.id) and ended_at is null) then raise exception 'deal_on'; end if;
  if new.price_satang > old.price_satang then new.price_up_at := clock(); end if;
  return new;
end $$;
create trigger deal_price before update of price_satang on listings for each row when (new.price_satang <> old.price_satang) execute function deal_price();

create function deal_over(p_listing uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare d deals;
begin
  select * into d from deals where listing_id = p_listing and ended_at is null for update;
  if not found then return; end if;
  perform set_config('mkt.deal', 'on', true);
  -- Sold out for good: its price is part of its history and stays.
  update listings l set price_satang = (d.was->>l.id::text)::int where l.id = any(array(select k::uuid from jsonb_object_keys(d.was) k)) and (l.edition_size is null or l.sold < l.edition_size) and l.price_satang <> (d.was->>l.id::text)::int;
  update listings l set price_satang = v.least_ from (select min(price_satang) least_ from listings where variant_of = p_listing and status <> 'removed') v where l.id = p_listing and l.options <> '[]' and v.least_ is not null and l.price_satang <> v.least_;
  perform set_config('mkt.deal', '', true);
  update deals set ended_at = least(ends_at, clock()) where listing_id = p_listing;
end $$;
create function deal_set(p_listing uuid, p_pct int, p_days int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); l listings; d deals; w jsonb; since timestamptz := clock(); till timestamptz;
begin
  select * into l from listings where id = p_listing and shop_id = u and variant_of is null and for_buyer is null and (status = 'active' or status = 'hidden' and exists (select 1 from deals where listing_id = p_listing and ended_at is null)) for update;
  if not found then raise exception 'not_found'; end if;
  if p_pct is null or p_pct not between 5 and 70 then raise exception 'code_pct'; end if;
  select * into d from deals where listing_id = l.id for update;
  -- 0 = keep the day it ends, for one that runs.
  if p_days is null or p_days not between 0 and 30 or p_days = 0 and (d.listing_id is null or d.ended_at is not null) then raise exception 'missing_fields'; end if;
  -- Until the end of that day in Bangkok, so "Until 9 Jan" means all of it.
  till := case when p_days = 0 then d.ends_at else ((date_trunc('day', clock() at time zone 'Asia/Bangkok') + make_interval(days => p_days + 1, secs => -1)) at time zone 'Asia/Bangkok') end;
  if d.ended_at is null and d.listing_id is not null then
    -- Changing one that runs: from the old price again, and never past 30 days from its first day.
    since := d.starts_at;
    perform deal_over(l.id);
  elsif d.listing_id is not null and d.ended_at > clock() - interval '7 days' and d.ended_at - d.starts_at > interval '1 hour' then raise exception 'deal_soon'; end if;
  perform 1 from listings where variant_of = l.id order by id for update;
  if exists (select 1 from listings where (id = l.id or variant_of = l.id) and status <> 'removed' and price_up_at > clock() - interval '7 days') then raise exception 'deal_raised'; end if;
  if not exists (select 1 from listings where case when l.options = '[]' then id = l.id else variant_of = l.id and status <> 'removed' end and (edition_total is null or sold < edition_total)) then raise exception 'sold_out'; end if;
  select jsonb_object_agg(id, price_satang) into w from listings where (id = l.id or variant_of = l.id) and status <> 'removed' and (edition_size is null or sold < edition_size);
  if exists (select 1 from listings where w ? id::text and round(price_satang::numeric * (100 - p_pct) / 10000)::int * 100 < 2000) then raise exception 'deal_small'; end if;
  perform set_config('mkt.deal', 'on', true);
  update listings set price_satang = round(price_satang::numeric * (100 - p_pct) / 10000)::int * 100 where w ? id::text;
  perform set_config('mkt.deal', '', true);
  insert into deals values (l.id, u, p_pct, w, since, least(till, since + interval '31 days'), null)
    on conflict (listing_id) do update set pct = excluded.pct, was = excluded.was, starts_at = excluded.starts_at, ends_at = excluded.ends_at, ended_at = null;
  -- Who liked it hears about the lower price by itself (price_less, 006).
end $$;
insert into notice_kinds (kind, topic, push, mail, path, title, body, title_en, body_en) values
  ('deal.ended', 'account', false, false, '/market/my-store/discounts', 'ดีลจบแล้ว ราคากลับเป็นปกติ', '{text}', 'A deal ended, the price is back', '{text}'),
  ('listing.back', 'account', true, false, '/market/my-store/works', 'ผลงานกลับมาแล้ว กด Show เพื่อขายต่อ', '{text}', 'Your work is back. Press Show to sell it', '{text}');
create function deal_end(p_listing uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform 1 from listings where id = p_listing and shop_id = need_shop() for update;
  if not found or not exists (select 1 from deals where listing_id = p_listing and ended_at is null) then raise exception 'not_found'; end if;
  perform deal_over(p_listing);
end $$;
create function deals_tick() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record;
begin
  perform 1 from listings l where coalesce(l.variant_of, l.id) in (select listing_id from deals where ended_at is null and ends_at <= clock()) order by l.id for update;
  for r in select d.listing_id, d.shop_id, l.title from deals d join listings l on l.id = d.listing_id where d.ended_at is null and d.ends_at <= clock() order by d.listing_id loop
    perform deal_over(r.listing_id);
    perform tell(r.shop_id, 'deal.ended', '', r.title);
  end loop;
end $$;
-- Two answers about one payment at the same moment wait for each other instead of locking each other out.
select patch('payment_succeeded(text, uuid, text, integer, text, integer, timestamptz)', 'insert into provider_events (event_id, checkout_id, provider_ref, at) values (p_event, p_checkout, p_ref, clock())',
  E'perform pg_advisory_xact_lock(hashtextextended(p_checkout::text, 7));\n  insert into provider_events (event_id, checkout_id, provider_ref, at) values (p_event, p_checkout, p_ref, clock())');
select patch('tick()', 'perform part_tick();', E'perform deals_tick();\n  perform part_tick();');

-- ---------------------------------------------------------------- sold most: counts only, nobody's orders
create function shop_best(p_shop uuid) returns table (id uuid, n int) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce(l.variant_of, l.id), sum(i.qty)::int from order_items i join orders o on o.id = i.order_id join listings l on l.id = i.listing_id
   where o.shop_id = p_shop and o.money in ('held', 'released') and l.for_buyer is null group by 1 order by 2 desc, 1 limit 8 $$;

-- ---------------------------------------------------------------- cards in a conversation
-- {"kind": "works", "works": [{"id", "title"}]} · {"kind": "code", "code"} · {"kind": "post", "id", "title", "image"}
alter table messages add column card jsonb;
/* The shop sends its works, coupons and posts; a buyer can point at works of the shop. A post is looked up by our server first, see api/market.js. */
create function card_send(p_buyer uuid, p_shop uuid, p_card jsonb) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); k text := p_card->>'kind'; c jsonb; said text; n int; x shop_codes;
begin
  if k = 'works' then
    if jsonb_typeof(p_card->'works') is distinct from 'array' or jsonb_array_length(p_card->'works') not between 1 and 6 then raise exception 'card_works'; end if;
    select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title) order by w.i), count(*) into c, n from jsonb_array_elements_text(p_card->'works') with ordinality w(id, i)
      join listings l on l.id = w.id::uuid and l.shop_id = p_shop and l.status = 'active' and l.for_buyer is null and l.variant_of is null;
    if n <> jsonb_array_length(p_card->'works') then raise exception 'not_found'; end if;
    said := left(c->0->>'title', 110) || case when n > 1 then ' +' || n - 1 else '' end;
    c := jsonb_build_object('kind', k, 'works', c);
  elsif u <> p_shop then raise exception 'not_allowed';
  elsif k = 'code' then
    select * into x from shop_codes where code = p_card->>'code' and shop_id = u and active and ends_at > clock() and not likers;
    if not found then raise exception 'code_unknown'; end if;
    said := 'Coupon ' || x.code;
    c := jsonb_build_object('kind', k, 'code', x.code);
  elsif k = 'post' then
    if coalesce(p_card->>'id', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or coalesce(p_card->>'image', '') !~ '^(https://[^\s"<>]+)?$' or length(p_card->>'image') > 600 then raise exception 'post_wrong'; end if;
    said := coalesce(nullif(left(trim(p_card->>'title'), 120), ''), 'SAMECOR');
    c := jsonb_build_object('kind', k, 'id', p_card->>'id', 'title', said, 'image', coalesce(p_card->>'image', ''));
  else raise exception 'missing_fields';
  end if;
  -- Who may write to whom, how often, and the notice: as for any message.
  perform message_send(p_buyer, p_shop, said);
  update messages set card = c where id = (select max(id) from messages where buyer_id = p_buyer and shop_id = p_shop and sender = u);
end $$;
/* The coupons sent in this conversation, as they are today. */
create function chat_codes(p_buyer uuid, p_shop uuid) returns table (code text, kind text, pct int, off_satang int, max_satang int, min_satang int, title text, ends_at timestamptz, open boolean, used boolean)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.code, c.kind, c.pct, c.off_satang, c.max_satang, c.min_satang, l.title, c.ends_at, shop_code_state(c.code, p_buyer) = '', exists (select 1 from kept_codes k where k.buyer_id = p_buyer and k.code = c.code)
    from shop_codes c left join listings l on l.id = c.listing_id
   where uid() in (p_buyer, p_shop) and c.shop_id = p_shop and c.code in (select m.card->>'code' from messages m where m.buyer_id = p_buyer and m.shop_id = p_shop and m.card->>'kind' = 'code') $$;
-- An offer that isn't about one of the works has no picture, instead of the picture of whatever came last.
select patch('offer_send(uuid, text, int, int, uuid)', 'shop_id = u and (id = p_about or p_about is null) order by created_at desc limit 1', 'shop_id = u and id = p_about');
-- A work our team puts back: its artist hears about it. One the artist deleted stays deleted.
select patch('listing_restore(uuid)', 'where id = p_id and status = ''removed'';', 'where id = p_id and status = ''removed'' and dropped_at is null;');
select patch('listing_restore(uuid)', 'perform note(''listing_restore''', E'perform tell(shop_id, ''listing.back'', '''', title) from listings where id = p_id;\n  perform note(''listing_restore''');
-- The shop's first answer. Not read as written by the shop's hand: it opens no conversation by itself.
select patch('message_send(uuid, uuid, text, uuid, text)', '-- One unread notice per conversation, not one per message.', E'if other = p_shop and not exists (select 1 from messages where buyer_id = p_buyer and shop_id = p_shop and sender = p_shop and at > clock() - interval ''1 day'') then
    insert into messages (buyer_id, shop_id, sender, body, photo, at) select p_buyer, p_shop, p_shop, hello, '''', clock() from shop_look where shop_id = p_shop and hello <> '''';
  end if;
  -- One unread notice per conversation, not one per message.');
select patch('offer_send(uuid, text, int, int, uuid)', 'coalesce(w.image, '''')', 'coalesce(w.image, ''/images/market/offer.webp'')');
drop function patch(regprocedure, text, text);

-- ---------------------------------------------------------------- an artist takes back a work nobody ever bought
alter table listings add column dropped_at timestamptz;
create function listing_drop(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); w uuid[];
begin
  perform 1 from listings where id = p_id and shop_id = u and variant_of is null and for_buyer is null and status <> 'removed' for update;
  if not found then raise exception 'not_found'; end if;
  w := array(select id from listings where id = p_id or variant_of = p_id);
  perform 1 from listings where id = any(w) order by id for update;
  if exists (select 1 from listings where id = any(w) and reserved > 0) then raise exception 'drop_paying'; end if;
  -- Bought once: its certificate, receipt and review lead here. It can only be hidden.
  if exists (select 1 from listings where id = any(w) and sold > 0) or exists (select 1 from order_items i join orders o on o.id = i.order_id where i.listing_id = any(w) and o.paid_at is not null) then raise exception 'drop_sold'; end if;
  perform deal_over(p_id);
  update listings set status = 'removed', dropped_at = clock(), pinned_at = null, post = '' where id = any(w);
  update shop_cats set works = array_remove(works, p_id) where shop_id = u and p_id = any(works);
  delete from cart_items where listing_id = any(w);
end $$;

-- ---------------------------------------------------------------- who may do what
do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', overpaid restart' in d) = 0 then raise exception 'reset_all is not the one from 022'; end if;
  execute replace(d, ', overpaid restart', ', overpaid, shop_look, shop_cats, deals restart');
end $$;
do $$ declare t text; f regprocedure; begin
  foreach t in array array['shop_look', 'shop_cats', 'deals'] loop
    execute format('alter table mkt_preview.%I enable row level security', t);
    execute format('revoke all on mkt_preview.%I from public, mkt_anon, mkt_user', t);
    execute format('grant select, insert, update, delete on mkt_preview.%I to mkt_service', t);
    execute format('create policy s on mkt_preview.%I to mkt_service using (true) with check (true)', t);
    execute format('create policy r on mkt_preview.%I for select to mkt_anon, mkt_user using (true)', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('plain', 'shop_cover', 'shop_cover_at', 'hello_save', 'my_replies', 'shop_row', 'replies_save', 'shop_cat_save', 'shop_cat_remove', 'shop_cats_order', 'shop_cats_of',
      'deal_price', 'deal_over', 'deal_set', 'deal_end', 'deals_tick', 'shop_best', 'card_send', 'chat_codes', 'listing_drop') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant select on shop_cats, deals to mkt_anon, mkt_user;
grant select (shop_id, cover, cover_y, hide) on shop_look to mkt_anon, mkt_user;
grant execute on function shop_best(uuid) to mkt_anon;
grant execute on function shop_best(uuid), shop_cover(text), shop_row(text, boolean), replies_save(text[]), shop_cat_save(uuid, text, uuid[], uuid[]), shop_cover_at(int), hello_save(text), my_replies(), shop_cat_remove(uuid), shop_cats_order(uuid[]), shop_cats_of(uuid, uuid[]),
  deal_set(uuid, int, int), deal_end(uuid), card_send(uuid, uuid, jsonb), chat_codes(uuid, uuid), listing_drop(uuid) to mkt_user;
grant select (dropped_at) on listings to mkt_user;
-- Gone for its artist, so gone from our team's list of works taken down too.
create policy dropped on listings as restrictive for select to mkt_user using (dropped_at is null);
reset search_path;
