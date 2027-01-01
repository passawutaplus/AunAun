-- Coupons like a shop's: a percentage (up to an amount), baht off from a total, free or cheaper shipping. One for the works and one for the shipping with each shop. Runs after 019_decide_and_tools.sql.
set search_path = mkt_preview;
create function patch(p_fn regprocedure, p_was text, p_now text) returns void language plpgsql set search_path = mkt_preview, pg_temp as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_was in d) = 0 then raise exception 'patch: % has no "%"', p_fn, p_was; end if;
  execute replace(d, p_was, p_now);
end $$;

-- kind: pct = pct % off the works, at most max_satang. amount = off_satang off the works. ship = off_satang off the shipping, null = free. The artist pays for all of them.
alter table shop_codes alter column pct drop not null, add column kind text not null default 'pct' check (kind in ('pct', 'amount', 'ship')), add column off_satang int check (off_satang > 0), add column max_satang int check (max_satang > 0),
  add constraint shop_codes_kind check (case kind when 'pct' then pct is not null and off_satang is null when 'amount' then pct is null and max_satang is null and off_satang is not null else pct is null and max_satang is null and listing_id is null end);
alter table cart_codes add column slot text not null default 'works' check (slot in ('works', 'ship')), drop constraint cart_codes_pkey, add primary key (buyer_id, shop_id, slot);
/* What a buyer collected, also the ones not in use. */
create table kept_codes (buyer_id uuid not null references people, code text not null references shop_codes on update cascade, at timestamptz not null, primary key (buyer_id, code));
insert into kept_codes select buyer_id, code, clock() from cart_codes;
-- shipping_satang is what the buyer pays; ship_sale_satang is what the shop's coupon took off it.
alter table orders add column ship_sale_satang int not null default 0 check (ship_sale_satang >= 0), add column ship_code text not null default '';
create index on orders (ship_code) where ship_code <> '';

select patch('shop_code_state(text, uuid)', 'o.sale_code = c.code and o.money', 'c.code in (o.sale_code, o.ship_code) and o.money');
select patch('shop_code_state(text, uuid)', 'where o.sale_code = c.code and (k.status', 'where c.code in (o.sale_code, o.ship_code) and (k.status');

/* What of a shop in this cart can be paid for. What this buyer is holding already counts as free. */
create function cart_lines(p_buyer uuid, p_shop uuid) returns table (listing_id uuid, root uuid, kind text, price int, qty int) language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  select l.id, coalesce(l.variant_of, l.id), l.kind, l.price_satang, i.qty from cart_items i join listings l on l.id = i.listing_id join shops s on s.id = l.shop_id
    where i.buyer_id = p_buyer and l.shop_id = p_shop and l.status = 'active' and l.for_buyer is null and s.status = 'approved' and not on_vacation(s.id) and (l.edition_total is null or l.edition_total - l.sold - l.reserved
      + (select coalesce(sum(oi.qty), 0) from order_items oi join orders o on o.id = oi.order_id join checkouts k on k.id = o.checkout_id where k.buyer_id = p_buyer and k.status = 'pending' and oi.listing_id = l.id) >= i.qty)
$$;
/* What one coupon does to this cart: a row for each work it is for (cut = its new price), or one row without a work. Whole baht, and a work never goes under 10 baht, the least a QR can take. */
create function code_lines(p_buyer uuid, p_code text) returns table (listing_id uuid, price int, qty int, cut int, goods int, wrong text) language plpgsql volatile security definer set search_path = mkt_preview, pg_temp as $$
declare c shop_codes; g bigint; n int; why text; spread int; rest bigint; r record; one int;
begin
  select * into c from shop_codes where code = p_code;
  if not found then return; end if;
  select sum(x.price::bigint * x.qty), count(*) into g, n from cart_lines(p_buyer, c.shop_id) x where (c.listing_id is null or x.root = c.listing_id) and (c.kind <> 'ship' or x.kind <> 'digital');
  goods := coalesce(g, 0)::int; why := shop_code_state(c.code, p_buyer);
  wrong := case when why <> '' then why when n = 0 then 'code_other' when goods < c.min_satang then 'code_minimum' else '' end;
  if n = 0 or c.kind = 'ship' then return next; return; end if;
  -- An amount is shared over the works by price. The singles come last, so they take what rounding leaves and the sum is exact.
  if c.kind = 'amount' then spread := c.off_satang;
  elsif c.max_satang < (select sum((x.price - cut_price(x.price, c.pct))::bigint * x.qty) from cart_lines(p_buyer, c.shop_id) x where c.listing_id is null or x.root = c.listing_id) then spread := c.max_satang; end if;
  rest := g;
  for r in select x.* from cart_lines(p_buyer, c.shop_id) x where c.listing_id is null or x.root = c.listing_id order by x.qty desc, x.price desc, x.listing_id loop
    if spread is null then one := r.price - cut_price(r.price, c.pct);
    else
      one := case when c.kind = 'amount' then ceil(spread::numeric * r.price / rest / 100) else floor(spread::numeric * r.price / rest / 100) end * 100;
      one := greatest(least(one, r.price - 1000), 0);
      spread := greatest(spread - one * r.qty, 0); rest := rest - r.price::bigint * r.qty;
    end if;
    listing_id := r.listing_id; price := r.price; qty := r.qty; cut := r.price - one;
    return next;
  end loop;
