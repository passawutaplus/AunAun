-- Stock, for an artist who sells in other places too, and how copies are numbered. Runs after 009_pay.sql.
-- Every page and every sum already asks one thing: edition_total - sold - reserved. That stays true, so nothing can be sold twice:
--   edition_total = how many copies can be sold in all, counting the ones that are gone. Null = no limit.
--   sold          = copies that are gone, here or anywhere else. `away` is the part of it that did not go through us.
--   edition_size  = how many copies will ever exist, the promise on the certificate. Null = open edition.
set search_path = mkt_preview;

alter table listings add column edition_size int check (edition_size between 1 and 10000), add column away int not null default 0,
  add column sku text not null default '' check (length(sku) <= 30),
  add column number_order text not null default 'next' check (number_order in ('next', 'random')),    -- which number the next buyer gets
  add column number_from int not null default 1 check (number_from between 1 and 10000),
  add column number_look text not null default 'no' check (number_look in ('no', 'slash', 'zero', 'none')); -- No. 4 of 50, 4/50, 004/050, nothing
update listings set edition_size = edition_total where offer_of is null and for_buyer is null;
-- What a certificate says about itself. Both stay the same once a copy is sold.
alter table certificates add column was int[] not null default '{}', add column edition_size int, add column number_look text not null default 'no';
update certificates c set edition_size = l.edition_size from listings l where l.id = c.listing_id;
alter table listings add constraint listings_away check (away between 0 and sold), add constraint listings_size check (edition_total <= edition_size);

/* Everything that changed the stock without an order. Orders are read from the orders themselves. */
create table stock_moves (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings,
  kind text not null check (kind in ('elsewhere', 'kept', 'broken', 'count')),
  qty int not null check (qty between 1 and 10000 or kind = 'count'), -- for a count: how much it went up or down
  free_after int,                   -- left to sell afterwards, null = no limit
  numbers int[] not null default '{}',
  place text not null default '',
  at timestamptz not null,
  undone_at timestamptz
);
create index on stock_moves (listing_id);

/* A number nobody has: not on a certificate, not on a copy that is lost, not sold elsewhere. */
create function number_free(p_listing uuid, p_no int) returns boolean language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select not exists (select 1 from certificates where listing_id = p_listing and edition_no = p_no and (status <> 'void' or gone))
    and not exists (select 1 from stock_moves where listing_id = p_listing and undone_at is null and p_no = any(numbers))
$$;
/* The next numbers, in the artist's order. When everything from `number_from` up is gone, the lower ones follow. */
create function numbers_next(p_listing uuid, p_n int) returns int[] language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce(array_agg(x order by i), '{}') from (
    select x, row_number() over () i from (
      select x from listings l, generate_series(1, coalesce(l.edition_size, l.number_from + l.sold + p_n
          + (select count(*)::int from certificates where listing_id = l.id) + coalesce((select max(n) from stock_moves s, unnest(s.numbers) n where s.listing_id = l.id), 0))) x
       where l.id = p_listing and number_free(p_listing, x)
       order by x < l.number_from, case when l.number_order = 'random' and l.edition_size is not null then random() end, x limit p_n) y) z
$$;
create or replace function certificate_skip() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings;
begin
  select * into l from listings where id = new.listing_id;
  if l.for_buyer is not null then
    if l.offer_of is null then return null; end if;
    new.listing_id := l.offer_of;
  end if;
  new.edition_no := (numbers_next(new.listing_id, 1))[1];
  select edition_size, number_look into new.edition_size, new.number_look from listings where id = new.listing_id;
  return new;
