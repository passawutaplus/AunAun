-- A refund for part of an order: a work came damaged and the buyer keeps it, or some pieces were missing. Runs after 007_translate.sql.
-- Anything else (wrong work, wrong size or paper) goes the old way: send it back, all of the money back.
set search_path = mkt_preview;

alter table disputes drop constraint disputes_reason_check, drop constraint disputes_outcome_check,
  add constraint disputes_reason_check check (reason in ('not_arrived', 'damaged', 'not_as_described', 'changed_mind', 'file_problem', 'missing')),
  add constraint disputes_outcome_check check (outcome in ('', 'refund_returned', 'refund_kept', 'release', 'part')),
  -- asked: the artist answers. offered: the buyer answers a lower amount. resent: the missing piece is on its way. back: the work goes back. team: we decide.
  add column part_state text not null default '' check (part_state in ('', 'asked', 'offered', 'resent', 'back', 'team', 'done')),
  add column pieces jsonb not null default '[]',        -- [{id: order item, qty}]
  add column part_level int check (part_level in (10, 30, 50)),   -- what the buyer chose
  add column offer_level int check (offer_level in (10, 30, 50)), -- what the artist made of it
  add column offer_why text not null default '',
  add column paid_level int check (paid_level in (10, 30, 50)),   -- what our team decided
  add column asked_satang int not null default 0,       -- what the buyer asked for at first
  add column asked_back boolean not null default false, -- the artist wanted the work back before our team took over
  add column part_satang int not null default 0,        -- the amount on the table now
  add column part_ship_satang int not null default 0,   -- of that, shipping
  add column part_auto boolean not null default false,  -- no answer = refunded by itself
  add column part_carrier text not null default '',
  add column part_tracking text not null default '',
  add column answer_until timestamptz,
  add column team_at timestamptz;
-- An order's amounts are what is left of it; these say what was given back.
alter table orders add column back_satang int not null default 0, add column back_ship_satang int not null default 0;
-- A copy that never came back: its number is not given to the next buyer.
alter table certificates add column gone boolean not null default false;
-- What the first piece and each further one cost to send on the day it was bought, whatever the artist charges later.
alter table order_items add column ship_one int, add column ship_more int;
create function item_ship() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  select shipping_satang, coalesce(shipping_extra_satang, shipping_satang) into new.ship_one, new.ship_more from listings where id = new.listing_id;
  return new;
end $$;
create trigger item_ship before insert on order_items for each row execute function item_ship();
update order_items i set ship_one = l.shipping_satang, ship_more = coalesce(l.shipping_extra_satang, l.shipping_satang) from listings l where l.id = i.listing_id;
-- When the artist sent a file that should work. Empty again when the buyer says it doesn't.
alter table disputes add column file_at timestamptz;

