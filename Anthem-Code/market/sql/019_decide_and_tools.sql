-- Help people decide, and better tools for artists: notify me, gifts, colours and rooms, curated sets, shop numbers, shop codes, text on a work. Runs after 018_after_review.sql.
set search_path = mkt_preview;
create function patch(p_fn regprocedure, p_was text, p_now text) returns void language plpgsql set search_path = mkt_preview, pg_temp as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_was in d) = 0 then raise exception 'patch: % has no "%"', p_fn, p_was; end if;
  execute replace(d, p_was, p_now);
end $$;

insert into notice_kinds values
  ('wait.back', 'tips', true, true, '/market', 'งานที่คุณรอกลับมาแล้ว', '{text} มีของแล้ว ใครจ่ายก่อนได้ก่อน', 'A work you wait for is back', '{text} can be bought again. Whoever pays first has it'),
  ('like.sale', 'tips', true, false, '/market/my/likes', 'ส่วนลดจากงานที่คุณถูกใจ', '{text}', 'A discount on a work you like', '{text}');

/* The work an option belongs to, or the work itself. */
create function root_of(p_listing uuid) returns uuid language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select coalesce(variant_of, id) from listings where id = p_listing $$;

-- ---------------------------------------------------------------- what the picture shows, where it fits, and the words a buyer may add
create table extras (
  listing_id uuid primary key references listings,
  colours text[] not null default '{}' check (colours <@ array['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Brown', 'Cream', 'White', 'Grey', 'Black'] and cardinality(colours) <= 3),
  rooms text[] not null default '{}' check (rooms <@ array['Living room', 'Bedroom', 'Work room', 'Dining and kitchen', 'Hallway', 'Kids'' room']),
  ask text not null default '' check (length(ask) <= 60),   -- what the buyer may write: "Name on the cup". Empty = nothing
  ask_max int not null default 30 check (ask_max between 1 and 200),
  ask_must boolean not null default false
);
create function listing_extra(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop();
begin
  if not exists (select 1 from listings where id = p_id and shop_id = u and variant_of is null and for_buyer is null and status <> 'removed') then raise exception 'not_found'; end if;
  insert into extras values (p_id, array(select distinct jsonb_array_elements_text(coalesce(p->'colours', '[]'))), array(select distinct jsonb_array_elements_text(coalesce(p->'rooms', '[]'))),
    trim(coalesce(p->>'ask', '')), coalesce((p->>'ask_max')::int, 30), coalesce((p->>'ask_must')::boolean, false) and trim(coalesce(p->>'ask', '')) <> '')
    on conflict (listing_id) do update set colours = excluded.colours, rooms = excluded.rooms, ask = excluded.ask, ask_max = excluded.ask_max, ask_must = excluded.ask_must;
exception when check_violation or invalid_text_representation then raise exception 'bad_value';
end $$;

/* What one buyer wrote for one thing in the cart. Every copy of it gets the same words. */
create table cart_notes (
  buyer_id uuid not null, listing_id uuid not null, text text not null check (length(text) between 1 and 200),
  primary key (buyer_id, listing_id), foreign key (buyer_id, listing_id) references cart_items on delete cascade
);
create function cart_text(p_listing uuid, p_text text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); e extras; t text := trim(regexp_replace(regexp_replace(coalesce(p_text, ''), '[\u0001-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', '', 'g'), '\n{2,}', E'\n', 'g'));
begin
  select * into e from extras where listing_id = root_of(p_listing);
  if coalesce(e.ask, '') = '' or not exists (select 1 from cart_items where buyer_id = u and listing_id = p_listing) then raise exception 'text_off'; end if;
  if length(t) > e.ask_max then raise exception 'text_long'; end if;
  if t = '' then delete from cart_notes where buyer_id = u and listing_id = p_listing; return; end if;
  insert into cart_notes values (u, p_listing, t) on conflict (buyer_id, listing_id) do update set text = excluded.text;
end $$;
-- list_satang: the price before the shop's own code, null = the same. gift: null = not one, '' = without a message.
alter table order_items add column text text not null default '', add column list_satang int;
alter table orders add column sale_satang int not null default 0 check (sale_satang >= 0), add column sale_code text not null default '', add column gift text check (length(gift) <= 300);

-- Made with somebody's words on it: nobody else can have it, so "I changed my mind" doesn't send it back. Anything wrong with it still does.
select patch('dispute_open(uuid, text, text, text[])', '  insert into disputes', '  if p_reason = ''changed_mind'' and coalesce(current_setting(''mkt.pieces'', true), '''') = '''' and exists (select 1 from order_items where order_id = p_id and text <> '''') then raise exception ''text_stays''; end if;
  insert into disputes');
select patch('dispute_open_pieces(uuid, text, text, text[], jsonb)', '  perform dispute_open(p_id, p_reason, p_detail, p_photos);', '  if p_reason = ''changed_mind'' and exists (select 1 from jsonb_to_recordset(p_pieces) x(id uuid) join order_items i on i.id = x.id where i.text <> '''') then raise exception ''text_stays''; end if;
  perform set_config(''mkt.pieces'', ''1'', true);
  perform dispute_open(p_id, p_reason, p_detail, p_photos);
  perform set_config(''mkt.pieces'', '''', true);');

-- ---------------------------------------------------------------- a shop's own codes. The artist pays for them: the price itself goes down, so our 10 % and every refund count from what was paid
create table shop_codes (
  code text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  shop_id uuid not null references shops,
  pct int not null check (pct between 5 and 70),
  min_satang int not null default 0 check (min_satang >= 0), -- of this shop's works the code is for
  listing_id uuid references listings,                       -- for one work only
  likers boolean not null default false,                     -- only for who liked that work before the code was made
  shown boolean not null default false,                      -- on the shop's page
  uses int check (uses > 0),
  ends_at timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null,
  check (not likers or listing_id is not null)
);
create index on shop_codes (shop_id);
/* The code a buyer uses with each shop. */
create table cart_codes (buyer_id uuid not null references people, shop_id uuid not null references shops, code text not null references shop_codes, primary key (buyer_id, shop_id));

/* "" = this person can use it, otherwise why not. */
create function shop_code_state(p_code text, p_user uuid) returns text language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce((select case
      when not c.active or c.ends_at <= clock() or c.shop_id = p_user then 'code_unknown'
      when c.likers and not exists (select 1 from likes k where k.listing_id = c.listing_id and k.user_id = p_user and k.at <= c.created_at) then 'code_unknown'
      when exists (select 1 from orders o where o.buyer_id = p_user and o.sale_code = c.code and o.money in ('held', 'released')) then 'code_used'
      when c.uses <= (select count(distinct o.checkout_id) from orders o join checkouts k on k.id = o.checkout_id where o.sale_code = c.code and (k.status = 'pending' or o.money in ('held', 'released')) and o.buyer_id is distinct from p_user) then 'code_gone'
      else '' end from shop_codes c where c.code = p_code), 'code_unknown')
$$;
/* What a code makes of a price. Never under 10 baht, the least a QR can take. */
create function cut_price(p_price int, p_pct int) returns int language sql immutable as $$ select least(p_price, greatest(round(p_price::numeric * (100 - p_pct) / 10000)::int * 100, 1000)) $$;
/* The works in a cart that a code makes cheaper. What this buyer is holding already counts as free. */
create function cart_cut(p_buyer uuid) returns table (shop_id uuid, code text, pct int, for_one uuid, need int, goods int, listing_id uuid, price int, cut int, wrong text) language sql volatile security definer set search_path = mkt_preview, pg_temp as $$
  with c as (select k.*, shop_code_state(k.code, p_buyer) state from cart_codes b join shop_codes k on k.code = b.code where b.buyer_id = p_buyer),
  l as (select l.id, l.price_satang, i.qty, c.code from cart_items i join listings l on l.id = i.listing_id join shops s on s.id = l.shop_id join c on c.shop_id = l.shop_id and (c.listing_id is null or c.listing_id = coalesce(l.variant_of, l.id))
    where i.buyer_id = p_buyer and l.status = 'active' and l.for_buyer is null and s.status = 'approved' and not on_vacation(s.id) and (l.edition_total is null or l.edition_total - l.sold - l.reserved
      + (select coalesce(sum(oi.qty), 0) from order_items oi join orders o on o.id = oi.order_id join checkouts k on k.id = o.checkout_id where k.buyer_id = p_buyer and k.status = 'pending' and oi.listing_id = l.id) >= i.qty)),
  g as (select code, sum(price_satang::bigint * qty)::int goods from l group by 1)
  select c.shop_id, c.code, c.pct, c.listing_id, c.min_satang, coalesce(g.goods, 0), l.id, l.price_satang, cut_price(l.price_satang, c.pct),
    case when c.state <> '' then c.state when g.goods is null then 'code_other' when g.goods < c.min_satang then 'code_minimum' else '' end
    from c left join l on l.code = c.code left join g on g.code = c.code
$$;
create function cart_sale() returns table (shop_id uuid, code text, pct int, for_one uuid, need int, goods int, listing_id uuid, price int, cut int, wrong text) language sql volatile security definer set search_path = mkt_preview, pg_temp as
$$ select * from cart_cut(need_user()) $$;
create function sale_price(p_buyer uuid, p_listing uuid) returns int language sql volatile security definer set search_path = mkt_preview, pg_temp as
$$ select coalesce((select cut from cart_cut(p_buyer) where listing_id = p_listing and wrong = ''), (select price_satang from listings where id = p_listing)) $$;

create function shop_code_use(p_code text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); k text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')); s text := shop_code_state(k, u);
begin
  if s <> '' then raise exception '%', s; end if;
  insert into cart_codes select u, shop_id, code from shop_codes where code = k on conflict (buyer_id, shop_id) do update set code = excluded.code;
end $$;
create function shop_code_drop(p_shop uuid) returns void language sql security definer set search_path = mkt_preview, pg_temp as $$ delete from cart_codes where buyer_id = need_user() and shop_id = p_shop $$;
/* p: {code, pct, min_satang, listing_id, shown, uses, days}. p_again = change the one that is there. */
create function shop_code_save(p jsonb, p_again boolean default false) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); c text := upper(regexp_replace(coalesce(p->>'code', ''), '\s', '', 'g')); d int; one uuid;
begin
  d := (p->>'days')::int; one := (p->>'listing_id')::uuid;
  if c !~ '^[A-Z0-9]{3,20}$' then raise exception 'code_letters'; end if;
  if (p->>'pct')::int not between 5 and 70 then raise exception 'code_pct'; end if;
  if (p->>'pct') is null or d is null or d not between 1 and 365 or coalesce((p->>'min_satang')::int, 0) < 0 or (p->>'uses')::int <= 0 then raise exception 'missing_fields'; end if;
  if one is not null and not exists (select 1 from listings where id = one and shop_id = u and variant_of is null and for_buyer is null and status <> 'removed') then raise exception 'not_found'; end if;
  -- Codes are typed in one box, so a name belongs to one shop, or to us.
  if exists (select 1 from codes where code = c) or exists (select 1 from shop_codes where code = c and (shop_id <> u or likers or not p_again)) then raise exception 'code_exists'; end if;
  if not exists (select 1 from shop_codes where code = c) and (select count(*) from shop_codes where shop_id = u and active and ends_at > clock()) >= 20 then raise exception 'codes_full'; end if;
  insert into shop_codes values (c, u, (p->>'pct')::int, coalesce((p->>'min_satang')::int, 0), one, false, coalesce((p->>'shown')::boolean, false), (p->>'uses')::int, clock() + make_interval(days => d), true, clock())
    on conflict (code) do update set pct = excluded.pct, min_satang = excluded.min_satang, listing_id = excluded.listing_id, shown = excluded.shown, uses = excluded.uses, ends_at = excluded.ends_at, active = true;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'bad_value';
end $$;
create function shop_code_stop(p_code text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update shop_codes set active = false where code = p_code and shop_id = need_shop();
  if not found then raise exception 'not_found'; end if;
end $$;
/* A discount for everyone who liked a work. The artist learns how many, never who. Once a week for a work. */
create function shop_code_send(p_listing uuid, p_pct int, p_days int) returns int language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); l listings; c text; f uuid; n int := 0;
begin
  select * into l from listings where id = p_listing and shop_id = u and variant_of is null and for_buyer is null and status = 'active' for update;
  if not found then raise exception 'not_found'; end if;
  if p_pct is null or p_pct not between 5 and 70 then raise exception 'code_pct'; end if;
  if p_days is null or p_days not between 1 and 30 then raise exception 'missing_fields'; end if;
  if exists (select 1 from shop_codes where listing_id = l.id and likers and created_at > clock() - interval '7 days') then raise exception 'sent_lately'; end if;
  if not exists (select 1 from likes where listing_id = l.id) then raise exception 'nobody_likes'; end if;
  loop
    c := 'LIKE' || upper(substr(md5(random()::text || l.id), 1, 6));
    exit when not exists (select 1 from shop_codes where code = c) and not exists (select 1 from codes where code = c);
  end loop;
  insert into shop_codes values (c, u, p_pct, 0, l.id, true, false, null, clock() + make_interval(days => p_days), true, clock());
  for f in select user_id from likes where listing_id = l.id loop
    perform tell(f, 'like.sale', '', l.title || ' −' || p_pct || '% · ' || c);
    update notices set path = '/market/work/' || l.id where id = (select max(id) from notices where user_id = f and kind = 'like.sale');
    n := n + 1;
  end loop;
  return n;
end $$;
/* The codes this person can use here: the ones on the shop's page, and one sent to them for this work. */
create function codes_for(p_shop uuid, p_listing uuid default null) returns table (code text, pct int, min_satang int, listing_id uuid, likers boolean, ends_at timestamptz, used boolean) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select c.code, c.pct, c.min_satang, c.listing_id, c.likers, c.ends_at, exists (select 1 from cart_codes b where b.buyer_id = uid() and b.code = c.code) from shop_codes c
   where c.shop_id = p_shop and (c.shown or (c.likers and c.listing_id = p_listing)) and (p_listing is null or c.listing_id is null or c.listing_id = p_listing) and shop_code_state(c.code, uid()) = '' order by c.likers desc, c.pct desc
$$;
-- Ours can't take a name a shop uses.
create function code_free() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin if exists (select 1 from shop_codes where code = new.code) then raise exception 'code_exists'; end if; return new; end $$;
create trigger code_free before insert on codes for each row execute function code_free();

/* Each thing bought takes along its words and its price before the code. */
create function item_extra() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders; e extras; l listings;
begin
  select * into o from orders where id = new.order_id;
  select * into l from listings where id = new.listing_id;
  select * into e from extras where listing_id = coalesce(l.variant_of, l.id);
  if coalesce(e.ask, '') <> '' then
    new.text := coalesce((select text from cart_notes where buyer_id = o.buyer_id and listing_id = new.listing_id), '');
    if new.text = '' and e.ask_must then raise exception 'text_needed'; end if;
  end if;
  if l.price_satang > new.unit_satang then
    new.list_satang := l.price_satang;
    update orders set sale_satang = sale_satang + (l.price_satang - new.unit_satang) * new.qty, sale_code = (select code from cart_codes where buyer_id = o.buyer_id and shop_id = o.shop_id) where id = o.id;
  end if;
  return new;
end $$;
create trigger item_extra before insert on order_items for each row execute function item_extra();
/* Two buyers with the last use of a code: one after the other. */
create function sale_turn() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin if exists (select 1 from cart_codes where buyer_id = new.buyer_id) then perform pg_advisory_xact_lock(hashtext('mkt_preview.sale')); end if; return new; end $$;
create trigger sale_turn before insert on checkouts for each row execute function sale_turn();
create function sale_done() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin delete from cart_codes where buyer_id = new.buyer_id and shop_id = new.shop_id and code = new.sale_code; return null; end $$;
create trigger sale_done after update of money on orders for each row when (old.money = 'none' and new.money = 'held' and new.sale_code <> '') execute function sale_done();
-- A code for so many people: two who pay at the same moment take turns, so the last use goes to one of them.
select patch('checkout_start(uuid, text, text, text, integer)', 'perform 1 from people where id = u for update;', 'perform 1 from people where id = u for update;
  perform 1 from shop_codes where code in (select b.code from cart_codes b where b.buyer_id = u) and uses is not null order by code for no key update;');
select patch('checkout_start(uuid, text, text, text, integer)', 'sum(l.price_satang::bigint * i.qty)::int goods', 'sum(sale_price(u, l.id)::bigint * i.qty)::int goods');
select patch('checkout_start(uuid, text, text, text, integer)', 'l.kind, i.qty, l.price_satang, f.ship', 'l.kind, i.qty, sale_price(u, l.id), f.ship');
-- The receipt: works at their full price, then what the code took off.
select patch('on_order_money()', 'unit_satang * qty, ''Works'') order by title) from order_items where order_id = new.id);', 'coalesce(list_satang, unit_satang) * qty, ''Works'') order by title) from order_items where order_id = new.id);
    if new.sale_satang > 0 then l := l || jsonb_build_array(jsonb_build_array(''Shop code '' || new.sale_code, -new.sale_satang, ''Shop code '' || new.sale_code)); end if;');

-- ---------------------------------------------------------------- a gift: a message for the card, and no price in the box
create function gift_set(p_checkout uuid, p_message text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if not exists (select 1 from checkouts where id = p_checkout and buyer_id = need_user() and status in ('pending', 'paid')) then raise exception 'not_found'; end if;
  if length(trim(p_message)) > 300 then raise exception 'gift_long'; end if;
  update orders set gift = trim(p_message) where checkout_id = p_checkout and not digital and status in ('unpaid', 'paid', 'preparing');
end $$;
/* What an order has beyond the usual, for its buyer, its artist and us. */
create function order_extra(p_order uuid) returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select jsonb_build_object('gift', o.gift, 'sale', o.sale_satang, 'sale_code', o.sale_code,
    'items', (select jsonb_object_agg(i.id, jsonb_build_object('text', i.text, 'list', coalesce(i.list_satang, i.unit_satang))) from order_items i where i.order_id = o.id))
    from orders o where o.id = p_order and (o.buyer_id = uid() or (o.shop_id = uid() and o.paid_at is not null) or is_admin())
$$;

-- ---------------------------------------------------------------- notify me
create table waits (user_id uuid not null references people, listing_id uuid not null references listings, at timestamptz not null, primary key (user_id, listing_id));
create index on waits (listing_id);
create function wait_set(p_listing uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user();
begin
  if not p_on then delete from waits where user_id = u and listing_id = p_listing; return; end if;
  if not exists (select 1 from listings l join shops s on s.id = l.shop_id where l.id = p_listing and l.status = 'active' and l.for_buyer is null and s.status = 'approved') then raise exception 'not_for_sale'; end if;
  if exists (select 1 from listings where id = p_listing and shop_id = u) then raise exception 'own_work'; end if;
  insert into waits values (u, p_listing, clock()) on conflict do nothing;
end $$;
/* Free again: everyone who waits is told once. Somebody waiting for a work without naming an option hears about any of them. */
create function wait_back() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare f uuid; root uuid := coalesce(new.variant_of, new.id);
begin
  if new.edition_total - new.sold - new.reserved <= 0 or (old.status = 'active' and coalesce(old.edition_total - old.sold - old.reserved, 1) > 0) then return null; end if;
  for f in select distinct user_id from waits where listing_id in (new.id, root) loop
    perform tell(f, 'wait.back', '', new.title);
    update notices set path = '/market/work/' || new.id where id = (select max(id) from notices where user_id = f and kind = 'wait.back');
  end loop;
  delete from waits where listing_id in (new.id, root);
  return null;
end $$;
create trigger wait_back after update of edition_total, sold, reserved, status on listings for each row when (new.status = 'active' and new.for_buyer is null and new.options = '[]') execute function wait_back();

-- ---------------------------------------------------------------- shop numbers: how many, never who
create table views (listing_id uuid not null references listings, day date not null, n int not null, primary key (listing_id, day));
create function view_add(p_listing uuid) returns void language sql security definer set search_path = mkt_preview, pg_temp as $$
  insert into views select l.id, bkk(clock()), 1 from listings l where l.id = root_of(p_listing) and l.status = 'active' and l.for_buyer is null and l.shop_id is distinct from uid()
    on conflict (listing_id, day) do update set n = views.n + 1
$$;
create function shop_numbers(p_days int) returns table (id uuid, title text, image text, status text, viewed int, viewed_before int, liked int, likes int, carts int, bought int, waiting int) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  with t as (select bkk(clock()) today, clock() - make_interval(days => p_days) since), own as (select w.id root, l.id from listings w join listings l on w.id in (l.id, l.variant_of) where w.shop_id = need_shop() and w.variant_of is null and w.for_buyer is null and w.status <> 'removed')
  select w.id, w.title, w.image, w.status,
    (select coalesce(sum(v.n), 0)::int from views v, t where v.listing_id = w.id and v.day > t.today - p_days),
    (select coalesce(sum(v.n), 0)::int from views v, t where v.listing_id = w.id and v.day > t.today - 2 * p_days and v.day <= t.today - p_days),
    (select count(*)::int from likes k, t where k.listing_id = w.id and k.at > t.since), like_count(w.id),
    (select count(distinct c.buyer_id)::int from cart_items c join own on own.id = c.listing_id where own.root = w.id),
    (select coalesce(sum(i.qty), 0)::int from order_items i join orders o on o.id = i.order_id join own on own.id = i.listing_id cross join t where own.root = w.id and o.money in ('held', 'released') and o.paid_at > t.since),
    (select count(distinct x.user_id)::int from waits x join own on own.id = x.listing_id where own.root = w.id)
    from listings w where w.shop_id = need_shop() and w.variant_of is null and w.for_buyer is null and w.status <> 'removed' and p_days between 1 and 366 order by 5 desc, w.created_at desc
$$;

-- ---------------------------------------------------------------- sets our team picks
create table sets (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 40), line text not null default '' check (length(line) <= 80),
  works uuid[] not null check (cardinality(works) between 1 and 60), shown boolean not null default true, place int not null
);
create function set_save(p_id uuid, p_title text, p_line text, p_works uuid[]) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r uuid;
begin
  perform need_admin();
  if trim(coalesce(p_title, '')) = '' or coalesce(cardinality(p_works), 0) = 0 then raise exception 'missing_fields'; end if;
  if p_id is null then
    lock table sets in share row exclusive mode;
    if (select count(*) from sets) >= 12 then raise exception 'sets_full'; end if;
    insert into sets (title, line, works, place) values (trim(p_title), trim(coalesce(p_line, '')), p_works, (select coalesce(max(place), 0) + 1 from sets)) returning id into r;
  else
    update sets set title = trim(p_title), line = trim(coalesce(p_line, '')), works = p_works where id = p_id returning id into r;
    if r is null then raise exception 'not_found'; end if;
  end if;
  return r;
exception when check_violation then raise exception 'bad_value';
end $$;
create function set_show(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin perform need_admin(); update sets set shown = p_on where id = p_id; if not found then raise exception 'not_found'; end if; end $$;
create function set_remove(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin perform need_admin(); delete from sets where id = p_id; if not found then raise exception 'not_found'; end if; end $$;
-- A slide can lead to a set.
alter table slides drop constraint slides_link_check, add constraint slides_link_check check (link ~ '^(|/market\?cat=[a-z_]{2,30}|/market\?set=[0-9a-f-]{36}|/market/(shop|work)/[0-9a-f-]{36})$');

-- ---------------------------------------------------------------- what is on sale in the preview already
insert into extras (listing_id, colours, rooms)
  select l.id, array(select jsonb_array_elements_text(m.v)), case when l.category in ('painting', 'mixed_media', 'handmade_print', 'art_print', 'photo_print') then array['Living room', 'Bedroom'] when l.category in ('drawing', 'monoprint', 'poster') then array['Work room', 'Hallway']
      when l.category = 'ceramic' then array['Dining and kitchen', 'Living room'] when l.category in ('sculpture', 'textile', 'object') then array['Living room'] when l.category in ('art_toy', 'sticker') then array['Kids'' room', 'Work room'] else '{}'::text[] end
    from listings l join jsonb_each('{"garden":["Blue"],"grain":["Brown","Grey"],"grid":["Blue"],"hills":["Green","Blue","Cream"],"loop":["Orange","Pink","Yellow"],"mock-11":["Orange","Green","Cream"],"mock-12":["Black","Blue","Orange"],"mock-13":["Green","White"],"mock-14":["Red","Grey"],"mock-15":["Brown","Cream","Orange"],"mock-16":["Blue","Grey","White"],"mock-21":["Black","Orange"],"mock-22":["Orange","Green"],"mock-23":["Brown","Black","Grey"],"mock-24":["Purple","Orange"],"mock-25":["Cream","Blue","Pink"],"mock-26":["Purple","Cream","Pink"],"mock-31":["Blue","Grey","Orange"],"mock-32":["Yellow","Purple"],"mock-33":["White","Blue"],"mock-34":["Blue","White"],"mock-35":["Blue","Black","Orange"],"mock-36":["Purple","White"],"mock-41":["Pink"],"mock-42":["Orange"],"mock-43":["Yellow","Orange","Grey"],"mock-44":["Green","Brown"],"mock-45":["Grey","Cream"],"mock-46":["Yellow","Purple","Grey"],"mock-51":["White","Grey","Green"],"mock-52":["Black"],"mock-53":["Brown","Cream"],"mock-54":["Blue","Grey"],"mock-55":["Brown","Cream"],"mock-56":["Blue","Brown"],"mock-61":["Red","Brown","Grey"],"mock-62":["Blue","Cream","Grey"],"mock-63":["Brown","Red","Orange"],"mock-64":["Brown","Orange"],"mock-65":["Green","Grey","Cream"],"mock-66":["Orange","Green","Cream"],"mock-71":["Blue","Brown","Red"],"mock-72":["Blue","Grey"],"mock-73":["Black","Grey"],"mock-74":["Pink"],"mock-75":["Blue"],"mock-76":["Green","Orange"],"mock-81":["Orange","Brown"],"mock-82":["Purple"],"mock-83":["Red","Brown","Cream"],"mock-84":["Orange","Grey","Brown"],"mock-85":["Brown","Grey"],"mock-86":["Grey","Cream","Black"],"suns":["Orange","Cream"],"tide":["Blue","Orange"],"vessel":["Blue","Brown","Cream"]}'::jsonb) m(k, v) on l.image = '/images/market/' || m.k || '.webp' where l.variant_of is null and l.for_buyer is null;
update extras e set ask = 'Name under the cup', ask_max = 20 from listings l where l.id = e.listing_id and l.image = '/images/market/mock-63.webp';
update extras e set ask = 'Name on the back', ask_max = 12, ask_must = true from listings l where l.id = e.listing_id and l.image = '/images/market/mock-46.webp';
insert into shop_codes select 'NOK10', id, 10, 100000, null, false, true, null, clock() + interval '90 days', true, clock() from shops where name = 'Nok Studio' and status = 'approved' limit 1 on conflict do nothing;
insert into sets (title, line, works, place)
  select x.title, x.line, x.works, x.place from (
    select 1 place, 'Small walls' title, 'งานแขวนผนัง ด้านยาวไม่เกิน 42 ซม.' line, array(select id from listings where status = 'active' and variant_of is null and for_buyer is null and category in ('painting', 'drawing', 'monoprint', 'art_print', 'handmade_print', 'photo_print', 'poster') and (specs->>'w')::numeric <= 42 and (specs->>'h')::numeric <= 42 order by created_at desc limit 12) works
    union all select 2, 'Gifts under ฿500', 'ของขวัญชิ้นเล็ก ราคาไม่ถึง 500 บาท', array(select id from listings where status = 'active' and variant_of is null and for_buyer is null and kind = 'print' and price_satang < 50000 order by created_at desc limit 12)) x where cardinality(x.works) > 2;

-- ---------------------------------------------------------------- who may do what
do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(' restart identity' in d) = 0 then raise exception 'reset_all is not the one from 006'; end if;
  execute replace(d, ' restart identity', ', extras, cart_notes, shop_codes, cart_codes, waits, views, sets restart identity');
end $$;
do $$ declare t text; f regprocedure; begin
  foreach t in array array['extras', 'cart_notes', 'shop_codes', 'cart_codes', 'waits', 'views', 'sets'] loop
    execute format('alter table mkt_preview.%I enable row level security', t);
    execute format('revoke all on mkt_preview.%I from public, mkt_anon, mkt_user', t);
    execute format('grant select, insert, update, delete on mkt_preview.%I to mkt_service', t);
    execute format('create policy s on mkt_preview.%I to mkt_service using (true) with check (true)', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('root_of', 'listing_extra', 'cart_text', 'shop_code_state', 'cut_price', 'cart_cut', 'cart_sale', 'sale_price', 'shop_code_use', 'shop_code_drop', 'shop_code_save',
      'shop_code_stop', 'shop_code_send', 'codes_for', 'code_free', 'item_extra', 'sale_turn', 'sale_done', 'gift_set', 'order_extra', 'wait_set', 'wait_back', 'view_add', 'shop_numbers', 'set_save', 'set_show', 'set_remove') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
create policy r on extras for select to mkt_anon, mkt_user using (true);
create policy r on sets for select to mkt_anon, mkt_user using (shown or is_admin());
create policy r on cart_notes for select to mkt_user using (buyer_id = uid());
create policy r on cart_codes for select to mkt_user using (buyer_id = uid());
create policy r on waits for select to mkt_user using (user_id = uid());
create policy r on shop_codes for select to mkt_user using (shop_id = uid() or is_admin());
grant select on extras, sets to mkt_anon, mkt_user;
grant select on cart_notes, cart_codes, waits, shop_codes to mkt_user;
grant execute on function view_add(uuid), codes_for(uuid, uuid) to mkt_anon, mkt_user;
grant execute on function listing_extra(uuid, jsonb), cart_text(uuid, text), cart_sale(), shop_code_use(text), shop_code_drop(uuid), shop_code_save(jsonb, boolean), shop_code_stop(text), shop_code_send(uuid, int, int), gift_set(uuid, text), order_extra(uuid),
  wait_set(uuid, boolean), shop_numbers(int), set_save(uuid, text, text, uuid[]), set_show(uuid, boolean), set_remove(uuid) to mkt_user;
drop function patch(regprocedure, text, text);
reset search_path;