end $$;
/* The copy in the box carries another number: until it is shipped, the artist writes down the one on the paper. */
create function certificate_number(p_code text, p_no int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare c certificates; l listings;
begin
  select k.* into c from certificates k join order_items i on i.id = k.order_item_id join orders o on o.id = i.order_id
    where k.code = p_code and o.shop_id = need_shop() and o.status in ('paid', 'preparing') and k.status = 'reserved';
  if c.id is null then raise exception 'number_shipped'; end if;
  select * into l from listings where id = c.listing_id for update;
  if p_no = c.edition_no then return; end if;
  if p_no is null or p_no not between 1 and coalesce(l.edition_size, 10000) then raise exception 'number_range'; end if;
  if not number_free(l.id, p_no) then raise exception 'number_taken'; end if;
  update certificates set edition_no = p_no, was = was || c.edition_no where id = c.id;
  perform tell(o.buyer_id, 'number.changed', '', l.title || ' ' || c.edition_no || ' → ' || p_no, o.id) from orders o join order_items i on i.order_id = o.id where i.id = c.order_item_id;
end $$;

create function my_work(p_listing uuid) returns listings language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings;
begin
  select * into l from listings where id = p_listing and shop_id = need_shop() and status <> 'removed' and for_buyer is null for update;
  if l.id is null then raise exception 'not_found'; end if;
  if l.kind = 'digital' then raise exception 'stock_digital'; end if;
  return l;
end $$;
/* Copies that left without us: sold at a fair or in another shop, kept or given away, damaged. */
create function stock_out(p_listing uuid, p_kind text, p_qty int, p_numbers int[] default '{}', p_place text default '') returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings := my_work(p_listing); ns int[] := coalesce(p_numbers, '{}'); n int;
begin
  if p_kind not in ('elsewhere', 'kept', 'broken') or p_qty is null or p_qty not between 1 and 10000 then raise exception 'missing_fields'; end if;
  if l.edition_total - l.sold < p_qty then raise exception 'stock_short'; end if;
  if l.edition_total - l.sold - l.reserved < p_qty then raise exception 'stock_paying'; end if;
  if cardinality(ns) = 0 then ns := numbers_next(l.id, p_qty); end if;
  if cardinality(ns) <> p_qty or (select count(distinct x) from unnest(ns) x) <> p_qty then raise exception 'number_count'; end if;
  foreach n in array ns loop
    if n is null or n not between 1 and coalesce(l.edition_size, 10000) then raise exception 'number_range'; end if;
    if not number_free(l.id, n) then raise exception 'number_taken'; end if;
  end loop;
  insert into stock_moves (listing_id, kind, qty, free_after, numbers, place, at)
    values (l.id, p_kind, p_qty, l.edition_total - l.sold - p_qty, ns, left(trim(coalesce(p_place, '')), 60), clock());
  update listings set sold = sold + p_qty, away = away + p_qty where id = l.id;
end $$;
/* A slip of the finger: the copies are back, and so are their numbers. */
create function stock_undo(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare v stock_moves; l listings;
begin
  select * into v from stock_moves where id = p_id;
  if v.id is null or v.kind = 'count' then raise exception 'not_found'; end if;
  l := my_work(v.listing_id);
  update stock_moves set undone_at = clock() where id = p_id and undone_at is null;
  if not found then raise exception 'not_found'; end if;
  update listings set sold = sold - v.qty, away = away - v.qty where id = l.id;
end $$;
/* How many can be sold from now on. Null = no limit, for an open edition only. */
create function stock_set(p_listing uuid, p_free int) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings := my_work(p_listing); was int := l.edition_total - l.sold - l.reserved; total int := l.sold + l.reserved + p_free;
begin
  if p_free < 0 or p_free > 10000 then raise exception 'missing_fields'; end if;
  if l.edition_size is not null and (p_free is null or total > l.edition_size) then raise exception 'stock_over'; end if;
  if total is not distinct from l.edition_total then return; end if;
  if total > 10000 then raise exception 'stock_over'; end if;
  if total = 0 then raise exception 'stock_hide'; end if;
  update listings set edition_total = total where id = l.id;
  insert into stock_moves (listing_id, kind, qty, free_after, at) values (l.id, 'count', coalesce(p_free, 0) - coalesce(was, 0), p_free, clock());
end $$;
/* The artist's own code, and how copies are numbered. The look of a number stays once somebody owns one. */
create function stock_rules(p_listing uuid, p_sku text, p_order text, p_from int, p_look text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare l listings; k text := upper(trim(coalesce(p_sku, '')));
begin
  select * into l from listings where id = p_listing and shop_id = need_shop() and status <> 'removed' and for_buyer is null for update;
  if l.id is null then raise exception 'not_found'; end if;
  if k <> '' and exists (select 1 from listings where shop_id = l.shop_id and id <> l.id and sku = k and status <> 'removed') then raise exception 'sku_taken'; end if;
  if p_order not in ('next', 'random') or p_look not in ('no', 'slash', 'zero', 'none') then raise exception 'missing_fields'; end if;
  if p_from is null or p_from not between 1 and coalesce(l.edition_size, 10000) then raise exception 'number_range'; end if;
  if p_look <> l.number_look and l.sold + l.reserved > 0 then raise exception 'number_locked'; end if;
  if p_look = 'none' and l.edition_size is not null then raise exception 'number_needed'; end if;
  update listings set sku = k, number_order = p_order, number_from = p_from, number_look = p_look where id = l.id;
end $$;

/* The edition is the promise; the stock may go up and down inside it. */
create or replace function edition_lock() returns trigger language plpgsql set search_path = mkt_preview, pg_temp as $$
begin
  if old.sold + old.reserved > 0 and new.edition_size is distinct from old.edition_size then raise exception 'edition_locked'; end if;
  return new;
end $$;
drop trigger edition_lock on listings;
create trigger edition_lock before update of edition_size on listings for each row execute function edition_lock();
/* Out of stock is not sold out: only a whole edition that is gone keeps its price. */
drop trigger price_lock on listings;
create trigger price_lock before update of price_satang on listings for each row when (old.sold >= old.edition_size and new.price_satang <> old.price_satang) execute function identity_lock();
/* Every work gets a code of its own, 001 up; the artist may write another. */
create function sku_next() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if new.for_buyer is null and new.sku = '' then
    new.sku := (select lpad(x::text, 3, '0') from generate_series(1, 1 + (select count(*)::int from listings where shop_id = new.shop_id)) x
      where not exists (select 1 from listings where shop_id = new.shop_id and sku = lpad(x::text, 3, '0')) order by x limit 1);
  end if;
  return new;
end $$;
create trigger sku before insert on listings for each row execute function sku_next();
do $$ declare r record; begin
  for r in select id, shop_id from listings where sku = '' and for_buyer is null order by created_at, id loop
    update listings set sku = (select lpad((count(*) + 1)::text, 3, '0') from listings where shop_id = r.shop_id and sku <> '') where id = r.id;
  end loop;
end $$;
/* `edition_total` in the form is the edition, `stock` how many of it are ready now (empty = all, or no limit). */
do $$ declare d text := pg_get_functiondef('mkt_preview.listing_save(uuid, jsonb)'::regprocedure); r text[]; begin
  foreach r slice 1 in array array[
    ['total int; ship int;', 'total int; size_ int; ship int;'],
    ['  ship := case when k = ''digital''', '  size_ := total;
  if p_id is not null and l.sold + l.reserved > 0 then total := l.edition_total;
  elsif k = ''print'' then
    if p ? ''stock'' then total := coalesce(nullif(p->>''stock'', '''')::int, size_);
    elsif p_id is not null and l.edition_total is distinct from l.edition_size then total := least(l.edition_total, size_); end if;
    if total < 1 then raise exception ''stock_hide''; end if;
    if total > size_ or total > 10000 then raise exception ''stock_over''; end if;
  end if;
  ship := case when k = ''digital'''],
    ['parcel, edition_total, created_at)', 'parcel, edition_total, edition_size, created_at)'],
    [' end, total, clock())', ' end, total, size_, clock())'],
    ['edition_total = total', 'edition_total = total, edition_size = size_']] loop
    if position(r[1] in d) = 0 then raise exception 'listing_save has no "%"', r[1]; end if;
    d := replace(d, r[1], r[2]);
  end loop;
  execute d;
end $$;

/* The shop hears when few are left, and when none are. */
insert into notice_kinds (kind, topic, push, mail, path, title, body, title_en, body_en) values
  ('number.changed', 'orders', true, false, '', 'เลขบนงานของคุณเปลี่ยน', '{no} {text} ใบรับรองตรงกับใบที่ศิลปินแพ็กแล้ว', 'Your copy has another number', '{no}. {text}. The certificate now matches the copy the artist packed'),
  ('work.low', 'tips', true, false, '/market/my-store/works?view=stock', 'เหลือไม่กี่ชิ้น', '{text} มีเพิ่มแล้วกดเติมสต๊อก', 'Almost gone', '{text} left. Have more? Add them to your stock');
create or replace function sold_out() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare free int := new.edition_total - new.sold; was int := old.edition_total - old.sold;
begin
  if free <= 0 then perform tell(new.shop_id, 'work.sold_out', '', new.title || ' · ' || new.sold || '/' || coalesce(new.edition_size, new.edition_total));
  elsif free <= 2 and was > 2 then perform tell(new.shop_id, 'work.low', '', new.title || ' · ' || free); end if;
  return null;
end $$;
drop trigger sold_out on listings;
create trigger sold_out after update of sold on listings for each row when (new.kind = 'print' and new.for_buyer is null and new.sold > old.sold and old.sold < old.edition_total) execute function sold_out();

-- A count can also take the last one out of somebody's cart.
drop trigger cart_sold on listings;
create trigger cart_sold after update of sold, edition_total on listings for each row when (new.sold >= new.edition_total and old.sold < coalesce(old.edition_total, 2147483647)) execute function cart_sold();

drop function certificate_find(text);
create function certificate_find(p_code text) returns table (code text, title text, image text, artist text, edition_no int, edition_size int, number_look text, status text, issued_at timestamptz, medium text, size text)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.code, l.title, l.image, s.name, c.edition_no, l.edition_size, l.number_look, c.status, c.issued_at, l.medium, l.size
    from certificates c join listings l on l.id = c.listing_id join shops s on s.id = l.shop_id where c.code = upper(trim(p_code))
$$;
/* What moved, newest first: our orders and refunds beside what the artist wrote down. */
create function stock_log(p_listing uuid) returns table (id uuid, kind text, qty int, numbers int[], place text, free_after int, at timestamptz, undone_at timestamptz, order_id uuid)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  with mine as (select l.id from listings l where l.id = p_listing and l.shop_id = uid()), fam as (select l.id from listings l, mine where l.id = mine.id or l.offer_of = mine.id)
  select s.id, s.kind, s.qty, s.numbers, s.place, s.free_after, s.at, s.undone_at, null::uuid from stock_moves s join mine on mine.id = s.listing_id
  union all select i.id, 'here', i.qty, array(select c.edition_no from certificates c where c.order_item_id = i.id order by 1), o.no, null, o.paid_at, null, o.id
    from order_items i join fam on fam.id = i.listing_id join orders o on o.id = i.order_id where o.paid_at is not null and o.closed_reason <> 'sold_out_after_late_payment'
  union all select i.id, 'returned', i.qty, '{}', o.no, null, f.created_at, null, o.id
    from order_items i join fam on fam.id = i.listing_id join orders o on o.id = i.order_id join refunds f on f.order_id = o.id
   where o.money = 'refunded' and o.closed_reason <> 'sold_out_after_late_payment' and not exists (select 1 from certificates c where c.order_item_id = i.id and c.gone)
  -- Missing from a parcel: refunded, and nobody has it until the artist says they do.
  union all select i.id, case when g.gone then 'missing' else 'returned' end, g.n, g.nos, o.no, null, d.resolved_at, null, o.id
    from order_items i join fam on fam.id = i.listing_id join orders o on o.id = i.order_id join disputes d on d.order_id = o.id and d.outcome = 'part' and d.reason = 'missing'
      join lateral (select bool_or(c.gone) gone, count(*)::int n, array_agg(c.edition_no order by c.edition_no) nos from certificates c where c.order_item_id = i.id and c.status = 'void') g on g.n > 0
   order by at desc
$$;
/* For the artist: which numbers are taken, and which come next. */
create function stock_numbers(p_listing uuid) returns table (taken int[], next int[]) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select array(select distinct n from (select edition_no n from certificates where listing_id = l.id and (status <> 'void' or gone) union all select unnest(numbers) from stock_moves where listing_id = l.id and undone_at is null) x where n is not null order by n),
      case when l.number_order = 'random' and l.edition_size is not null then '{}' else (select array_agg(x order by i) from (select x, row_number() over (order by x < l.number_from, x) i from generate_series(1, coalesce(l.edition_size, 10000)) x
        where number_free(l.id, x) order by x < l.number_from, x limit 20) y) end
    from listings l where l.id = p_listing and l.shop_id = uid()
$$;
/* It never went into the parcel: the missing copies are still with the artist and can be sold. */
create function stock_found(p_item uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare i order_items; n int;
begin
  select x.* into i from order_items x join orders o on o.id = x.order_id join disputes d on d.order_id = o.id
    where x.id = p_item and o.shop_id = need_shop() and d.outcome = 'part' and d.reason = 'missing';
  if i.id is null then raise exception 'not_found'; end if;
  perform 1 from listings where id = i.listing_id for update;
  with back as (update certificates set gone = false where order_item_id = i.id and status = 'void' and gone returning 1) select count(*) into n from back;
  if n = 0 then raise exception 'not_found'; end if;
  update listings set sold = sold - n where id = i.listing_id;
end $$;

do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', codes restart' in d) = 0 then raise exception 'reset_all is not the one from 009'; end if;
  execute replace(d, ', codes restart', ', codes, stock_moves restart');
end $$;
alter table stock_moves enable row level security;
revoke all on stock_moves from public, mkt_anon, mkt_user;
grant select, insert, update, delete on stock_moves to mkt_service;
create policy s on stock_moves to mkt_service using (true) with check (true);
grant select (edition_size, number_look) on listings to mkt_anon;
grant select (edition_size, number_look, away, sku, number_order, number_from) on listings to mkt_user;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace
      and p.proname in ('number_free', 'numbers_next', 'certificate_number', 'my_work', 'stock_out', 'stock_undo', 'stock_set', 'stock_rules', 'stock_found', 'stock_numbers', 'sku_next', 'stock_log', 'certificate_find') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function certificate_find(text) to mkt_anon, mkt_user;
grant execute on function certificate_number(text, int), stock_out(uuid, text, int, int[], text), stock_undo(uuid), stock_found(uuid), stock_numbers(uuid), stock_set(uuid, int), stock_rules(uuid, text, text, int, text), stock_log(uuid) to mkt_user;
reset search_path;
