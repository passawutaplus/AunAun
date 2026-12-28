-- Shipping by the piece, and shops anyone may apply for. Runs after 002_autopilot.sql.
set search_path = mkt_preview;

alter table listings
  add column shipping_extra_satang int check (shipping_extra_satang between 0 and shipping_satang),
  add column weight_g int check (weight_g between 1 and 100000),
  add column parcel text not null default '';
alter table order_items
  add column shipping_satang int not null default 0,
  add column weight_g int,
  add column parcel text not null default '';
alter table shops add column review_note text not null default '', add column applied_at timestamptz;
grant select (shipping_extra_satang, weight_g, parcel) on listings to mkt_anon, mkt_user;

-- What each line of a cart pays for shipping. One parcel per artist: the piece that costs most to send pays its full price,
-- every other piece its "extra piece" price, or its full price when the artist set none. The page's shipping() counts the same way.
create function cart_shipping(p_buyer uuid) returns table (listing_id uuid, ship int)
language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select id, (qty * extra + case when row_number() over (partition by shop_id order by full_price desc, id) = 1 then full_price - extra else 0 end)::int
    from (select l.id, l.shop_id, i.qty, l.shipping_satang full_price, coalesce(l.shipping_extra_satang, l.shipping_satang) extra
      from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = p_buyer and l.kind <> 'digital') x
  union all
  select l.id, 0 from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = p_buyer and l.kind = 'digital'
$$;
revoke execute on function cart_shipping(uuid) from public, mkt_anon, mkt_user;
grant execute on function cart_shipping(uuid) to mkt_service;

create or replace function shop_apply(p_name text, p_bio text, p_bank text, p_account_name text, p_last4 text) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); s text;
begin
  if not exists (select 1 from people where id = u and role = 'member') then raise exception 'not_allowed'; end if;
  select status into s from shops where id = u for update;
  if s <> 'invited' then raise exception 'wrong_status'; end if;
  if length(trim(p_name)) < 2 or length(trim(p_bank)) < 2 or length(trim(p_account_name)) < 2 or p_last4 !~ '^[0-9]{4}$' then
    raise exception 'missing_fields'; end if;
  -- Anyone signed in may apply; the row starts closed and only shop_decide opens it.
  insert into shops (id, name) values (u, trim(p_name)) on conflict do nothing;
  insert into shop_private values (u, trim(p_bank), trim(p_account_name), p_last4, clock() - interval '30 days')
    on conflict (shop_id) do update set bank_name = excluded.bank_name, account_name = excluded.account_name, account_last4 = excluded.account_last4;
  update shops set name = trim(p_name), bio = trim(p_bio), status = 'in_review', review_note = '', applied_at = clock() where id = u;
  perform tell_admins('kyc.review', 'มีร้านรอตรวจ', trim(p_name));
end $$;