end $$;
create or replace function cart_cut(p_buyer uuid) returns table (shop_id uuid, code text, pct int, for_one uuid, need int, goods int, listing_id uuid, price int, cut int, wrong text) language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  select k.shop_id, k.code, k.pct, k.listing_id, k.min_satang, x.goods, x.listing_id, x.price, x.cut, x.wrong from cart_codes b join shop_codes k on k.code = b.code cross join lateral code_lines(p_buyer, k.code) x where b.buyer_id = p_buyer and b.slot = 'works'
$$;
/* Shipping before a coupon is cart_shipping_full; cart_shipping is what the buyer pays. The page counts the same way. */
alter function cart_shipping(uuid) rename to cart_shipping_full;
create function cart_shipping(p_buyer uuid) returns table (listing_id uuid, ship int) language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  with f as (select x.listing_id, x.ship, l.shop_id from cart_shipping_full(p_buyer) x join listings l on l.id = x.listing_id),
  t as (select shop_id, sum(ship)::int ship from f group by 1),
  c as (select t.shop_id, t.ship, least(coalesce(k.off_satang, t.ship), t.ship) off from t join cart_codes b on b.buyer_id = p_buyer and b.shop_id = t.shop_id and b.slot = 'ship' join shop_codes k on k.code = b.code
    where (select wrong from code_lines(p_buyer, k.code)) = '' and t.ship > 0),
  -- Each line's part is the difference of two running sums, so the parts add up to the coupon.
  s as (select f.*, c.off, c.ship total, sum(f.ship) over (partition by f.shop_id order by f.listing_id) upto from f left join c on c.shop_id = f.shop_id)
  select listing_id, case when off is null then ship else ship - (floor(off::numeric * upto / total) - floor(off::numeric * (upto - ship) / total))::int end from s
$$;
create function order_ship_sale() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare full_ int; c text;
begin
  select code into c from cart_codes where buyer_id = new.buyer_id and shop_id = new.shop_id and slot = 'ship';
  if c is null or new.digital then return new; end if;
  select coalesce(sum(f.ship), 0) into full_ from cart_shipping_full(new.buyer_id) f join listings l on l.id = f.listing_id where l.shop_id = new.shop_id;
  if full_ > new.shipping_satang then new.ship_sale_satang := full_ - new.shipping_satang; new.ship_code := c; end if;
  return new;
end $$;
create trigger order_ship_sale before insert on orders for each row execute function order_ship_sale();
select patch('item_extra()', 'shop_id = o.shop_id) where id', 'shop_id = o.shop_id and slot = ''works'') where id');
create or replace function sale_done() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  delete from cart_codes where buyer_id = new.buyer_id and code in (new.sale_code, new.ship_code);
  delete from kept_codes where buyer_id = new.buyer_id and code in (new.sale_code, new.ship_code);
  return null;
end $$;
drop trigger sale_done on orders;
create trigger sale_done after update of money on orders for each row when (old.money = 'none' and new.money = 'held' and (new.sale_code <> '' or new.ship_code <> '')) execute function sale_done();

create or replace function shop_code_use(p_code text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); k text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')); s text := shop_code_state(k, u);
begin
  if s <> '' then raise exception '%', s; end if;
  insert into kept_codes values (u, k, clock()) on conflict do nothing;
  insert into cart_codes (buyer_id, shop_id, code, slot) select u, shop_id, code, case kind when 'ship' then 'ship' else 'works' end from shop_codes where code = k on conflict (buyer_id, shop_id, slot) do update set code = excluded.code;