insert into notice_kinds values
  ('part.sent', 'orders', true, false, '', 'ขอเงินคืน {back} แล้ว', '{no} เงินถูกพักไว้ ศิลปินตอบภายใน {reply}', 'You asked for {back} back', '{no}. The money is on hold. The artist answers by {reply}'),
  ('part.offer', 'money', true, true, '', 'ศิลปินเสนอคืน {back}', '{no} รับ ส่งคืน หรือให้ทีมงานตัดสิน ถ้าไม่ตอบภายใน {reply} ระบบคืนยอดนี้ให้', 'The artist offers {back}', '{no}. Take it, send the work back, or let our team decide. No answer by {reply} means you get this amount'),
  ('part.offer_wait', 'money', true, true, '', 'พรุ่งนี้ครบกำหนดตอบ', '{no} ศิลปินเสนอคืน {back} ถ้าไม่ตอบภายใน {reply} ระบบคืนยอดนี้ให้', 'Answer by tomorrow', '{no}. The artist offers {back}. No answer by {reply} means you get this amount'),
  ('part.resent', 'orders', true, true, '', 'ชิ้นที่ขาดกำลังมา', '{no} {text} ได้แล้วกดบอกเรา', 'The missing piece is on its way', '{no} {text} Tell us when you have it'),
  ('part.resent_ask', 'orders', true, true, '', 'ได้ชิ้นที่ขาดหรือยัง', '{no} ยังไม่ได้ ให้กดในออเดอร์ภายใน {reply} ถ้าไม่กด เราถือว่าได้แล้ว', 'Do you have the missing piece?', '{no}. Not there? Say so in the order by {reply}, or we take it that you have it'),
  ('part.asked', 'orders', true, true, '', 'ลูกค้าขอเงินคืน {back}', '{works} · {no} ดูรูปแล้วตอบภายใน {reply} ถ้าไม่ตอบ ระบบคืนให้ลูกค้าเอง', 'A buyer asks for {back} back', '{works} · {no}. See the photos and answer by {reply}, or it is refunded by itself'),
  ('part.asked:team', 'orders', true, true, '', 'ลูกค้าขอเงินคืน {back}', '{works} · {no} ดูรูปแล้วตอบภายใน {reply} ถ้าไม่ตอบ ทีมงานตัดสินให้', 'A buyer asks for {back} back', '{works} · {no}. See the photos and answer by {reply}, or our team decides without you'),
  ('part.wait', 'orders', true, true, '', 'ลูกค้ารอคำตอบเรื่องเงินคืน', '{no} ขอคืน {back} ตอบภายใน {reply}', 'The buyer waits for your answer', '{no}. They ask for {back}. Answer by {reply}'),
  ('part.last', 'orders', true, true, '', 'พรุ่งนี้ครบกำหนดตอบ', '{no} ลูกค้าขอคืน {back} ตอบภายใน {reply}', 'Answer by tomorrow', '{no}. The buyer asks for {back}. Answer by {reply}'),
  ('part.address', 'orders', true, true, '', 'ลูกค้าขอส่งคืน ใส่ที่อยู่ของคุณ', '{no} ใส่ที่อยู่รับคืนภายใน {reply}', 'The buyer sends it back. Add your address', '{no}. Tell them where to send it by {reply}'),
  ('part.return', 'orders', true, true, '', 'ลูกค้าเลือกส่งคืน', '{no} เราให้ที่อยู่ของคุณแล้ว ได้ของคืนและกดยืนยัน ลูกค้าจึงได้เงินคืน {total}', 'The buyer sends it back', '{no}. They have your address. Once you confirm it is back, they get {total}'),
  ('return.asked:part', 'orders', true, true, '', 'ส่งของคืนได้เลย', '{no} ส่งแล้วใส่เลขพัสดุภายใน {reply} ถ้าไม่ส่ง ทีมงานตัดสินให้', 'You can send it back', '{no}. Send it and add the tracking number by {reply}, or our team decides'),
  ('part.team', 'orders', true, true, '', 'ทีมงานกำลังตัดสิน', '{no} เราดูรูปของทั้งสองฝ่าย แล้วสรุปภายใน {decide}', 'Our team is deciding', '{no}. We look at both sides'' photos and decide by {decide}'),
  ('dispute.result:buyer:part', 'money', true, false, '', 'ตกลงคืน {back}', '{no} งานเป็นของคุณ ใบรับรองใช้ได้แล้ว', 'You get {back} back', '{no}. The work stays with you and its certificate is valid'),
  ('dispute.result:buyer:part_missing', 'money', true, false, '', 'ตกลงคืน {back}', '{no} ชิ้นที่ได้แล้วเป็นของคุณ ใบรับรองของชิ้นที่ขาดยกเลิกแล้ว', 'You get {back} back', '{no}. What came is yours. The certificate of the missing piece is void'),
  ('dispute.result:shop:part', 'money', true, true, '', 'คืนลูกค้า {back}', '{no} คุณได้รับ {net}', '{back} goes back to the buyer', '{no}. You get {net}');

/* Change a few words inside a function from an earlier file. Stops when they aren't there. */
create function patch(p_fn regprocedure, p_was text, p_now text) returns void language plpgsql set search_path = mkt_preview, pg_temp as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_was in d) = 0 then raise exception 'patch: % has no "%"', p_fn, p_was; end if;
  execute replace(d, p_was, p_now);
