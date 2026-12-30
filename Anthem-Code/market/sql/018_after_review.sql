-- After the review with works of every kind: dear works can be paid for, one wrong piece goes back by itself, dearer shipping. Runs after 017_slides.sql.
set search_path = mkt_preview;
create function patch(p_fn regprocedure, p_was text, p_now text) returns void language plpgsql set search_path = mkt_preview, pg_temp as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_was in d) = 0 then raise exception 'patch: % has no "%"', p_fn, p_was; end if;
  execute replace(d, p_was, p_now);
end $$;

-- 165 × 14.500.000 is more than an int holds: anything over about 130,000 baht had no total.
select patch('bill_quote(integer, integer, text, text)', 'help := round(base * s.qr_bps', 'help := round(base::numeric * s.qr_bps');

-- A sculpture or a big frame costs more to send than 5,000 baht.
alter table listings drop constraint listings_shipping_satang_check, add constraint listings_shipping_satang_check check (shipping_satang between 0 and 5000000);
select patch('offer_send(uuid, text, integer, integer, uuid)', 'p_ship not between 0 and 500000 then raise exception ''price_missing''', 'p_ship < 0 then raise exception ''price_missing''; end if;
  if p_ship > 5000000 then raise exception ''shipping_high''');

-- Saving the account that is there already changes nothing, so it locks nothing.
select patch('bank_change(text, text, text)', '  update shop_private set bank_name', '  if exists (select 1 from shop_private where shop_id = u and bank_name = trim(p_bank) and account_no = a and account_name = trim(p_account_name)) then return; end if;
  update shop_private set bank_name');

-- ---------------------------------------------------------------- some pieces of an order go back, the others stay
-- whole: the pieces named in the report are refunded in full, not by a share. restock: they can be sold again.
alter table disputes add column whole boolean not null default false, add column restock boolean not null default false;

insert into notice_kinds values
  ('dispute.result:buyer:part_pieces', 'money', true, false, '', 'ตกลงคืน {back}', '{no} คืนเฉพาะชิ้นที่แจ้ง ใบรับรองของชิ้นนั้นยกเลิก ชิ้นอื่นเป็นของคุณ', 'You get {back} back', '{no}. For the pieces you reported: their certificates end. The others are yours');
update notice_kinds set body = replace(body, 'ลูกค้าจึงได้เงินคืน {total}', 'ลูกค้าจึงได้เงินคืน'), body_en = replace(body_en, 'they get {total}', 'they get their money') where kind like 'part.return%';

select patch('tell(uuid, text, text, text, uuid)', 'when side = ''buyer'' and outcome = ''part'' and reason = ''missing''', 'when side = ''buyer'' and outcome = ''part'' and whole then ''part_pieces'' when side = ''buyer'' and outcome = ''part'' and reason = ''missing''');
select patch('on_refund()', 'when reason = ''missing'' then ''Missing pieces''', 'when whole then ''Pieces sent back or refunded'' when reason = ''missing'' then ''Missing pieces''');
select patch('part_ask(uuid, integer, jsonb, text, text[])', 'd.part_satang > 0 and', 'd.part_satang > 0 and not d.whole and');
select patch('part_pay(uuid, text)', 'if d.reason = ''missing'' then', 'if d.reason = ''missing'' or d.whole then');
select patch('part_pay(uuid, text)', 'gone = true', 'gone = d.reason = ''missing'' or not d.restock');
select patch('part_pay(uuid, text)', '  update disputes set outcome = ''part''', '  if d.whole and d.restock then
    update listings l set sold = l.sold - x.n from (select i.listing_id, sum(p.qty)::int n from jsonb_to_recordset(d.pieces) p(id uuid, qty int) join order_items i on i.id = p.id group by 1) x where l.id = x.listing_id;
  end if;
  update disputes set outcome = ''part''');
select patch('stock_log(uuid)', 'select i.id, case when g.gone then ''missing''', 'select i.id, case when g.gone and d.whole then ''broken'' when g.gone then ''missing''');
select patch('stock_log(uuid)', 'and d.reason = ''missing''', 'and (d.reason = ''missing'' or d.whole)');

/* Does this report name some of the order's pieces, and not all of them? */
create function some_pieces(p_order uuid) returns boolean language sql stable security definer set search_path = mkt_preview, pg_temp as $$
  select coalesce((select d.reason <> 'missing' and jsonb_array_length(d.pieces) > 0 and (select sum(x.qty) from jsonb_to_recordset(d.pieces) x(id uuid, qty int)) < (select sum(qty) from order_items where order_id = p_order)
    from disputes d where d.order_id = p_order and d.outcome = ''), false)
$$;
-- Whoever ends it with "all of the money back": it is about those pieces.
select patch('dispute_end(uuid, text, text)', '  update disputes set outcome = p_outcome', '  if p_outcome <> ''release'' and some_pieces(p_order) then
    update disputes d set whole = true, restock = p_outcome = ''refund_returned'', part_satang = q.back, part_ship_satang = q.ship from part_quote(p_order, (select pieces from disputes where order_id = p_order), null) q where d.order_id = p_order;
    perform part_pay(p_order, p_note);
    return;
  end if;
  update disputes set outcome = p_outcome');

/* dispute_open for some of the pieces: [{id: order item, qty, nos: which numbers}]. */
create function dispute_open_pieces(p_id uuid, p_reason text, p_detail text, p_photos text[], p_pieces jsonb) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare o orders := buyer_order(p_id); n int; good int;
begin
  if o.digital or p_reason not in ('damaged', 'not_as_described', 'changed_mind') then raise exception 'wrong_status'; end if;
  if jsonb_typeof(p_pieces) is distinct from 'array' then raise exception 'pieces_needed'; end if;
  select count(*), count(distinct x.id) filter (where i.id is not null and x.qty between 1 and i.qty) into n, good
    from jsonb_to_recordset(p_pieces) x(id uuid, qty int) left join order_items i on i.id = x.id and i.order_id = p_id;
  if n = 0 or n <> good then raise exception 'pieces_needed'; end if;
  if exists (select 1 from jsonb_to_recordset(p_pieces) x(id uuid, qty int, nos int[]) join order_items i on i.id = x.id and x.qty < i.qty
      where exists (select 1 from certificates c where c.order_item_id = i.id and c.number_look <> 'none')
        and x.qty is distinct from (select count(distinct c.edition_no)::int from certificates c where c.order_item_id = i.id and c.status <> 'void' and c.edition_no = any(x.nos))) then raise exception 'which_number'; end if;
  perform dispute_open(p_id, p_reason, p_detail, p_photos);
  update disputes set pieces = (select jsonb_agg(jsonb_build_object('id', x.id, 'qty', x.qty, 'nos', coalesce(x.nos, '{}'))) from jsonb_to_recordset(p_pieces) x(id uuid, qty int, nos int[])) where order_id = p_id;
  update disputes set whole = true where order_id = p_id and some_pieces(p_id);
end $$;
revoke execute on function some_pieces(uuid), dispute_open_pieces(uuid, text, text, text[], jsonb) from public, mkt_anon, mkt_user;
grant execute on function some_pieces(uuid), dispute_open_pieces(uuid, text, text, text[], jsonb) to mkt_service;
grant execute on function dispute_open_pieces(uuid, text, text, text[], jsonb) to mkt_user;
drop function patch(regprocedure, text, text);
reset search_path;