end $$;
/* Collect it. It goes to work at once when nothing else does, or when it takes off more from what is in the cart now. */
create function shop_code_keep(p_code text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); k shop_codes; was text; now_ bigint; then_ bigint; s text := shop_code_state(p_code, u);
begin
  if s <> '' then raise exception '%', s; end if;
  select * into k from shop_codes where code = p_code;
  insert into kept_codes values (u, k.code, clock()) on conflict do nothing;
  select code into was from cart_codes where buyer_id = u and shop_id = k.shop_id and slot = case k.kind when 'ship' then 'ship' else 'works' end;
  if was = k.code then return; end if;
  if was is not null then
    select coalesce(max(off), 0) into now_ from cart_offers() where code = was and wrong = '';
    select coalesce(max(off), 0) into then_ from cart_offers() where code = k.code and wrong = '';
    if then_ <= now_ then return; end if;
  end if;
  perform shop_code_use(k.code);
end $$;
/* Every coupon this buyer could use with the shops in their cart. off = what it takes off now. */
create function cart_offers() returns table (shop_id uuid, code text, kind text, pct int, off_satang int, max_satang int, min_satang int, listing_id uuid, title text, likers boolean, ends_at timestamptz, used boolean, goods int, off int, wrong text) language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  with me as (select need_user() u),
  mine as (select distinct l.shop_id from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = (select u from me)),
  ship as (select l.shop_id, sum(f.ship)::int ship from cart_shipping_full((select u from me)) f join listings l on l.id = f.listing_id group by 1)
  select c.shop_id, c.code, c.kind, c.pct, c.off_satang, c.max_satang, c.min_satang, c.listing_id, w.title, c.likers, c.ends_at, b.code is not null, x.goods,
      case when x.wrong <> '' then 0 when c.kind = 'ship' then least(coalesce(c.off_satang, s.ship), s.ship) else x.off end, x.wrong
    from mine join shop_codes c on c.shop_id = mine.shop_id left join cart_codes b on b.buyer_id = (select u from me) and b.code = c.code left join listings w on w.id = c.listing_id left join ship s on s.shop_id = c.shop_id
    cross join lateral (select max(y.goods) goods, max(y.wrong) wrong, coalesce(sum((y.price - y.cut)::bigint * y.qty), 0)::int off from code_lines((select u from me), c.code) y) x
    where b.code is not null or ((c.shown or c.likers or exists (select 1 from kept_codes k where k.buyer_id = (select u from me) and k.code = c.code)) and shop_code_state(c.code, (select u from me)) = '' and x.wrong <> 'code_other')
$$;
create function my_codes() returns table (shop_id uuid, shop text, code text, kind text, pct int, off_satang int, max_satang int, min_satang int, listing_id uuid, title text, ends_at timestamptz) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.shop_id, s.name, c.code, c.kind, c.pct, c.off_satang, c.max_satang, c.min_satang, c.listing_id, w.title, c.ends_at from kept_codes k join shop_codes c on c.code = k.code join shops s on s.id = c.shop_id left join listings w on w.id = c.listing_id
    where k.buyer_id = need_user() and shop_code_state(c.code, k.buyer_id) = '' order by c.ends_at
$$;
drop function shop_code_drop(uuid);
create function shop_code_drop(p_shop uuid, p_slot text default 'works') returns void language sql security definer set search_path = mkt_preview, pg_temp as $$ delete from cart_codes where buyer_id = need_user() and shop_id = p_shop and slot = p_slot $$;
/* p: {code, kind, pct, off_satang, max_satang, min_satang, listing_id, shown, uses, days}. p_again = change the one that is there. */
create or replace function shop_code_save(p jsonb, p_again boolean default false) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); c text := upper(regexp_replace(coalesce(p->>'code', ''), '\s', '', 'g')); d int; one uuid; k text := coalesce(p->>'kind', 'pct'); off_ int; max_ int; min_ int; was text;
begin
  d := (p->>'days')::int; one := (p->>'listing_id')::uuid; off_ := (p->>'off_satang')::int; max_ := (p->>'max_satang')::int; min_ := coalesce((p->>'min_satang')::int, 0);
  if c !~ '^[A-Z0-9]{3,20}$' then raise exception 'code_letters'; end if;
  if k not in ('pct', 'amount', 'ship') then raise exception 'bad_value'; end if;
  if k = 'pct' and (p->>'pct')::int not between 5 and 70 then raise exception 'code_pct'; end if;
  if (k = 'pct' and (p->>'pct') is null) or d is null or d not between 1 and 365 or min_ < 0 or (p->>'uses')::int <= 0 then raise exception 'missing_fields'; end if;
  -- Whole baht. An amount takes off at most 70 % of the total it asks for, like the percentages.
  if off_ % 100 <> 0 or off_ <= 0 or max_ % 100 <> 0 or max_ <= 0 or (k = 'amount' and off_ is null) then raise exception 'bad_value'; end if;
  if k = 'amount' and off_::bigint * 10 > min_::bigint * 7 then raise exception 'code_low_minimum'; end if;
  if k = 'ship' then one := null; end if;
  if one is not null and not exists (select 1 from listings where id = one and shop_id = u and variant_of is null and for_buyer is null and status <> 'removed') then raise exception 'not_found'; end if;
  -- Codes are typed in one box, so a name belongs to one shop, or to us.
  if exists (select 1 from codes where code = c) or exists (select 1 from shop_codes where code = c and (shop_id <> u or likers or not p_again)) then raise exception 'code_exists'; end if;
  select kind into was from shop_codes where code = c;
  if was <> k then raise exception 'bad_value'; end if;
  if was is null and (select count(*) from shop_codes where shop_id = u and active and ends_at > clock()) >= 20 then raise exception 'codes_full'; end if;
  insert into shop_codes (code, shop_id, kind, pct, off_satang, max_satang, min_satang, listing_id, shown, uses, ends_at, created_at)
    values (c, u, k, case k when 'pct' then (p->>'pct')::int end, case when k <> 'pct' then off_ end, case k when 'pct' then max_ end, min_, one, coalesce((p->>'shown')::boolean, false), (p->>'uses')::int, clock() + make_interval(days => d), clock())
    on conflict (code) do update set pct = excluded.pct, off_satang = excluded.off_satang, max_satang = excluded.max_satang, min_satang = excluded.min_satang, listing_id = excluded.listing_id, shown = excluded.shown, uses = excluded.uses, ends_at = excluded.ends_at, active = true;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'bad_value';
