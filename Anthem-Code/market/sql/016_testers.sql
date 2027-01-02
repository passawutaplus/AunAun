-- Testers: people who come in by the tester link. Their own made-up buyer and artist, and nothing of theirs reaches our LINE or a mailbox. After 015.
set search_path = mkt_preview;

alter table people add column tester boolean not null default false;

/* Is this message about something a tester did, or for a tester? */
create function of_tester(p_kind text, p_id text) returns boolean language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select exists (select 1 from people where tester and id in (
    select user_id from notices where p_kind = 'notice' and id::text = p_id
    union select unnest(array[o.buyer_id, o.shop_id]) from notices n join orders o on o.id = n.order_id where p_kind = 'notice' and n.id::text = p_id
    union select user_id from documents where p_kind = 'document' and id::text = p_id
    union select unnest(array[o.buyer_id, o.shop_id]) from documents d join orders o on o.id = d.order_id where p_kind = 'document' and d.id::text = p_id
    union select shop_id from payouts where p_kind = 'payout' and id::text = p_id
    union select unnest(array[o.buyer_id, o.shop_id]) from refunds f join orders o on o.id = f.order_id where p_kind = 'refund' and f.id::text = p_id
    union select unnest(array[buyer_id, shop_id]) from orders where p_kind = 'dispute' and id::text = p_id
    union select id from people where p_kind = 'shop' and id::text = p_id))
$$;
create or replace function queue(p_key text, p_channel text, p_kind text, p_data jsonb) returns void
language sql security definer set search_path = mkt_preview, pg_temp as
$$ insert into outbox (key, channel, kind, data) select p_key, p_channel, p_kind, p_data where not of_tester(p_kind, p_data->>'id') on conflict (key) do nothing $$;

/* A buyer and an artist for one tester. The server fills the shop; at most 200 testers between two clean-ups. */
create function tester_add(p_name text) returns jsonb language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare b uuid := gen_random_uuid(); a uuid := gen_random_uuid(); n int; name_ text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if length(name_) not between 2 and 30 or lower(name_) like '%samecor%' then raise exception 'tester_name'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_preview.testers'));
  select count(*) / 2 + 1 into n from people where tester;
  if n > 200 then raise exception 'testers_full'; end if;
  insert into people (id, name, handle, role, tester) values (b, name_, 'tester' || n, 'member', true), (a, name_ || ' Studio ' || n, 'tester' || n || 'studio', 'member', true);
  return jsonb_build_object('name', name_, 'buyer', b, 'artist', a, 'shop', name_ || ' Studio ' || n);
end $$;

revoke execute on function of_tester(text, text), queue(text, text, text, jsonb), tester_add(text) from public, mkt_anon, mkt_user;
grant execute on function of_tester(text, text), queue(text, text, text, jsonb), tester_add(text) to mkt_service;
reset search_path;