end $$;
select patch('tell(uuid, text, text, text, uuid)', '''total'', thb(o.total_satang)',
  '''total'', thb(case when p_kind like ''refund.%'' or p_kind = ''security.refund'' then coalesce((select amount_satang from refunds where order_id = o.id), o.total_satang) else o.total_satang end),
      ''back'', (select thb(part_satang) from disputes where order_id = o.id)');
select patch('tell(uuid, text, text, text, uuid)', '(''decide'', (select business_days_after(opened_at, 5)',
  '(''reply'', (select answer_until from disputes where order_id = o.id)), (''decide'', (select business_days_after(coalesce(team_at, opened_at), 5)');
select patch('tell(uuid, text, text, text, uuid)', 'when ''order.new'' then', 'when ''part.asked'' then (select case when not part_auto then ''team'' end from disputes where order_id = p_order)
    when ''order.new'' then');
select patch('tell(uuid, text, text, text, uuid)', 'like ''refund%'' then ''refund'' else outcome end', 'like ''refund%'' then ''refund'' when side = ''buyer'' and outcome = ''part'' and reason = ''missing'' then ''part_missing'' else outcome end');
select patch('tell(uuid, text, text, text, uuid)', 'when ''wallet.in'' then', 'when ''return.asked'' then (select case when part_state = ''back'' and answer_until is not null then ''part'' end from disputes where order_id = p_order)
    when ''wallet.in'' then');
select patch('reason_words(text, text)', 'when p like ''ศิลปินยกเลิก: %''', 'when p = ''ได้ชิ้นที่ขาดแล้ว'' then case p_lang when ''en'' then ''The missing piece arrived.'' else p end
    when p = ''ลูกค้าปิดเรื่องเอง'' then case p_lang when ''en'' then ''The buyer closed the report.'' else p end
    when p like ''ศิลปินยกเลิก: %''');
-- A question about part of the money has its own reminders.
select patch('nudge()', 'd.shop_reply = '''' and d.return_state = ''''', 'd.shop_reply = '''' and d.part_state = '''' and d.return_state = ''''');
select patch('nudge()', 'd.return_state = '''' and business_days_after(d.opened_at, 5)', 'd.return_state = '''' and d.part_state in ('''', ''team'') and business_days_after(coalesce(d.team_at, d.opened_at), 5)');
select patch('tick()', 'perform nudge();', 'perform part_tick();
  perform nudge();');
select patch('report(date, date)', 'sum(total_satang)', 'sum(total_satang + back_satang)');
select patch('return_ask(uuid, text)', 'set return_state = ''asked'',', 'set return_state = ''asked'', part_state = case when part_state = '''' then '''' else ''back'' end, answer_until = case when part_state = '''' then null else clock() + interval ''10 days'' end,');
select patch('return_send(uuid, text, text)', 'set return_state = ''sent'',', 'set return_state = ''sent'', answer_until = null,');
revoke execute on function patch(regprocedure, text, text) from public, mkt_anon, mkt_user;

/* What a claim is worth. Damaged: a share of the price of those pieces. Missing: their price, and what the buyer paid for shipping less what the rest alone would have cost. */
create function part_quote(p_order uuid, p_pieces jsonb, p_level int) returns table (back int, ship int) language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select case when p_level is null then sum(i.unit_satang * x.qty + s.ship)::int else round(sum(i.unit_satang * x.qty) * p_level / 100.0)::int end,
         case when p_level is null then sum(s.ship)::int else 0 end
    from jsonb_to_recordset(p_pieces) x(id uuid, qty int) join order_items i on i.id = x.id and i.order_id = p_order join listings l on l.id = i.listing_id,
    lateral (select x.qty * least(coalesce(l.shipping_extra_satang, l.shipping_satang), i.shipping_satang / i.qty) ship) s
$$; -- 009 has the one that counts, with codes

/* The buyer asks for part of the money. p_level is null when pieces are missing. */
create function part_ask(p_order uuid, p_level int, p_pieces jsonb, p_detail text, p_photos text[]) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_order); n int; want int; total int; q record; again boolean;
begin
  if o.digital or o.status not in ('shipped', 'delivered', 'received') or (o.guard_until is not null and o.guard_until <= clock()) then raise exception 'too_late_to_report'; end if;
  if length(trim(coalesce(p_detail, ''))) < 5 then raise exception 'reason_needed'; end if;
  if p_level is not null and p_level not in (10, 30, 50) then raise exception 'missing_fields'; end if;
  if cardinality(p_photos) < (case when p_level is null then 1 else 3 end) then raise exception 'photos_three'; end if;
  if jsonb_typeof(p_pieces) is distinct from 'array' then raise exception 'pieces_needed'; end if;
  -- Every piece named must be in this order, once, and not more of it than was bought.
  select count(*), coalesce(sum(x.qty), 0), count(distinct x.id) filter (where i.id is not null and x.qty between 1 and i.qty) into n, want, total
    from jsonb_to_recordset(p_pieces) x(id uuid, qty int) left join order_items i on i.id = x.id and i.order_id = p_order;
  if n = 0 or n <> total then raise exception 'pieces_needed'; end if;
  if p_level is null and want >= (select sum(qty) from order_items where order_id = p_order) then raise exception 'all_missing'; end if;
  -- Which copy did not come: its certificate ends, not somebody else's. All copies of a work missing needs no numbers.
  if p_level is null and exists (select 1 from jsonb_to_recordset(p_pieces) x(id uuid, qty int, nos int[]) join order_items i on i.id = x.id and x.qty < i.qty
      where exists (select 1 from certificates c where c.order_item_id = i.id and c.number_look <> 'none')
        and x.qty is distinct from (select count(distinct c.edition_no)::int from certificates c where c.order_item_id = i.id and c.status <> 'void' and c.edition_no = any(x.nos))) then raise exception 'which_number'; end if;
  select * into q from part_quote(p_order, p_pieces, p_level);
  if q.back <= 0 then raise exception 'pieces_needed'; end if;
  again := exists (select 1 from disputes d join orders x on x.id = d.order_id where x.buyer_id = o.buyer_id and d.part_satang > 0 and d.opened_at > clock() - interval '90 days');
  insert into disputes (order_id, reason, detail, photos, opened_at, part_state, pieces, part_level, asked_satang, part_satang, part_ship_satang, part_auto, answer_until)
  values (p_order, case when p_level is null then 'missing' else 'damaged' end, trim(p_detail), p_photos, clock(), 'asked',
    (select jsonb_agg(jsonb_build_object('id', x.id, 'qty', x.qty, 'nos', coalesce(x.nos, '{}'))) from jsonb_to_recordset(p_pieces) x(id uuid, qty int, nos int[])), p_level, q.back, q.back, q.ship,
    -- Silence pays only for something small: up to 30% of the works, up to 1,000 baht.
    coalesce(p_level, 100.0 * (q.back - q.ship) / o.goods_satang) <= 30 and q.back <= 100000 and not again, clock() + interval '3 days');
  update orders set status = 'disputed' where id = p_order;
  perform tell(o.shop_id, 'part.asked', '', '', p_order);
  perform tell(o.buyer_id, 'part.sent', '', '', p_order);
  perform tell_admins('dispute.opened', '', '', p_order);
exception when check_violation then raise exception 'photo_wrong';
end $$;

/* Give back the amount on the table, and close the order with the rest for the artist. */
create function part_pay(p_order uuid, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders; d disputes; fee int; r record;
begin
  select * into o from orders where id = p_order and status = 'disputed' and money = 'held' for update;
  if not found then raise exception 'wrong_status'; end if;
  select * into d from disputes where order_id = p_order and outcome = '' and part_satang > 0 for update;
  if not found or d.part_satang >= o.total_satang then raise exception 'wrong_status'; end if;
  -- We give back our share of what is refunded.
  fee := round(o.commission_satang::numeric * (d.part_satang - d.part_ship_satang) / o.goods_satang)::int;
  perform post('refund', o.shop_id, o.id, jsonb_build_array(jsonb_build_array('seller_held', d.part_satang - fee),
    jsonb_build_array('commission_pending', fee), jsonb_build_array('refund_payable', -d.part_satang)));
  insert into refunds (order_id, amount_satang, created_at) values (o.id, d.part_satang, clock());
  update orders set goods_satang = goods_satang - (d.part_satang - d.part_ship_satang), shipping_satang = shipping_satang - d.part_ship_satang, total_satang = total_satang - d.part_satang,
    commission_satang = commission_satang - fee, net_satang = net_satang - (d.part_satang - fee), back_satang = d.part_satang, back_ship_satang = d.part_ship_satang where id = o.id;
  if d.reason = 'missing' then
    for r in select * from jsonb_to_recordset(d.pieces) x(id uuid, qty int, nos int[]) loop
      update certificates set status = 'void', gone = true where id in (select id from certificates where order_item_id = r.id and status <> 'void' order by edition_no = any(coalesce(r.nos, '{}')) desc, edition_no desc limit r.qty);
    end loop;
  end if;
  update disputes set outcome = 'part', part_state = 'done', note = trim(p_note), resolved_at = clock(), answer_until = null where id = d.id;
  perform order_finish(p_order);
  perform tell(o.buyer_id, 'dispute.result', '', '', p_order);
  perform tell(o.shop_id, 'dispute.result', '', '', p_order);
  perform tell(o.buyer_id, 'refund.started', '', '', p_order);
  perform tell_admins('refund.todo', '', '', p_order);
  perform note('part_refund', o.no, jsonb_build_object('amount', d.part_satang));
end $$;

create function part_to_team(p_order uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders; d uuid;
begin
  update disputes set part_state = 'team', asked_back = asked_back or (return_state <> '' and offer_level is null), return_state = '', answer_until = null, team_at = clock() where order_id = p_order and outcome = '' and part_state not in ('', 'team', 'done') returning id into d;
  if d is null then raise exception 'wrong_status'; end if;
  select * into o from orders where id = p_order;
  perform tell(o.buyer_id, 'part.team', '', '', p_order);
  perform tell(o.shop_id, 'part.team', '', '', p_order);
  perform tell_admins('part.team', '', '', p_order);
  perform queue('dispute:' || d || ':team', 'line', 'dispute', jsonb_build_object('id', p_order));
end $$;

/* The artist answers: accept, change the level once, say it isn't so, or send the missing piece. Asking for the work back is return_ask. */
create function part_answer(p_order uuid, p_do text, p_level int default null, p_text text default '', p_photos text[] default '{}') returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_order); d disputes; q record; t text := trim(coalesce(p_text, ''));
begin
  select * into d from disputes where order_id = p_order and outcome = '' and part_state = 'asked' for update;
  if not found then raise exception 'wrong_status'; end if;
  if p_do in ('change', 'deny') and length(t) < 5 then raise exception 'reason_needed'; end if;
  if p_do = 'accept' then
    perform part_pay(p_order, 'ศิลปินคืนเงินบางส่วนให้');
  elsif p_do = 'change' then
    if d.reason <> 'damaged' or p_level is null or p_level not in (10, 30, 50) or p_level = d.part_level then raise exception 'missing_fields'; end if;
    select * into q from part_quote(p_order, d.pieces, p_level);
    update disputes set offer_level = p_level, offer_why = left(t, 500), part_satang = q.back, part_state = 'offered', answer_until = clock() + interval '3 days' where id = d.id;
    -- More than the buyer asked for needs no answer.
    if p_level > d.part_level then perform part_pay(p_order, 'ศิลปินคืนเงินบางส่วนให้');
    else perform tell(o.buyer_id, 'part.offer', '', '', p_order); end if;
  elsif p_do = 'deny' then
    update disputes set shop_reply = left(t, 1000), shop_photos = p_photos where id = d.id;
    perform part_to_team(p_order);
  elsif p_do = 'resend' then
    if d.reason <> 'missing' then raise exception 'wrong_status'; end if;
    if length(t) < 4 or position(' ' in t) = 0 then raise exception 'tracking_needed'; end if;
    -- 'Flash Express TH0123' : the number is the last word.
    update disputes set part_state = 'resent', part_carrier = regexp_replace(t, '\s+\S+$', ''), part_tracking = regexp_replace(t, '^.*\s', ''), answer_until = clock() + interval '14 days' where id = d.id;
    perform tell(o.buyer_id, 'part.resent', '', t, p_order);
  else raise exception 'missing_fields'; end if;
exception when check_violation then raise exception 'photo_wrong';
end $$;

/* The buyer answers: accept the lower amount, send the work back, have the missing piece, or let our team decide. */
create function part_reply(p_order uuid, p_do text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_order); d disputes; a text;
begin
  select * into d from disputes where order_id = p_order and outcome = '' for update;
  if not found then raise exception 'wrong_status'; end if;
  -- They may still take the offer until the work is on its way back.
  if p_do = 'accept' and (d.part_state = 'offered' or (d.part_state = 'back' and d.return_state <> 'sent' and d.offer_level is not null)) then
    update disputes set return_state = '' where id = d.id;
    perform part_pay(p_order, 'ศิลปินคืนเงินบางส่วนให้');
  elsif p_do = 'have' and d.part_state = 'resent' then
    update disputes set part_state = 'done', part_satang = 0, answer_until = null where id = d.id;
    perform dispute_end(p_order, 'release', 'ได้ชิ้นที่ขาดแล้ว');
  elsif p_do = 'return' and d.part_state = 'offered' then
    select return_address into a from shop_private where shop_id = o.shop_id;
    update disputes set part_state = 'back', return_state = case when a = '' then '' else 'asked' end, return_address = a,
      answer_until = clock() + case when a = '' then interval '3 days' else interval '10 days' end where id = d.id;
    if a = '' then perform tell(o.shop_id, 'part.address', '', '', p_order); else
      perform tell(o.buyer_id, 'return.asked', '', '', p_order);
      perform tell(o.shop_id, 'part.return', '', '', p_order);
    end if;
  elsif p_do = 'team' and (d.part_state in ('offered', 'resent') or (d.part_state = 'back' and d.return_state <> 'sent')) then perform part_to_team(p_order);
  else raise exception 'wrong_status'; end if;
end $$;

/* Our team decides for a part. p_level null keeps the amount asked for missing pieces. */
create function part_settle(p_order uuid, p_level int, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare d disputes; q record;
begin
  perform need_admin();
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_needed'; end if;
  select * into d from disputes where order_id = p_order and outcome = '' and part_state not in ('', 'done') for update;
  if not found then raise exception 'wrong_status'; end if;
  if (d.reason = 'missing') <> (p_level is null) or p_level not in (10, 30, 50) then raise exception 'missing_fields'; end if;
  select * into q from part_quote(p_order, d.pieces, p_level);
  if q.back is null then raise exception 'pieces_needed'; end if;
  update disputes set part_satang = q.back, part_ship_satang = q.ship, paid_level = p_level, return_state = '' where id = d.id;
  perform part_pay(p_order, p_note);
end $$;

/* The buyer closes their own report: the new file works, the parcel came, they changed their mind again. The artist is paid. */
create function dispute_drop(p_order uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_order);
begin
  update disputes set part_state = case when part_state = '' then '' else 'done' end, part_satang = 0, answer_until = null where order_id = p_order and outcome = '' and return_state <> 'sent';
  if not found then raise exception 'wrong_status'; end if;
  perform dispute_end(p_order, 'release', 'ลูกค้าปิดเรื่องเอง');
end $$;
/* A file that should work now: that is an answer, and the buyer says whether it does. */
create function part_file(p_order uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  update disputes set file_at = clock(), shop_reply = case when shop_reply = '' then 'ส่งไฟล์ใหม่แล้ว' else shop_reply end where order_id = p_order and outcome = '' and reason in ('file_problem', 'not_as_described');
  perform tell(buyer_id, 'file.new', '', '', id) from orders where id = p_order;
end $$;
create or replace function file_new() returns trigger language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform part_file(o.id) from orders o where o.status = 'disputed' and exists (select 1 from order_items where order_id = o.id and listing_id = new.id);
  return null;
end $$;
create function file_send(p_order uuid, p_listing uuid, p_name text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := shop_order(p_order); was text;
begin
  if o.status <> 'disputed' or not o.digital or not exists (select 1 from order_items where order_id = p_order and listing_id = p_listing) then raise exception 'wrong_status'; end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'file_needed'; end if;
  select file_name into was from listings where id = p_listing for update;
  if was = trim(p_name) then perform part_file(p_order); -- same name, better file
  else update listings set file_name = trim(p_name) where id = p_listing; end if;
end $$;
create function file_broken(p_order uuid, p_text text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_order);
begin
  update disputes set file_at = null where order_id = o.id and outcome = '' and file_at is not null;
  if not found then raise exception 'wrong_status'; end if;
  perform dispute_add(p_order, p_text, '{}');
end $$;
/* Our team: the work goes back first, the money after. */
create function dispute_send_back(p_order uuid, p_note text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders; a text;
begin
  perform need_admin();
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_needed'; end if;
  select * into o from orders where id = p_order and status = 'disputed' and not digital;
  select return_address into a from shop_private where shop_id = o.shop_id;
  update disputes set part_state = 'back', return_state = case when a = '' then '' else 'asked' end, return_address = a, note = left(trim(p_note), 500), asked_back = false,
    answer_until = clock() + case when a = '' then interval '3 days' else interval '10 days' end where order_id = o.id and outcome = '' and return_state = '';
  if not found then raise exception 'wrong_status'; end if;
  if a = '' then perform tell(o.shop_id, 'part.address', '', '', p_order); else
    perform tell(o.buyer_id, 'return.asked', '', '', p_order);
    perform tell(o.shop_id, 'part.return', '', '', p_order);
  end if;
  perform note('dispute_send_back', o.no);
end $$;

/* Time does the rest: reminders, and what happens when somebody says nothing. */
create function part_tick() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r record; t timestamptz := clock();
begin
  for r in select d.*, o.shop_id, o.buyer_id from disputes d join orders o on o.id = d.order_id where d.outcome = '' and d.part_state not in ('', 'team', 'done') and d.answer_until is not null order by d.opened_at loop
    if r.answer_until <= t then
      if (r.part_state = 'asked' and r.part_auto) or r.part_state = 'offered' then perform part_pay(r.order_id, 'ครบกำหนดตอบ ระบบคืนเงินบางส่วนให้');
      elsif r.part_state = 'resent' then
        update disputes set part_state = 'done', part_satang = 0, answer_until = null where id = r.id;
        perform dispute_end(r.order_id, 'release', 'ได้ชิ้นที่ขาดแล้ว');
      else perform part_to_team(r.order_id); end if;
    elsif r.part_state = 'asked' then
      if r.answer_until <= t + interval '1 day' then perform tell_once(r.shop_id, 'part.last', r.order_id);
      elsif r.answer_until <= t + interval '2 days' then perform tell_once(r.shop_id, 'part.wait', r.order_id); end if;
    elsif r.part_state = 'offered' and r.answer_until <= t + interval '1 day' then perform tell_once(r.buyer_id, 'part.offer_wait', r.order_id);
    elsif r.part_state = 'resent' and r.answer_until <= t + interval '7 days' then perform tell_once(r.buyer_id, 'part.resent_ask', r.order_id); end if;
  end loop;
  -- The work was sent back and the artist never says it came: we look.
  perform tell_once(a.id, 'dispute.overdue', o.id) from disputes d join orders o on o.id = d.order_id join notices n on n.order_id = o.id and n.kind = 'return.sent', people a
    where a.role = 'admin' and d.outcome = '' and d.return_state = 'sent' and n.at <= t - interval '10 days';
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and (p.proname like 'part\_%' or p.proname in ('dispute_drop', 'dispute_send_back', 'file_send', 'file_broken', 'file_new', 'item_ship')) loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service', f);
  end loop;
end $$;
grant execute on function part_ask(uuid, int, jsonb, text, text[]), part_answer(uuid, text, int, text, text[]), part_reply(uuid, text), part_settle(uuid, int, text), dispute_drop(uuid), dispute_send_back(uuid, text), file_send(uuid, uuid, text), file_broken(uuid, text) to mkt_user;
reset search_path;