end $$;
/* The coupons this person can use here: the ones on the shop's page, and one sent to them for this work. */
drop function codes_for(uuid, uuid);
create function codes_for(p_shop uuid, p_listing uuid default null) returns table (code text, kind text, pct int, off_satang int, max_satang int, min_satang int, listing_id uuid, likers boolean, ends_at timestamptz, used boolean) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.code, c.kind, c.pct, c.off_satang, c.max_satang, c.min_satang, c.listing_id, c.likers, c.ends_at, exists (select 1 from kept_codes b where b.buyer_id = uid() and b.code = c.code) from shop_codes c
   where c.shop_id = p_shop and (c.shown or (c.likers and c.listing_id = p_listing)) and (p_listing is null or c.listing_id is null or c.listing_id = p_listing) and shop_code_state(c.code, uid()) = '' order by c.likers desc, c.kind = 'ship', c.min_satang, c.pct desc
$$;
-- The receipt: shipping at its full price, then what the coupon took off.
select patch('on_order_money()', 'if new.shipping_satang > 0 then l := l || jsonb_build_array(jsonb_build_array(''Shipping'', new.shipping_satang, ''Shipping'')); end if;', 'if new.shipping_satang + new.ship_sale_satang > 0 then l := l || jsonb_build_array(jsonb_build_array(''Shipping'', new.shipping_satang + new.ship_sale_satang, ''Shipping'')); end if;
    if new.ship_sale_satang > 0 then l := l || jsonb_build_array(jsonb_build_array(''Shipping coupon '' || new.ship_code, -new.ship_sale_satang, ''Shipping coupon '' || new.ship_code)); end if;');
select patch('order_extra(uuid)', '''sale_code'', o.sale_code,', '''sale_code'', o.sale_code, ''ship_sale'', o.ship_sale_satang, ''ship_code'', o.ship_code,');

-- ---------------------------------------------------------------- who may do what
do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(' restart identity' in d) = 0 then raise exception 'reset_all is not the one from 006'; end if;
  execute replace(d, ' restart identity', ', kept_codes restart identity');
end $$;
alter table kept_codes enable row level security;
revoke all on kept_codes from public, mkt_anon, mkt_user;
grant select, insert, update, delete on kept_codes to mkt_service;
create policy s on kept_codes to mkt_service using (true) with check (true);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('cart_lines', 'code_lines', 'cart_shipping', 'cart_shipping_full', 'order_ship_sale', 'shop_code_keep', 'cart_offers', 'my_codes', 'shop_code_drop', 'codes_for') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function codes_for(uuid, uuid) to mkt_anon, mkt_user;
grant execute on function shop_code_keep(text), cart_offers(), my_codes(), shop_code_drop(uuid, text) to mkt_user;
-- Two more on a shop that is already there, to try.
insert into shop_codes (code, shop_id, kind, off_satang, min_satang, shown, ends_at, created_at)
  select x.code, s.id, x.kind, x.off, x.min, true, clock() + interval '90 days', clock() from shops s, (values ('NOK200', 'amount', 20000, 200000), ('NOKSHIP', 'ship', null, 150000)) x(code, kind, off, min) where s.name = 'Nok Studio' and s.status = 'approved' on conflict do nothing;
drop function patch(regprocedure, text, text);
reset search_path;
