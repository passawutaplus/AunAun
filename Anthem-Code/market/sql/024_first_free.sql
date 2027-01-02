-- What a sale costs. The artist: nothing on a shop's first ฿100,000 of works in the 365 days after its first sale, then a share that grows by the year:
-- 3 % in 2027, 5 % in 2028, 7 % in 2029, 10 % from 2030. The buyer: nothing by PromptPay (we pay it), the whole card fee by card.
-- After 023_shop_front.sql. Everything here is the preview (schema mkt_preview); nothing of samecor.com is touched.
-- The numbers are data: settings.free_satang, settings.free_days (null = it never ends) and a row of fee_rates for each change. An order keeps the fee it was made with.
set search_path = mkt_preview;
alter table settings add column free_satang int not null default 10000000 check (free_satang >= 0), add column free_days int default 365 check (free_days > 0);
create table fee_rates (from_at timestamptz primary key, bps int not null check (bps between 0 and 10000));
insert into fee_rates values ('-infinity', 300), ('2028-01-01 00:00+07', 500), ('2029-01-01 00:00+07', 700), ('2030-01-01 00:00+07', 1000);
alter table fee_rates enable row level security;
revoke all on fee_rates from public, mkt_anon, mkt_user;
grant select, insert, update, delete on fee_rates to mkt_service;
create policy s on fee_rates to mkt_service using (true) with check (true);

/* The rate today, for what is not free. */
create function fee_bps() returns int language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select bps from fee_rates where from_at <= clock() order by from_at desc limit 1 $$;
/* The days count from the first sale that was paid for and not refunded. Nothing sold yet: null, and nothing runs out. */
create function free_until(p_shop uuid) returns timestamptz language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select min(o.paid_at) + make_interval(days => (select free_days from settings)) from orders o where o.shop_id = p_shop and o.money in ('held', 'released') $$;
/* What is left of a shop's free part. It counts works that were paid for and not refunded, and the other orders of the cart being paid. */
create function free_left(p_shop uuid, p_checkout uuid default null) returns int language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select case when free_until(p_shop) <= clock() then 0 else greatest(s.free_satang - coalesce((select sum(o.goods_satang) from orders o where o.shop_id = p_shop and (o.money in ('held', 'released') or o.checkout_id = p_checkout)), 0), 0)::int end from settings s $$;
create function fee_for(p_shop uuid, p_checkout uuid, p_goods int) returns int language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select round(greatest(p_goods - free_left(p_shop, p_checkout), 0)::numeric * fee_bps() / 10000)::int $$;
/* For the pages: the rule, and where the shop that asks stands. */
create function fee_now() returns table (free int, days int, free_left int, until timestamptz, bps int, later jsonb) language sql stable security definer set search_path = mkt_preview, pg_temp as
$$ select s.free_satang, s.free_days, free_left(uid()), free_until(uid()), fee_bps(), coalesce((select jsonb_agg(jsonb_build_object('at', r.from_at, 'bps', r.bps) order by r.from_at) from fee_rates r where r.from_at > clock()), '[]') from settings s $$;

-- 30 and 7 days before the end, once each, while there is still something free.
insert into notice_kinds (kind, topic, push, mail, path, title, body, title_en, body_en) values
  ('fee.soon', 'money', true, true, '/market/my-store/wallet', 'เหลือ {text} วันที่ขายได้โดยไม่มีค่าธรรมเนียม', 'ชวนคนมาดูงานของคุณก่อนหมดช่วงฟรี', '{text} days left to sell without a fee', 'A good time to show people your works');
create function fee_tick() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record;
begin
  for r in select h.id, d.n from shops h cross join lateral (select free_until(h.id) as till) u cross join lateral (select case when u.till <= clock() + interval '7 days' then 7 else 30 end as n) d
    where h.status = 'approved' and u.till > clock() and u.till <= clock() + interval '30 days' and free_left(h.id) > 0
      and not exists (select 1 from notices x where x.user_id = h.id and x.kind = 'fee.soon' and x.at >= u.till - make_interval(days => d.n)) loop
    perform tell(r.id, 'fee.soon', '', r.n::text);
  end loop;
end $$;

create function patch(f regprocedure, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f);
begin
  if position(was in d) = 0 then raise exception 'not the version this file expects: %', f; end if;
  execute replace(d, was, now_);
end $$;
select patch('checkout_start(uuid, text, text, text, integer)', 'fee := round(g.goods::numeric * s.commission_bps / 10000)::int;', 'fee := fee_for(g.shop_id, c, g.goods);');
-- No paper about a fee of nothing.
select patch('on_order_money()', 'elsif old.money = ''held'' and new.money = ''released'' then', 'elsif old.money = ''held'' and new.money = ''released'' and new.commission_satang > 0 then');
-- By card the buyer pays all of it. In both places: the cart, and the payment popup.
select patch('bill_quote(integer, integer, text, text)', 'if p_method = ''card'' then', 'if p_method = ''card'' then help := 0;');
select patch('checkout_prices(uuid)', 'method := ''card'';', 'method := ''card''; help := 0;');
select patch('tick()', 'perform part_tick();', E'perform fee_tick();\n  perform part_tick();');
drop function patch(regprocedure, text, text);

revoke execute on function fee_tick(), fee_bps(), free_until(uuid), free_left(uuid, uuid), fee_for(uuid, uuid, int), fee_now() from public, mkt_anon, mkt_user;
grant execute on function fee_tick(), fee_bps(), free_until(uuid), free_left(uuid, uuid), fee_for(uuid, uuid, int), fee_now() to mkt_service;
grant execute on function fee_now() to mkt_anon, mkt_user;
reset search_path;
