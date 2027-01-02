-- Likes and follows. Runs after 005_care.sql.
set search_path = mkt_preview;

create table likes (
  user_id uuid not null references people, listing_id uuid not null references listings, at timestamptz not null,
  primary key (user_id, listing_id)
);
create index on likes (listing_id);
/* shop = tell me about new works and when it opens again. artist = the person: on samecor.com this is the site's own follow. */
create table follows (
  user_id uuid not null references people, shop_id uuid not null references shops, what text not null check (what in ('shop', 'artist')), at timestamptz not null,
  primary key (user_id, shop_id, what), check (user_id <> shop_id)
);
create index on follows (shop_id, what);

insert into notice_kinds values
  ('shop.new_work', 'tips', true, false, '/market', 'งานใหม่จากร้านที่ติดตาม', '{text}', 'New from a shop you follow', '{text}'),
  ('like.price', 'tips', true, false, '/market/my/likes', 'งานที่ถูกใจลดราคา', '{text}', 'A work you like costs less now', '{text}'),
  ('follow.new', 'tips', false, false, '/market/my-store', 'มีคนติดตามใหม่', '{text}', 'New follower', '{text}');

create function like_set(p_listing uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user();
begin
  if not p_on then delete from likes where user_id = u and listing_id = p_listing; return; end if;
  if exists (select 1 from listings where id = p_listing and shop_id = u) then raise exception 'own_like'; end if;
  if not exists (select 1 from listings l join shops s on s.id = l.shop_id where l.id = p_listing and l.status = 'active' and l.for_buyer is null and s.status = 'approved') then raise exception 'not_for_sale'; end if;
  insert into likes values (u, p_listing, clock()) on conflict do nothing;
end $$;
create function follow_set(p_shop uuid, p_what text, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); n text;
begin
  if not p_on then delete from follows where user_id = u and shop_id = p_shop and what = p_what; return; end if;
  if u = p_shop then raise exception 'own_follow'; end if;
  if not exists (select 1 from shops where id = p_shop and status = 'approved') then raise exception 'not_allowed'; end if;
  insert into follows values (u, p_shop, p_what, clock()) on conflict do nothing;
  -- One word per person, however often they press.
  select name into n from people where id = u;
  if not exists (select 1 from notices where user_id = p_shop and kind = 'follow.new' and body = n) then perform tell(p_shop, 'follow.new', '', n); end if;
end $$;
/* How many, for everyone to see; who they are stays private. */
create function like_count(p_listing uuid) returns int language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select count(*)::int from likes where listing_id = p_listing $$;
create function follower_count(p_shop uuid, p_what text) returns int language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select count(*)::int from follows where shop_id = p_shop and what = p_what $$;
/* The day a work bought now leaves the artist at the latest. */
create function leaves_by() returns timestamptz language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select business_days_after(clock(), ship_business_days) from settings $$;

/* Followers hear about a new work, once a day per shop however many are added. */
create function work_new() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare f uuid; w text;
begin
  select name || ' · ' || new.title into w from shops where id = new.shop_id;
  for f in select user_id from follows where shop_id = new.shop_id and what = 'shop' and not exists (select 1 from notices n join listings l on n.path = '/market/work/' || l.id
      where n.user_id = follows.user_id and n.kind = 'shop.new_work' and l.shop_id = new.shop_id and n.at > clock() - interval '1 day') loop
    perform tell(f, 'shop.new_work', '', w);
    update notices set path = '/market/work/' || new.id where id = (select max(id) from notices where user_id = f and kind = 'shop.new_work');
  end loop;
  return null;
end $$;
create trigger work_new after insert on listings for each row when (new.status = 'active' and new.for_buyer is null) execute function work_new();
create function price_less() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare f uuid;
begin
  for f in select user_id from likes where listing_id = new.id and not exists (select 1 from notices n where n.user_id = likes.user_id and n.kind = 'like.price' and n.path = '/market/work/' || new.id and n.at > clock() - interval '1 day') loop
    perform tell(f, 'like.price', '', new.title || ' ' || thb(old.price_satang) || ' → ' || thb(new.price_satang));
    update notices set path = '/market/work/' || new.id where id = (select max(id) from notices where user_id = f and kind = 'like.price');
  end loop;
  return null;
end $$;
create trigger price_less after update of price_satang on listings for each row when (new.price_satang < old.price_satang and new.status = 'active' and new.for_buyer is null) execute function price_less();

create or replace function shop_opened(p_shop uuid) returns void language sql security definer set search_path = mkt_preview, pg_temp as $$
  select tell(x.id, 'shop.open', '', s.name) from shops s, (
    select i.buyer_id id from cart_items i join listings l on l.id = i.listing_id where l.shop_id = p_shop
    union select user_id from follows where shop_id = p_shop and what = 'shop') x where s.id = p_shop
$$;
update notice_kinds set body = '{text} กลับมาขายแล้ว', body_en = '{text} is selling again', path = '/market' where kind = 'shop.open';

create or replace function reset_all() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  truncate settings, people, shops, shop_private, vacations, listings, cart_items, checkouts, orders, order_items, certificates, disputes, refunds,
    payouts, reviews, ledger, provider_events, notices, audit, documents, doc_counters, slips, messages, kyc, notice_prefs, chat_reports, likes, follows restart identity;
  -- What was sent today still counts towards today's limit.
  delete from outbox where sent_at is null or sent_at < now() - interval '1 day';
  update outbox set key = 'old:' || id where key not like 'old:%';
  alter sequence order_no restart;
  insert into settings default values;
end $$;

-- ---------------------------------------------------------------- who may do what
do $$ declare t text; f regprocedure; begin
  foreach t in array array['likes', 'follows'] loop
    execute format('alter table mkt_preview.%I enable row level security', t);
    execute format('revoke all on mkt_preview.%I from public, mkt_anon, mkt_user', t);
    execute format('grant select, insert, update, delete on mkt_preview.%I to mkt_service', t);
    execute format('create policy s on mkt_preview.%I to mkt_service using (true) with check (true)', t);
    execute format('create policy r on mkt_preview.%I for select using (user_id = uid())', t);
    execute format('grant select on mkt_preview.%I to mkt_anon, mkt_user', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace
    and p.proname in ('like_set', 'follow_set', 'like_count', 'follower_count', 'leaves_by', 'work_new', 'price_less') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function like_set(uuid, boolean), follow_set(uuid, text, boolean) to mkt_user;
grant execute on function like_count(uuid), follower_count(uuid, text), leaves_by() to mkt_anon, mkt_user;
reset search_path;
