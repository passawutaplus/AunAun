-- What twenty test users missed: answers to reviews, a receipt in the name you need, an end to a return that never comes. After 013.
set search_path = mkt_preview;
create function patch(p_fn regprocedure, p_was text, p_now text) returns void language plpgsql set search_path = mkt_preview, pg_temp as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_was in d) = 0 then raise exception 'patch: % has no "%"', p_fn, p_was; end if;
  execute replace(d, p_was, p_now);
end $$;

-- ---------------------------------------------------------------- reviews: the artist answers, our team may hide one
alter table reviews add column reply text not null default '' check (length(reply) <= 500), add column reply_at timestamptz, add column edited_at timestamptz,
  add column hidden boolean not null default false;
-- Only the artist who wrote it and our team read these.
create table review_reports (order_item_id uuid primary key references reviews (order_item_id) on delete cascade, why text not null check (length(why) between 3 and 300), at timestamptz not null, closed_at timestamptz);
insert into notice_kinds (kind, topic, push, mail, path, title, body, title_en, body_en) values
  ('review.reply', 'orders', true, false, '', 'ศิลปินตอบรีวิวของคุณ', '{text}', 'The artist answered your review', '{text}'),
  ('review.edited', 'orders', true, false, '', 'ลูกค้าแก้รีวิว', '{text}', 'A review was changed', '{text}'),
  ('review.reported', 'orders', true, false, '/market/admin', 'ศิลปินแจ้งรีวิว', '{text}', 'An artist reported a review', '{text}');
create function review_edited() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  new.edited_at := clock();
  perform tell(l.shop_id, 'review.edited', '', '★ ' || to_char(new.stars, 'FM9.0') || ' ' || l.title || case when new.body <> '' then ': ' || left(new.body, 100) else '' end, i.order_id)
    from listings l, order_items i where l.id = new.listing_id and i.id = new.order_item_id;
  return new;
end $$;
create trigger edited before update on reviews for each row when ((new.stars_work, new.stars_ship, new.stars_shop, new.body) is distinct from (old.stars_work, old.stars_ship, old.stars_shop, old.body)) execute function review_edited();
/* One answer under a review. Empty takes it away. */
create function review_reply(p_item uuid, p_text text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); t text := left(trim(coalesce(p_text, '')), 500); r record;
begin
  update reviews v set reply = t, reply_at = case when t = '' then null else clock() end from listings l
    where v.order_item_id = p_item and l.id = v.listing_id and l.shop_id = u and v.reply <> t returning v.buyer_id into r;
  if not found then raise exception 'not_found'; end if;
  if t <> '' then perform tell(r.buyer_id, 'review.reply', '', left(t, 120), (select order_id from order_items where id = p_item)); end if;
end $$;
create function review_report(p_item uuid, p_why text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); t text := left(trim(coalesce(p_why, '')), 300);
begin
  if length(t) < 3 then raise exception 'reason_needed'; end if;
  insert into review_reports select v.order_item_id, t, clock() from reviews v join listings l on l.id = v.listing_id where v.order_item_id = p_item and l.shop_id = u and not v.hidden
    on conflict (order_item_id) do nothing;
  if not found then raise exception 'not_found'; end if;
  perform tell_admins('review.reported', '', t, (select order_id from order_items where id = p_item));
