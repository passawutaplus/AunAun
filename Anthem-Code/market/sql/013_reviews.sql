-- Reviews: three questions, the reviewer's picture, photos and a clip. And the order's timeline. After 012.
set search_path = mkt_preview;

-- On samecor.com this is the picture of the profile; the made-up people keep theirs here.
alter table people add column avatar text not null default '' check (avatar = '' or avatar ~ '^(/images/market/[a-z0-9-]+\.webp|https://[^ "''<>]+)$');
alter table reviews add column buyer_id uuid references people;
update reviews r set buyer_id = o.buyer_id from order_items i join orders o on o.id = i.order_id where i.id = r.order_item_id;
alter table reviews alter column buyer_id set not null;

-- Lists read only `thumb`; the whole picture or clip is read when somebody opens it.
create table review_media (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references reviews on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  thumb text not null check (thumb <> '' and length(thumb) < 60000 and photo_ok(thumb)),
  data text not null,
  at timestamptz not null,
  check (case kind when 'photo' then data <> '' and photo_ok(data) else length(data) < 4200000 and data ~ '^data:video/(mp4|webm);base64,[A-Za-z0-9+/=]+$' end)
);
create unique index review_one_clip on review_media (order_item_id) where kind = 'video';
create index review_media_of on review_media (order_item_id, at);

-- Three questions: the work, the packing and delivery, buying from this artist. `stars` is their average.
alter table reviews alter column stars type double precision, add column stars_work int check (stars_work between 1 and 5), add column stars_ship int check (stars_ship between 1 and 5), add column stars_shop int check (stars_shop between 1 and 5);
update reviews set stars_work = stars, stars_ship = stars, stars_shop = stars;
alter table reviews alter column stars_work set not null, alter column stars_ship set not null, alter column stars_shop set not null;
drop function review_save(uuid, int, text);
/* From the moment the buyer has it. */
create function review_save(p_item uuid, p_work int, p_ship int, p_shop int, p_body text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); i order_items; avg double precision := round((p_work + p_ship + p_shop) / 3.0, 1);
begin
  select oi.* into i from order_items oi join orders o on o.id = oi.order_id where oi.id = p_item and o.buyer_id = u and o.status in ('received', 'completed');
  if i.id is null then raise exception 'wrong_status'; end if;
  if avg is null or least(p_work, p_ship, p_shop) < 1 or greatest(p_work, p_ship, p_shop) > 5 then raise exception 'missing_fields'; end if;
  insert into reviews (order_item_id, listing_id, buyer_id, buyer_name, stars, stars_work, stars_ship, stars_shop, body, created_at)
    values (p_item, i.listing_id, u, (select name from people where id = u), avg, p_work, p_ship, p_shop, trim(coalesce(p_body, '')), clock())
    on conflict (order_item_id) do update set stars = excluded.stars, stars_work = excluded.stars_work, stars_ship = excluded.stars_ship, stars_shop = excluded.stars_shop, body = excluded.body;
end $$;
do $$ declare d text := pg_get_functiondef('mkt_preview.review_told()'::regprocedure);
begin
  if position('repeat(''★'', new.stars)' in d) = 0 then raise exception 'review_told is not the one from 005'; end if;
  execute replace(d, 'repeat(''★'', new.stars)', '''★ '' || to_char(new.stars, ''FM9.0'')');
end $$;

-- The order's timeline: when the artist said yes, and when the box was closed.
alter table orders add column accepted_at timestamptz, add column packed_at timestamptz;
update orders set accepted_at = coalesce(shipped_at, paid_at), packed_at = shipped_at where not digital and status not in ('unpaid', 'paid', 'cancelled');
create function order_steps() returns trigger language plpgsql set search_path = mkt_preview, pg_temp as $$
begin
  if new.status in ('preparing', 'shipped') then new.accepted_at := coalesce(new.accepted_at, clock()); end if;
  if new.status = 'shipped' then new.packed_at := coalesce(new.packed_at, clock()); end if;
  return new;
end $$;
create trigger steps before update of status on orders for each row when (new.status <> old.status) execute function order_steps();
/* Not needed to ship: shipping counts as packed. */
create function order_packed(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_id);
begin
  if o.status <> 'preparing' or o.packed_at is not null then raise exception 'wrong_status'; end if;
  update orders set packed_at = clock() where id = p_id;
end $$;

/* Up to 5 photos and one clip, on your own review. */
create function review_media_add(p_item uuid, p_kind text, p_thumb text, p_data text) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); r uuid;
begin
  perform 1 from reviews where order_item_id = p_item and buyer_id = u for update;
  if not found then raise exception 'not_found'; end if;
  if (select count(*) from review_media where order_item_id = p_item and kind = p_kind) >= (case p_kind when 'photo' then 5 else 1 end) then raise exception 'media_full'; end if;
  insert into review_media (order_item_id, kind, thumb, data, at) values (p_item, p_kind, p_thumb, p_data, clock_timestamp()) returning id into r;
  return r;
exception when check_violation or not_null_violation then raise exception '%', case p_kind when 'video' then 'video_wrong' else 'photo_wrong' end;
end $$;
/* The reviewer, or our team when it should not be seen. */
create function review_media_remove(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); x record;
begin
  select m.id, r.buyer_id, m.order_item_id into x from review_media m join reviews r on r.order_item_id = m.order_item_id where m.id = p_id;
  if not found or not (x.buyer_id = u or is_admin()) then raise exception 'not_found'; end if;
  delete from review_media where id = p_id;
  if x.buyer_id <> u then perform note('review_media_remove', x.order_item_id::text); end if;
end $$;

do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', addresses restart' in d) = 0 then raise exception 'reset_all is not the one from 012'; end if;
  execute replace(d, ', addresses restart', ', addresses, review_media restart');
end $$;
alter table review_media enable row level security;
revoke all on review_media from public, mkt_anon, mkt_user;
grant select, insert, update, delete on review_media to mkt_service;
grant select on review_media to mkt_anon, mkt_user;
create policy s on review_media to mkt_service using (true) with check (true);
create policy r on review_media for select using (true);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('review_save', 'order_packed', 'review_media_add', 'review_media_remove') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service, mkt_user', f);
  end loop;
end $$;
reset search_path;