create or replace function shop_decide(p_shop uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  update shops set status = case when p_approve then 'approved' else 'invited' end,
    review_note = case when p_approve then '' else coalesce(trim(p_note), '') end where id = p_shop and status = 'in_review';
  if not found then raise exception 'wrong_status'; end if;
  perform tell(p_shop, 'kyc.result', case when p_approve then 'ร้านของคุณผ่านแล้ว' else 'ข้อมูลร้านยังไม่ผ่าน' end,
    case when p_approve then 'เริ่มลงผลงานขายได้เลย' else coalesce(nullif(trim(p_note), ''), 'แก้ข้อมูลแล้วส่งใหม่ได้') end);
  perform note(case when p_approve then 'shop_approve' else 'shop_return' end, p_shop::text);
end $$;

create or replace function listing_save(p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_shop(); k text := p->>'kind'; l listings; total int; ship int; extra int; grams int; v uuid;
begin
  if p_id is not null then
    select * into l from listings where id = p_id and shop_id = u and status <> 'removed' for update;
    if not found then raise exception 'not_found'; end if;
    if l.sold + l.reserved > 0 then k := l.kind; end if;
  end if;
  if k is null or k not in ('original', 'print', 'digital') or length(trim(coalesce(p->>'title', ''))) = 0 then raise exception 'missing_fields'; end if;
  if k <> 'digital' and length(trim(coalesce(p->>'size', ''))) = 0 then raise exception 'size_needed'; end if;
  if k = 'digital' and length(trim(coalesce(p->>'file_name', ''))) = 0 then raise exception 'file_needed'; end if;
  if (p->>'price_satang')::int not between 2000 and 100000000 then raise exception 'price_range'; end if;
  total := case k when 'original' then 1 when 'digital' then null else (p->>'edition_total')::int end;
  ship := case when k = 'digital' then 0 else coalesce((p->>'shipping_satang')::int, 0) end;
  -- Empty = every extra piece pays the full shipping price.
  extra := case when k <> 'digital' then nullif(p->>'shipping_extra_satang', '')::int end;
  if extra > ship then raise exception 'extra_too_high'; end if;
  grams := case when k = 'digital' then null else nullif(p->>'weight_g', '')::int end;
  if grams not between 1 and 100000 then raise exception 'weight_range'; end if;
  if total is not null and total < coalesce(l.sold + l.reserved, 0) then raise exception 'edition_too_small'; end if;
  if p_id is null then
    insert into listings (shop_id, kind, title, story, medium, size, image, file_name, ai_use, price_satang, shipping_satang, shipping_extra_satang, weight_g, parcel, edition_total, created_at)
    values (u, k, trim(p->>'title'), coalesce(p->>'story', ''), coalesce(p->>'medium', ''), coalesce(p->>'size', ''), coalesce(p->>'image', ''),
      coalesce(p->>'file_name', ''), coalesce(p->>'ai_use', 'none'), (p->>'price_satang')::int, ship, extra, grams,
      case when k = 'digital' then '' else left(trim(coalesce(p->>'parcel', '')), 60) end, total, clock()) returning id into v;
    return v;
  end if;
  update listings set kind = k, title = trim(p->>'title'), story = coalesce(p->>'story', ''), medium = coalesce(p->>'medium', ''),
    size = coalesce(p->>'size', ''), image = coalesce(nullif(p->>'image', ''), image), file_name = coalesce(p->>'file_name', ''),
    ai_use = coalesce(p->>'ai_use', 'none'), price_satang = (p->>'price_satang')::int, shipping_satang = ship, shipping_extra_satang = extra,
    weight_g = grams, parcel = case when k = 'digital' then '' else left(trim(coalesce(p->>'parcel', '')), 60) end, edition_total = total
   where id = p_id;
  return p_id;
end $$;

create or replace function checkout_start(p_request uuid, p_name text, p_phone text, p_address text) returns uuid
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); s settings; c uuid; g record; r record; o uuid; fee int; phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  select * into s from settings;
  perform 1 from people where id = u for update;
  select id into c from checkouts where buyer_id = u and request_id = p_request;
  if c is not null then return c; end if;
  if not exists (select 1 from cart_items where buyer_id = u) then raise exception 'cart_empty'; end if;
  -- Always lock in id order, so two buyers can't wait for each other.
  perform 1 from listings where id in (
    select listing_id from cart_items where buyer_id = u
    union select i.listing_id from order_items i join orders o2 on o2.id = i.order_id join checkouts k on k.id = o2.checkout_id
      where k.buyer_id = u and k.status = 'pending') order by id for update;
  for r in select id from checkouts where buyer_id = u and status = 'pending' for update loop perform checkout_drop(r.id, 'cancelled'); end loop;

  for r in select l.*, i.qty from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u loop
    if r.status <> 'active' or not exists (select 1 from shops where id = r.shop_id and status = 'approved') then raise exception 'not_for_sale'; end if;
    if on_vacation(r.shop_id) then raise exception 'shop_on_vacation'; end if;
    if r.edition_total is not null and r.edition_total - r.sold - r.reserved < r.qty then raise exception 'sold_out'; end if;
  end loop;
  if exists (select 1 from cart_items i join listings l on l.id = i.listing_id where i.buyer_id = u and l.kind <> 'digital')
     and (length(trim(coalesce(p_name, ''))) < 2 or phone !~ '^[0-9]{9,10}$' or length(trim(coalesce(p_address, ''))) < 8) then
    raise exception 'address_needed'; end if;

  insert into checkouts (buyer_id, request_id, total_satang, ship_name, ship_phone, ship_address, created_at, expires_at)
  values (u, p_request, 0, trim(coalesce(p_name, '')), phone, trim(coalesce(p_address, '')), clock(), clock() + make_interval(mins => s.reserve_minutes))
  returning id into c;
  for g in
    select l.shop_id, l.kind = 'digital' as digital, sum(l.price_satang::bigint * i.qty)::int goods, sum(f.ship)::int ship
      from cart_items i join listings l on l.id = i.listing_id join cart_shipping(u) f on f.listing_id = l.id
     where i.buyer_id = u group by 1, 2 order by 1, 2
  loop
    fee := round(g.goods::numeric * s.commission_bps / 10000)::int;
    insert into orders (checkout_id, buyer_id, shop_id, digital, goods_satang, shipping_satang, total_satang, commission_satang, net_satang, created_at)
    values (c, u, g.shop_id, g.digital, g.goods, g.ship, g.goods + g.ship, fee, g.goods + g.ship - fee, clock()) returning id into o;
    insert into order_items (order_id, listing_id, title, image, kind, qty, unit_satang, shipping_satang, weight_g, parcel)
    select o, l.id, l.title, l.image, l.kind, i.qty, l.price_satang, f.ship, l.weight_g, l.parcel
      from cart_items i join listings l on l.id = i.listing_id join cart_shipping(u) f on f.listing_id = l.id
     where i.buyer_id = u and l.shop_id = g.shop_id and (l.kind = 'digital') = g.digital;
  end loop;
  update listings l set reserved = l.reserved + i.qty from cart_items i where i.buyer_id = u and i.listing_id = l.id;
  update checkouts set total_satang = (select sum(total_satang) from orders where checkout_id = c) where id = c;
  return c;
end $$;

reset search_path;