end $$;
create function review_judge(p_item uuid, p_hide boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  update review_reports set closed_at = clock() where order_item_id = p_item and closed_at is null;
  if not found then raise exception 'not_found'; end if;
  update reviews set hidden = p_hide where order_item_id = p_item;
  perform note(case when p_hide then 'review_hide' else 'review_keep' end, p_item::text);
end $$;

-- ---------------------------------------------------------------- a receipt a school or a company accepts
create table receipt_to (
  user_id uuid primary key references people,
  name text not null check (length(name) between 2 and 160),
  address text not null default '' check (length(address) <= 300),
  tax_id text not null default '' check (tax_id ~ '^([0-9]{13})?$')
);
create function receipt_words(p_user uuid) returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce((select jsonb_build_object('to', name, 'to_address', address, 'to_tax_id', tax_id) from receipt_to where user_id = p_user), jsonb_build_object('to', (select name from people where id = p_user))) $$;
/* The name for receipts from now on. */
create function receipt_to_save(p_name text, p_address text, p_tax_id text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); n text := trim(coalesce(p_name, '')); x text := regexp_replace(coalesce(p_tax_id, ''), '[\s-]', '', 'g');
begin
  if n = '' then delete from receipt_to where user_id = u; return; end if;
  if length(n) < 2 or length(n) > 160 or length(coalesce(p_address, '')) > 300 then raise exception 'missing_fields'; end if;
  if x !~ '^([0-9]{13})?$' then raise exception 'tax_id_wrong'; end if;
  insert into receipt_to values (u, n, trim(coalesce(p_address, '')), x) on conflict (user_id) do update set name = excluded.name, address = excluded.address, tax_id = excluded.tax_id;
end $$;
/* Put that name on a receipt that is already there: once, amounts untouched. */
create function receipt_rename(p_doc uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user();
begin
  if not exists (select 1 from receipt_to where user_id = u) then raise exception 'missing_fields'; end if;
  update documents set data = data || receipt_words(u) || jsonb_build_object('was', data->>'to', 'renamed_at', clock()) where id = p_doc and user_id = u and kind = 'receipt' and not data ? 'renamed_at';
  if not found then raise exception 'receipt_fixed'; end if;
end $$;
select patch('doc_issue(text, uuid, uuid, uuid, integer, jsonb)', ', clock()) returning id into d;', ' || case when p_kind in (''receipt'', ''refund'') then receipt_words(p_user) else ''{}'' end, clock()) returning id into d;');
-- A refund note names what was refunded, not everything in the order.
create function refund_works(o orders) returns text language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select string_agg(i.title || case when coalesce(x.qty, i.qty) > 1 then ' × ' || coalesce(x.qty, i.qty) else '' end, ', ' order by i.title) from order_items i
    left join disputes q on q.order_id = i.order_id and o.money <> 'refunded' left join lateral jsonb_to_recordset(q.pieces) x(id uuid, qty int) on x.id = i.id
   where i.order_id = o.id and (o.money = 'refunded' or x.id is not null) $$;
create function refund_lines(o orders, p_total int) returns jsonb language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce((select jsonb_build_array(jsonb_build_array('Works', part_satang - part_ship_satang), jsonb_build_array('Shipping', part_ship_satang)) from disputes where order_id = o.id and o.money <> 'refunded' and part_ship_satang > 0),
    jsonb_build_array(jsonb_build_array(case when o.money = 'refunded' then 'Everything paid for ' else 'Part of ' end || o.no, p_total))) $$;
select patch('on_refund()', '(select string_agg(title || case when qty > 1 then '' × '' || qty else '''' end, '', '' order by title) from order_items where order_id = o.id)', 'refund_works(o)');
select patch('on_refund()', 'jsonb_build_array(jsonb_build_array(case when o.money = ''refunded'' then ''Everything paid for '' else ''Part of '' end || o.no, new.amount_satang))', 'refund_lines(o, new.amount_satang)');

-- Money that has left, not money that is promised.
select patch('report(date, date)', 'from refunds where bkk(created_at) between p_from and p_to) cash', 'from refunds where status = ''sent'' and bkk(sent_at) between p_from and p_to) cash');

-- ---------------------------------------------------------------- a return that never comes: ten days, then our team
select patch('return_ask(uuid, text)', 'answer_until = case when part_state = '''' then null else clock() + interval ''10 days'' end,', 'answer_until = clock() + interval ''10 days'',');
insert into notice_kinds (kind, topic, push, mail, path, title, body, title_en, body_en) values
  ('return.asked:team', 'orders', true, true, '', 'ทีมงานตัดสินแล้ว: ส่งของคืนก่อน', '{no} {why} ส่งแล้วใส่เลขพัสดุภายใน {reply}', 'Our team decided: send it back first', '{no}. {why} Send it and add the tracking number by {reply}'),
  ('part.return:team', 'orders', true, true, '', 'ทีมงานตัดสินแล้ว: ลูกค้าส่งของคืน', '{no} {why} ได้ของคืนแล้วกดยืนยัน ลูกค้าจึงได้เงินคืน {total}', 'Our team decided: the buyer sends it back', '{no}. {why} Once you confirm it is back, they get {total}'),
  ('return.soon', 'orders', true, true, '', 'อย่าลืมส่งของคืน', '{no} ส่งแล้วใส่เลขพัสดุภายใน {reply} เลยแล้วทีมงานตัดสินให้', 'Don''t forget to send it back', '{no}. Send it and add the tracking number by {reply}. After that our team decides'),
  ('return.late', 'orders', true, true, '', 'เลยกำหนดส่งคืน ทีมงานตัดสินให้', '{no} ยังไม่มีเลขพัสดุส่งคืน เราสรุปภายใน {decide}', 'The return is overdue. Our team decides', '{no}. No return tracking number yet. We decide by {decide}');
select patch('tell(uuid, text, text, text, uuid)', 'when ''return.asked'' then (select case when part_state = ''back'' and answer_until is not null then ''part'' end', 'when ''part.return'' then (select case when note <> '''' then ''team'' end from disputes where order_id = p_order)
    when ''return.asked'' then (select case when note <> '''' then ''team'' when answer_until is not null then ''part'' end');
select patch('tell(uuid, text, text, text, uuid)', '''back'', (select thb(part_satang) from disputes where order_id = o.id)', '''back'', (select thb(part_satang) from disputes where order_id = o.id), ''why'', (select note from disputes where order_id = o.id)');
create function return_tick() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record;
begin
  perform tell_once(o.buyer_id, 'return.soon', o.id) from disputes d join orders o on o.id = d.order_id where d.outcome = '' and d.return_state = 'asked' and d.answer_until <= clock() + interval '3 days' and d.answer_until > clock();
  for r in update disputes set return_state = '', answer_until = null, team_at = clock(), asked_back = true, shop_reply = case when shop_reply = '' then '(SAMECOR) ศิลปินขอของคืน แต่ไม่มีการส่งคืนใน 10 วัน · The artist asked for it back, nothing was sent within 10 days' else shop_reply end
      where outcome = '' and part_state = '' and return_state = 'asked' and answer_until <= clock() returning id, order_id loop
    perform tell(o.buyer_id, 'return.late', '', '', o.id), tell(o.shop_id, 'return.late', '', '', o.id) from orders o where o.id = r.order_id;
    perform tell_admins('return.late', '', '', r.order_id);
    perform queue('dispute:' || r.id || ':late', 'line', 'dispute', jsonb_build_object('id', r.order_id));
  end loop;
end $$;
select patch('tick()', 'perform part_tick();', 'perform part_tick();
  perform return_tick();');
drop function patch(regprocedure, text, text);

do $$ declare d text := pg_get_functiondef('mkt_preview.reset_all()'::regprocedure);
begin
  if position(', review_media restart' in d) = 0 then raise exception 'reset_all is not the one from 013'; end if;
  execute replace(d, ', review_media restart', ', review_media, review_reports, receipt_to restart');
end $$;
alter table review_reports enable row level security;
revoke all on review_reports from public, mkt_anon, mkt_user;
grant select, insert, update, delete on review_reports to mkt_service;
grant select on review_reports to mkt_user;
create policy s on review_reports to mkt_service using (true) with check (true);
create policy r on review_reports for select using (is_admin() or exists (select 1 from reviews v join listings l on l.id = v.listing_id where v.order_item_id = review_reports.order_item_id and l.shop_id = uid()));
grant select (number_order, number_look) on listings to mkt_anon, mkt_user;
alter table receipt_to enable row level security;
revoke all on receipt_to from public, mkt_anon, mkt_user;
grant select, insert, update, delete on receipt_to to mkt_service;
grant select on receipt_to to mkt_user;
create policy s on receipt_to to mkt_service using (true) with check (true);
create policy r on receipt_to for select using (user_id = uid());
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('review_edited', 'review_reply', 'review_report', 'review_judge', 'receipt_words', 'receipt_to_save', 'receipt_rename', 'refund_works', 'refund_lines', 'return_tick', 'order_steps') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function review_reply(uuid, text), review_report(uuid, text), review_judge(uuid, boolean), receipt_to_save(text, text, text), receipt_rename(uuid) to mkt_user;
reset search_path;
