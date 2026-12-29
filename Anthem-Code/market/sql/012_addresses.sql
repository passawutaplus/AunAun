-- Address book: up to 3 saved delivery addresses for a buyer, and 3 sender addresses for a shop. After 011.
-- An order keeps its own copy, so changing or deleting a saved address never moves a parcel.
set search_path = mkt_preview;

create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references people,
  side text not null check (side in ('buyer', 'shop')),
  name text not null check (length(name) between 2 and 80),
  phone text not null,
  address text not null check (length(address) between 14 and 400),
  main boolean not null default false,
  at timestamptz not null
);
create unique index addresses_main on addresses (user_id, side) where main;
create index addresses_mine on addresses (user_id, side, at);

/* The shop's main sender address is also where returns go. */
create function address_sync(p_user uuid) returns void language sql security definer set search_path = mkt_preview, pg_temp as $$
  update shop_private set return_address = coalesce((select a.name || E'\n' || a.phone || E'\n' || a.address from addresses a where a.user_id = p_user and a.side = 'shop' and a.main), '') where shop_id = p_user
$$;

/* p_id null = a new one. Saving what is already there gives back that one, so nothing is kept twice. */
create function address_save(p_id uuid, p_side text, p_name text, p_phone text, p_address text, p_main boolean default false) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'); n text := trim(coalesce(p_name, '')); a text := trim(coalesce(p_address, '')); r uuid; old addresses; k int;
begin
  if p_side = 'shop' then perform need_shop(); elsif p_side is distinct from 'buyer' then raise exception 'not_allowed'; end if;
  if length(n) not between 2 and 80 or length(a) not between 14 and 400 then raise exception 'address_needed'; end if;
  perform thai_address(v_phone, a);
  -- One at a time per person, so two tabs can't make a fourth.
  perform 1 from people where id = u for update;
  if p_id is not null then
    select * into old from addresses where id = p_id and user_id = u and side = p_side;
    if not found then raise exception 'not_found'; end if;
  end if;
  select id into r from addresses x where x.user_id = u and x.side = p_side and x.id is distinct from p_id and lower(x.name) = lower(n) and x.phone = v_phone and x.address = a;
  if r is not null then
    if p_id is not null then raise exception 'address_twice'; end if;
  elsif p_id is not null then
    update addresses set name = n, phone = v_phone, address = a where id = p_id;
    r := p_id;
  else
    select count(*) into k from addresses x where x.user_id = u and x.side = p_side;
    if k >= 3 then raise exception 'address_full'; end if;
    insert into addresses (user_id, side, name, phone, address, main, at) values (u, p_side, n, v_phone, a, k = 0, clock()) returning id into r;
  end if;
  if p_main then
    update addresses set main = false where user_id = u and side = p_side and main and id <> r;
    update addresses set main = true where id = r;
  end if;
  if p_side = 'shop' then perform address_sync(u); end if;
  return r;
end $$;

create function address_remove(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); x addresses;
begin
  perform 1 from people where id = u for update;
  delete from addresses where id = p_id and user_id = u returning * into x;
  if not found then raise exception 'not_found'; end if;
  if x.main then update addresses set main = true where id = (select id from addresses where user_id = u and side = x.side order by at desc, id limit 1); end if;
  if x.side = 'shop' then perform address_sync(u); end if;
end $$;

/* Name and words only: the return address now comes from the address book. */
drop function shop_edit(text, text, text);
create function shop_edit(p_name text, p_bio text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'missing_fields'; end if;
  if lower(p_name) like '%samecor%' then raise exception 'shop_name_taken'; end if;
  update shops set name = trim(p_name), bio = left(trim(coalesce(p_bio, '')), 600) where id = u;
exception when unique_violation then raise exception 'shop_name_taken';
end $$;

/* What a label needs, for the shop only, while the parcel can still leave. */
create function labels(p_orders uuid[]) returns table (id uuid, no text, status text, shop text, buyer_id uuid, name text, phone text, address text, items json, weight_g int, fragile boolean)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select o.id, o.no, o.status, s.name, o.buyer_id, t.name, t.phone, t.address,
    (select json_agg(json_build_object('title', i.title, 'qty', i.qty, 'kind', i.kind, 'parcel', i.parcel) order by i.title) from order_items i where i.order_id = o.id),
    (select case when bool_and(i.weight_g is not null) then sum(i.weight_g * i.qty)::int end from order_items i where i.order_id = o.id),
    (select bool_or(l.category in ('ceramic', 'sculpture') or l.specs->>'frame' = 'Framed') from order_items i join listings l on l.id = i.listing_id where i.order_id = o.id)
  from orders o join shops s on s.id = o.shop_id cross join lateral ship_to(o.id) t
  where o.id = any(p_orders) and o.shop_id = uid() and not o.digital and o.status in ('paid', 'preparing', 'shipped') order by o.ship_by, o.no
$$;

do $$ declare n int; begin
  update notice_kinds set body = '{no} ใช้ที่อยู่ใหม่ในออเดอร์ พิมพ์ใบปะหน้าใหม่ด้วย', body_en = '{no}. Use the new address in the order and print the label again' where kind = 'order.address';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'order.address notice not found'; end if;
end $$;

do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', stock_moves restart' in d) = 0 then raise exception 'reset_all is not the one from 010'; end if;
  execute replace(d, ', stock_moves restart', ', stock_moves, addresses restart');
end $$;
alter table addresses enable row level security;
revoke all on addresses from public, mkt_anon, mkt_user;
grant select, insert, update, delete on addresses to mkt_service;
grant select on addresses to mkt_user;
create policy s on addresses to mkt_service using (true) with check (true);
-- Nobody but the owner, not even our own team.
create policy r on addresses for select to mkt_user using (user_id = uid());
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('address_sync', 'address_save', 'address_remove', 'shop_edit', 'labels') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function address_save(uuid, text, text, text, text, boolean), address_remove(uuid), shop_edit(text, text), labels(uuid[]) to mkt_user;
reset search_path;
