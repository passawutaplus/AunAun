-- Buyers and artists write to each other, and shops point to the artist's SAMECOR profile and posts. Runs after 003_shops_shipping.sql.
set search_path = mkt_preview;

-- The post on samecor.com this listing sells (projects.id there), and the artist's @handle. Plain text: the preview shares no keys with the main site.
alter table listings add column post text not null default '' check (post = '' or post ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$');
alter table shops add column profile text not null default '' check (profile = '' or profile ~ '^[A-Za-z0-9_.-]{2,40}$');
create index on listings (post) where post <> '';
grant select (post) on listings to mkt_anon, mkt_user;

create function listing_post(p_id uuid, p_post text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update listings set post = lower(trim(coalesce(p_post, ''))) where id = p_id and shop_id = need_shop() and status <> 'removed';
  if not found then raise exception 'not_found'; end if;
exception when check_violation then raise exception 'post_link';
end $$;

create function shop_profile(p_handle text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update shops set profile = ltrim(trim(coalesce(p_handle, '')), '@') where id = need_shop();
exception when check_violation then raise exception 'profile_handle';
end $$;

-- One conversation per buyer and shop. listing_id = the work somebody asked about.
create table messages (
  id bigint generated always as identity primary key,
  buyer_id uuid not null references people,
  shop_id uuid not null references shops,
  sender uuid not null references people,
  body text not null check (length(body) between 1 and 1000),
  listing_id uuid references listings,
  read boolean not null default false,
  at timestamptz not null,
  check (buyer_id <> shop_id and sender in (buyer_id, shop_id))
);
create index on messages (buyer_id, shop_id, id);
create index on messages (shop_id, id);
alter table notices add column from_id uuid references people;

create function message_send(p_buyer uuid, p_shop uuid, p_body text, p_listing uuid default null) returns void
language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); other uuid; b text := trim(coalesce(p_body, ''));
begin
  if u = p_buyer and u <> p_shop then
    other := p_shop;
    if not exists (select 1 from shops where id = p_shop and status in ('approved', 'suspended')) then raise exception 'not_found'; end if;
  elsif u = p_shop and u <> p_buyer then
    other := p_buyer;
    -- A shop answers and writes about orders; it can't write to strangers.
    if not exists (select 1 from messages where buyer_id = p_buyer and shop_id = u and sender = p_buyer)
       and not exists (select 1 from orders where buyer_id = p_buyer and shop_id = u and paid_at is not null) then raise exception 'not_allowed'; end if;
  else raise exception 'not_allowed';
  end if;
  if b = '' then raise exception 'message_empty'; end if;
  if length(b) > 1000 then raise exception 'message_long'; end if;
  if (select count(*) from messages where sender = u and at > clock() - interval '1 minute') >= 20 then raise exception 'slow_down'; end if;
  if p_listing is not null and not exists (select 1 from listings where id = p_listing and shop_id = p_shop) then raise exception 'not_found'; end if;
  insert into messages (buyer_id, shop_id, sender, body, listing_id, at) values (p_buyer, p_shop, u, b, p_listing, clock());
  -- One unread notice per conversation, not one per message.
  delete from notices where user_id = other and from_id = u and kind in ('chat.shop', 'chat.buyer') and not read;
  insert into notices (user_id, kind, title, body, from_id, at)
  values (other, case when other = p_shop then 'chat.shop' else 'chat.buyer' end,
    'ข้อความจาก ' || case when u = p_shop then (select name from shops where id = u) else (select name from people where id = u) end, left(b, 120), u, clock());
end $$;

create function messages_read(p_buyer uuid, p_shop uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user();
begin
  if u not in (p_buyer, p_shop) then raise exception 'not_allowed'; end if;
  update messages set read = true where buyer_id = p_buyer and shop_id = p_shop and sender <> u and not read;
  update notices set read = true where user_id = u and from_id = case when u = p_shop then p_buyer else p_shop end
    and kind = case when u = p_shop then 'chat.shop' else 'chat.buyer' end and not read;
end $$;

-- As in 002, and the conversations.
create or replace function reset_all() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  truncate settings, people, shops, shop_private, vacations, listings, cart_items, checkouts, orders, order_items, certificates, disputes, refunds,
    payouts, reviews, ledger, provider_events, notices, audit, documents, doc_counters, slips, messages restart identity;
  -- What was sent today still counts towards today's limit.
  delete from outbox where sent_at is null or sent_at < now() - interval '1 day';
  update outbox set key = 'old:' || id where key not like 'old:%';
  alter sequence order_no restart;
  insert into settings default values;
end $$;

alter table messages enable row level security;
revoke all on messages from public, mkt_anon, mkt_user;
grant select, insert, update, delete on messages to mkt_service;
grant select on messages to mkt_user;
create policy s on messages to mkt_service using (true) with check (true);
-- Our team reads a conversation only when one of its orders was reported as a problem.
create policy r on messages for select using (uid() in (buyer_id, shop_id)
  or (is_admin() and exists (select 1 from orders o join disputes d on d.order_id = o.id where o.buyer_id = messages.buyer_id and o.shop_id = messages.shop_id)));
revoke execute on function listing_post(uuid, text), shop_profile(text), message_send(uuid, uuid, text, uuid), messages_read(uuid, uuid) from public, mkt_anon;
grant execute on function listing_post(uuid, text), shop_profile(text), message_send(uuid, uuid, text, uuid), messages_read(uuid, uuid) to mkt_user, mkt_service;

reset search_path;
