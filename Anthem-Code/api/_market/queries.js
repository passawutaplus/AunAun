/** Everything the pages may read. The browser sends a name, never SQL. */
const ITEMS = `(select json_agg(json_build_object('id', i.id, 'listing_id', i.listing_id, 'work', coalesce((select l.variant_of from listings l where l.id = i.listing_id), i.listing_id), 'title', i.title, 'image', i.image, 'kind', i.kind, 'qty', i.qty, 'unit', i.unit_satang, 'ship', i.shipping_satang, 'weight_g', i.weight_g, 'parcel', i.parcel) order by i.title) from order_items i where i.order_id = o.id) items`;
/** A work with options is shown as one: its numbers are those of its options together. */
const ALL = (/** @type {string} */ c, sum = `coalesce(sum(v.${c}), 0)::int`) => `case when l.options = '[]' then l.${c} else (select ${sum} from listings v where v.variant_of = l.id and v.status <> 'removed') end ${c}`;
/** One without a limit makes the whole without a limit. */
const LIMIT = (/** @type {string} */ c) => ALL(c, `case when count(*) = count(v.${c}) then sum(v.${c})::int end`);
const COUNTS = `l.options, l.variant_of, l.pick, ${LIMIT("edition_total")}, ${LIMIT("edition_size")}, ${ALL("sold")}, ${ALL("reserved")}, (select max(v.price_satang) from listings v where v.variant_of = l.id and v.status <> 'removed') price_to`;
/** Each option as the page needs it. A picture only when it is another than the work's. */
/** In the order the artist wrote the choices. */
const PLACE = (/** @type {number} */ i) => `(select x.i from jsonb_array_elements_text(l.options->${i}->'values') with ordinality x(v, i) where x.v = v.pick[${i + 1}])`;
const VARIANTS = `(select json_agg(json_build_object('id', v.id, 'pick', v.pick, 'price_satang', v.price_satang, 'shipping_satang', v.shipping_satang, 'shipping_extra_satang', v.shipping_extra_satang, 'weight_g', v.weight_g, 'size', v.size, 'specs', v.specs,
  'edition_total', v.edition_total, 'edition_size', v.edition_size, 'sold', v.sold, 'reserved', v.reserved, 'image', case when v.image <> l.image then v.image end) order by ${PLACE(0)}, ${PLACE(1)}) from listings v where v.variant_of = l.id and v.status <> 'removed') variants`;
const LISTING = `l.id, l.shop_id, l.kind, l.title, l.story, l.medium, l.size, l.category, l.specs, l.image, l.ai_use, l.price_satang, l.shipping_satang, l.shipping_extra_satang, l.weight_g, l.parcel, ${COUNTS}, l.post,
  l.status, l.for_buyer, s.name shop, s.profile, s.card, on_vacation(s.id) away, s.vacation_from, s.vacation_until, s.vacation_note,
  like_count(l.id) likes, exists (select 1 from likes k where k.listing_id = l.id and k.user_id = uid()) liked, l.number_order, l.number_look,
  (select json_build_object('n', count(*)::int, 'stars', avg(v.stars)) from reviews v where v.listing_id in (select x.id from listings x where x.id = l.id or x.variant_of = l.id) and not v.hidden) rating`;
/** Lists leave the packing photo out: it is a whole picture. */
const ORDER = `o.id, o.no, o.checkout_id, o.buyer_id, o.shop_id, o.digital, o.status, o.money, o.goods_satang, o.shipping_satang, o.total_satang, o.commission_satang, o.net_satang, o.back_satang, o.back_ship_satang, coalesce((to_jsonb(o)->>'back_fee_satang')::int, 0) back_fee, o.fee_satang, o.help_satang, o.off_satang, o.code, o.paid_satang, (select c.method from checkouts c where c.id = o.checkout_id) method, o.ship_by,
  o.carrier, o.tracking, o.insured, o.paid_at, o.accepted_at, o.packed_at, (select min(r.created_at) from reviews r join order_items i on i.id = r.order_item_id where i.order_id = o.id) reviewed_at, o.shipped_at, o.delivered_at, o.received_at, o.received_by, o.guard_until, o.completed_at, o.closed_reason, o.created_at`;
const BUYER = `select ${ORDER}, s.name shop, (select f.status from refunds f where f.order_id = o.id) refund, (select f.amount_satang from refunds f where f.order_id = o.id and f.status = 'pending' and f.to_account = '' and not f.to_card) owed, ${ITEMS} from orders o join shops s on s.id = o.shop_id`;
const SELLER = `select ${ORDER}, p.name buyer, (select d.return_state from disputes d where d.order_id = o.id) back, (select d.shop_reply <> '' from disputes d where d.order_id = o.id) replied, (select d.part_state from disputes d where d.order_id = o.id) part, ${ITEMS} from orders o join people p on p.id = o.buyer_id`;
const ADMIN = `select ${ORDER}, s.name shop, p.name buyer, ${ITEMS} from orders o join shops s on s.id = o.shop_id join people p on p.id = o.buyer_id`;

const PHOTO = (/** @type {string} */ sql) => sql.replace("o.carrier,", "o.carrier, o.pack_proof,");

/** A review's photos and clip, small. The whole of one is read with reviewMedia. */
const MEDIA = `(select json_agg(json_build_object('id', x.id, 'kind', x.kind, 'thumb', x.thumb) order by x.kind desc, x.at) from review_media x where x.order_item_id = r.order_item_id) media`;

export const QUERIES = {
  clock: "select clock() t",
  notices: "select id, kind, topic, title, body, title_en, body_en, push, path, read, at from notices order by id desc limit 60",
  prefs: "select * from notice_prefs where user_id = $1",
  // Between a buyer and a shop: $1 = me, $2 = as a buyer?
  threads: `select x.*, case when $2 then s.name else p.name end name, case when $2 then (select avatar from people a where a.id = s.id) else p.avatar end avatar, (select l.image from listings l where l.shop_id = x.shop_id and l.status = 'active' and l.for_buyer is null and l.variant_of is null order by l.created_at limit 1) image
    from (select distinct on (buyer_id, shop_id) buyer_id, shop_id, body, photo <> '' has_photo, sender, at, id,
      (select count(*)::int from messages u where u.buyer_id = m.buyer_id and u.shop_id = m.shop_id and u.sender <> $1 and not u.read) unread,
      (select t.body from messages t where t.buyer_id = m.buyer_id and t.shop_id = m.shop_id and t.sender <> $1 order by t.id desc limit 1) theirs
      from messages m where case when $2 then buyer_id else shop_id end = $1 order by buyer_id, shop_id, id desc) x
    join shops s on s.id = x.shop_id join people p on p.id = x.buyer_id order by x.id desc`,
  thread: `select m.id, m.sender, m.body, m.photo <> '' has_photo, m.listing_id, m.read, m.at, to_jsonb(m)->'card' card, l.title, l.image, l.price_satang, l.shipping_satang, l.for_buyer is not null offer, l.sold > 0 bought, l.status = 'active' open, w.price_satang usual, l.offer_of, w.edition_total - w.sold < 1 gone, l.options from messages m left join listings l on l.id = m.listing_id left join listings w on w.id = l.offer_of where m.buyer_id = $1 and m.shop_id = $2 order by m.id desc limit 200`,
  translations: "select t.message_id id, t.body from translations t join messages m on m.id = t.message_id where m.buyer_id = $1 and m.shop_id = $2 and t.lang = $3 and t.body <> ''",
  photo: "select photo from messages where id = $1",
  unreadChats: "select count(*)::int n from messages where sender <> $1 and not read and case when $2 then buyer_id else shop_id end = $1",
  person: "select id, name, avatar from people where id = $1",

  myReport: "select id from chat_reports where buyer_id = $1 and shop_id = $2 and closed_at is null and by_id = $3",
  // Conversations somebody reported, for our team.
  chatReports: "select c.id, c.buyer_id, c.shop_id, c.note, c.at, c.by_id = c.shop_id by_shop, p.name buyer, s.name shop from chat_reports c join people p on p.id = c.buyer_id join shops s on s.id = c.shop_id where c.closed_at is null order by c.at",

  // Asked by the main site: is this post for sale, does this person have a shop?
  forPost: `select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.post = $1 and l.status = 'active' and l.for_buyer is null and l.variant_of is null order by l.created_at`,
  shopOfProfile: "select id, name, (select count(*)::int from listings l where l.shop_id = shops.id and l.status = 'active' and l.for_buyer is null and l.variant_of is null) works from shops where lower(profile) = lower($1) and $1 <> '' and status = 'approved'",
  disputeOf: "select *, business_days_after(opened_at, 2) answer_by, business_days_after(coalesce(team_at, opened_at), 5) decide_by, (select count(*)::int from disputes e join orders x on x.id = e.order_id where x.buyer_id = (select buyer_id from orders where id = $1) and e.id <> disputes.id and e.part_satang > 0) claims from disputes where order_id = $1",
  myDocs: "select * from documents where user_id = $1 and (kind in ('receipt', 'refund')) = ($2 = 'buyer') order by issued_at desc, no desc",
  orderDocs: "select * from documents where order_id = $1 and user_id = $2 order by issued_at",
  certificateFind: "select * from certificate_find($1)",

  // Buyer
  slides: "select id, title, line, image, link, shown from slides order by place",
  shopWindow: `select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.status = 'active' and l.for_buyer is null and l.variant_of is null order by l.created_at desc, l.title`,
  // Help with choosing. All of these need 019_decide_and_tools.sql (see LATER).
  extras: `select e.listing_id id, e.colours, e.rooms, e.ask <> '' asks, (select json_agg(json_build_object('w', v.specs->'w', 'h', v.specs->'h')) from listings v where v.variant_of = l.id and v.status <> 'removed') sizes
    from listings l left join extras e on e.listing_id = l.id where l.status = 'active' and l.for_buyer is null and l.variant_of is null and e.listing_id is not null`,
  viewsOf: "select e.views from extras e where e.listing_id = (select coalesce(l.variant_of, l.id) from listings l where l.id = $1) and cardinality(e.views) > 0",
  extraOf: "select e.listing_id, e.colours, e.rooms, e.ask, e.ask_max, e.ask_must, coalesce((to_jsonb(e)->>'place_off')::boolean, false) place_off from extras e where e.listing_id = (select coalesce(l.variant_of, l.id) from listings l where l.id = $1)",
  sets: "select id, title, line, works, shown from sets order by place",
  codesFor: "select * from codes_for($1::uuid, $2::uuid)",
  waiting: "select listing_id id from waits where user_id = $1",
  myWaits: `select ${LISTING}, k.listing_id waits_for from waits k join listings x on x.id = k.listing_id join listings l on l.id = coalesce(x.variant_of, x.id) join shops s on s.id = l.shop_id where k.user_id = $1 and l.status = 'active' order by k.at desc`,
  // The shop's own page and its chat: 023_shop_front.sql.
  shopLook: "select shop_id, cover, cover_y, hide from shop_look where shop_id = $1",
  shopCats: "select id, title, works from shop_cats where shop_id = $1 order by place, created_at",
  shopBest: "select * from shop_best($1)",
  deals: "select listing_id id, shop_id, pct, was, ends_at from deals where ended_at is null and ends_at > clock()",
  replies: "select * from my_replies()",
  chatCodes: "select * from chat_codes($1, $2)",
  cartSale: "select * from cart_sale()",
  // What we charge: 024_first_free.sql.
  feeNow: "select * from fee_now()",
  // The next two need 020_coupons.sql.
  cartOffers: "select * from cart_offers() order by off desc, min_satang",
  myCodes: "select * from my_codes()",
  cartCodes: "select c.code, c.shop_id, coalesce(to_jsonb(c)->>'slot', 'works') slot, s.name shop from cart_codes c join shops s on s.id = c.shop_id where c.buyer_id = $1",
  // What may be written on each of these, and what this buyer wrote.
  asks: "select l.id, e.ask, e.ask_max max, e.ask_must must, e.ask <> '' asks from listings l join extras e on e.listing_id = coalesce(l.variant_of, l.id) where l.id = any($1::uuid[]) and e.ask <> ''",
  notesOfCart: "select listing_id id, text from cart_notes where buyer_id = $1",
  orderExtra: "select order_extra($1::uuid) v",
  numbers: "select * from shop_numbers($1::int)",
  // to_jsonb: the columns of 020_coupons.sql may not be there yet.
  shopCodes: `select c.*, c.ends_at <= clock() ended, l.title, u.used, u.given from shop_codes c left join listings l on l.id = c.listing_id cross join lateral
    (select count(distinct o.checkout_id)::int used, coalesce(sum(case when o.sale_code = c.code then o.sale_satang else (to_jsonb(o)->>'ship_sale_satang')::int end), 0)::int given from orders o
      where c.code in (o.sale_code, to_jsonb(o)->>'ship_code') and o.shop_id = c.shop_id and o.money in ('held', 'released')) u where c.shop_id = $1 order by c.created_at desc`,
  // The page of an option is the page of its work.
  work: `select ${LISTING}, l.photos, ${VARIANTS} from listings l join shops s on s.id = l.shop_id where l.id = (select coalesce(x.variant_of, x.id) from listings x where x.id = $1)`,
  worksOfShop: `select ${LISTING}, l.pinned_at, l.created_at from listings l join shops s on s.id = l.shop_id where l.shop_id = $1 and l.status = 'active' and l.for_buyer is null and l.variant_of is null order by l.created_at desc`,
  reviewsOfWork: `select r.*, p.avatar, ${MEDIA} from reviews r join people p on p.id = r.buyer_id where r.listing_id in (select x.id from listings x where $1 in (x.id, x.variant_of)) and not r.hidden order by r.created_at desc`,
  reviewMedia: "select data from review_media where id = $1",
  shop: `select *, on_vacation(id) away, (select f.since from shop_facts(shops.id) f) since, (select f.done from shop_facts(shops.id) f) done, (select handle from people p where p.id = shops.id) handle, (select avatar from people p where p.id = shops.id) avatar,
    follower_count(id, 'shop') followers, follower_count(id, 'artist') fans, array(select what from follows f where f.shop_id = shops.id and f.user_id = uid()) following from shops where id = $1`,
  // What this person likes and follows.
  myLikes: `select ${LISTING} from likes k join listings l on l.id = k.listing_id join shops s on s.id = l.shop_id where k.user_id = $1 and l.status = 'active' order by k.at desc`,
  myFollows: `select s.id, s.name, s.profile, p.handle, p.avatar, on_vacation(s.id) away, max(f.at) at, array_agg(f.what) following, (select count(*)::int from listings l where l.shop_id = s.id and l.status = 'active' and l.for_buyer is null and l.variant_of is null) works
    from follows f join shops s on s.id = f.shop_id join people p on p.id = s.id where f.user_id = $1 and s.status = 'approved' group by s.id, p.handle, p.avatar order by at desc`,
  leavesBy: "select leaves_by() t",
  cart: `select i.qty, l.kind = 'digital' and exists (select 1 from order_items x join orders y on y.id = x.order_id where x.listing_id = l.id and y.buyer_id = uid() and y.money in ('held', 'released')) mine, ${LISTING} from cart_items i join listings l on l.id = i.listing_id join shops s on s.id = l.shop_id where l.status = 'active' order by s.name, l.kind = 'digital', i.added_at`,
  cartGuest: `select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.id = any($1::uuid[]) order by s.name, l.kind = 'digital', l.title`,
  lastAddress: "select ship_name, ship_phone, ship_address from checkouts where buyer_id = $1 and ship_address <> '' order by created_at desc limit 1",
  // The address book: the main one first. $2 = buyer or shop.
  addresses: "select id, name, phone, address, main from addresses where user_id = $1 and side = $2 order by main desc, at",
  // Works taken off sale can't be read any more, so they are only counted.
  cartCount: "select count(l.id)::int n, count(*) filter (where l.id is null)::int gone from cart_items i left join listings l on l.id = i.listing_id and l.status = 'active'",
  partQuote: "select * from part_quote($1::uuid, $2::jsonb, $3::int)",
  stockNumbers: "select * from stock_numbers($1::uuid)",
  billQuote: "select * from bill_quote($1::int, $2::int, $3, $4)",
  codes: "select k.*, (select count(distinct o.checkout_id)::int from orders o where o.code = k.code and o.money in ('held', 'released')) used, (select coalesce(sum(o.off_satang), 0)::int from orders o where o.code = k.code and o.money in ('held', 'released')) cost, ends_at < clock() ended from codes k order by k.active desc, k.created_at desc",
  checkout: "select *, (select json_build_object('goods', sum(goods_satang), 'ship', sum(shipping_satang + back_ship_satang), 'off', sum(off_satang), 'fee', sum(fee_satang), 'help', sum(help_satang)) from orders where checkout_id = c.id) bill, (select count(*)::int from orders where checkout_id = c.id) orders, (select count(*)::int from orders where checkout_id = c.id and closed_reason = 'sold_out_after_late_payment') returned from checkouts c where id = $1",
  // A QR still waiting to be paid, to come back to after a visit to the bank app.
  openCheckout: "select c.id, c.total_satang, c.expires_at, (select json_agg(i.listing_id) from order_items i join orders o on o.id = i.order_id where o.checkout_id = c.id) listings, (select string_agg(o.no, ' · ' order by o.no) from orders o where o.checkout_id = c.id) nos from checkouts c where c.buyer_id = $1 and c.status = 'pending' and c.expires_at > clock() order by c.created_at desc limit 1",
  // What each artist's order costs of one payment; `back` = it was sold before the money came.
  checkoutOrders: "select o.id, o.no, o.paid_satang, o.goods_satang + o.shipping_satang - o.off_satang base, o.shipping_satang ship, s.name shop, o.closed_reason = 'sold_out_after_late_payment' back, (select string_agg(i.title || case when i.qty > 1 then ' × ' || i.qty else '' end, ', ' order by i.title) from order_items i where i.order_id = o.id) works, (select i.image from order_items i where i.order_id = o.id order by i.title limit 1) image from orders o join shops s on s.id = o.shop_id where o.checkout_id = $1 order by o.no",
  // These four need 022_pay_popup.sql (see LATER).
  checkoutPrices: "select * from checkout_prices($1)",
  overpaidOf: "select x.* from overpaid x where x.checkout_id = $1 order by x.created_at",
  overpaidIn: "select x.* from overpaid x join orders o on o.checkout_id = x.checkout_id where o.id = $1 order by x.created_at",
  overpaidTodo: "select x.*, (select b.name from checkouts c join people b on b.id = c.buyer_id where c.id = x.checkout_id) buyer, (select string_agg(o.no, ' · ' order by o.no) from orders o where o.checkout_id = x.checkout_id) nos from overpaid x where x.status in ('found', 'pending') order by x.created_at",
  checkoutItems: "select i.id, i.order_id, o.no, i.kind, i.title, i.image, i.qty, i.unit_satang unit, i.shipping_satang ship, s.name shop from order_items i join orders o on o.id = i.order_id join shops s on s.id = o.shop_id where o.checkout_id = $1 order by s.name, i.title",
  buyerOrders: `${BUYER} where o.buyer_id = $1 and o.paid_at is not null order by o.no desc`,
  buyerOrder: `${PHOTO(BUYER)} where o.id = $1`,
  // Refunds that name this receipt.
  refundsOfReceipt: "select no, total_satang from documents where kind = 'refund' and data->>'cancels' = $1 order by issued_at",
  refundOf: "select * from refunds where order_id = $1",
  certificatesOf: "select c.*, i.title from certificates c join order_items i on i.id = c.order_item_id where i.order_id = $1 order by c.status = 'void', i.title, edition_no",
  reviewsOfShop: `select r.*, l.title, l.image, p.avatar, ${MEDIA} from reviews r join listings l on l.id = r.listing_id join people p on p.id = r.buyer_id where l.shop_id = $1 and not r.hidden order by r.created_at desc limit 50`,
  reviewsReported: `select r.*, w.why, l.title, l.shop_id, s.name shop, p.avatar, ${MEDIA} from review_reports w join reviews r on r.order_item_id = w.order_item_id join listings l on l.id = r.listing_id join shops s on s.id = l.shop_id join people p on p.id = r.buyer_id where w.closed_at is null order by w.at`,
  myReports: "select order_item_id, closed_at from review_reports",
  receiptTo: "select * from receipt_to where user_id = $1",
  myCertificates: "select c.code, c.edition_no, c.edition_size, c.number_look, c.status, c.issued_at, i.title, i.image, i.kind from certificates c join order_items i on i.id = c.order_item_id join orders o on o.id = i.order_id where o.buyer_id = $1 and o.paid_at is not null and c.status <> 'void' order by o.no desc, i.title, c.edition_no",
  reviewedIn: `select r.order_item_id, r.stars, r.stars_work, r.stars_ship, r.stars_shop, r.body, ${MEDIA} from reviews r join order_items i on i.id = r.order_item_id where i.order_id = $1`,

  // Artist
  wallet: "select * from wallet()",
  walletOrders: "select * from wallet_orders()",
  bankOpens: "select bank_changed_at + (select make_interval(hours => bank_change_hold_hours) from settings) t from shop_private where shop_id = $1 and bank_changed_at + (select make_interval(hours => bank_change_hold_hours) from settings) > clock()",
  sellerTodo: `${SELLER} where o.shop_id = $1 and (o.status in ('paid', 'preparing') or (o.status = 'disputed' and exists (select 1 from disputes d where d.order_id = o.id and ((d.shop_reply = '' and d.part_state in ('', 'asked')) or d.return_state = 'sent' or (d.part_state = 'back' and d.return_state = ''))))) order by o.ship_by`,
  sellerOrders: `${SELLER} where o.shop_id = $1 and o.paid_at is not null order by o.no desc`,
  sellerOrder: `${PHOTO(SELLER)} where o.id = $1`,
  labels: "select * from labels($1::uuid[])",
  shipTo: "select * from ship_to($1)",
  workPhotos: "select photos from listings where id = $1",
  myWorks: `select l.id, l.kind, l.title, l.story, l.medium, l.size, l.category, l.specs, l.pinned_at, cardinality(l.photos) photo_count, l.image, l.ai_use, l.price_satang, l.shipping_satang, l.shipping_extra_satang, l.weight_g, l.parcel, ${COUNTS}, ${ALL("away")}, l.sku, l.number_order, l.number_from, l.number_look, l.status, l.post, like_count(l.id) likes, (select f.file_name from my_files() f where f.listing_id = l.id) file_name, ${VARIANTS} from listings l where l.shop_id = $1 and l.status <> 'removed' and l.for_buyer is null and l.variant_of is null order by l.created_at desc`,
  // Taken down by our team; the reason is in the notice about it. What the artist deleted is hidden by a rule in 023.
  myDown: `select l.id, l.title, l.image, (select n.body from notices n where n.user_id = $1 and n.kind = 'listing.removed' and n.body like l.title || ': %' order by n.id desc limit 1) why from listings l where l.shop_id = $1 and l.status = 'removed' and l.for_buyer is null and l.variant_of is null order by l.created_at desc limit 20`,
  // What lies on the shelf: every option by itself.
  myStock: `select l.id, l.kind, l.title, l.image, l.price_satang, l.edition_total, l.edition_size, l.sold, l.reserved, l.away, l.sku, l.number_order, l.number_from, l.number_look, l.status from listings l left join listings w on w.id = l.variant_of where l.shop_id = $1 and l.status <> 'removed' and l.for_buyer is null and l.options = '[]' order by coalesce(w.created_at, l.created_at) desc, l.created_at, length(l.sku), l.sku`,
  stockLog: "select * from stock_log($1::uuid)",
  bank: "select * from shop_private where shop_id = $1",
  payouts: "select * from payouts where shop_id = $1 order by requested_at desc",
  vacationDays: "select coalesce(sum(extract(epoch from ends_at - starts_at)) / 86400, 0)::float n from vacations where starts_at > clock() - interval '1 year'",
  tomorrow: "select clock() + interval '24 hours' t",

  // Admin
  payoutsTodo: "select p.*, s.name shop from payouts p join shops s on s.id = p.shop_id where p.status = 'requested' order by due_at",
  refundsTodo: "select r.*, o.no, b.name buyer from refunds r join orders o on o.id = r.order_id join people b on b.id = o.buyer_id where r.status = 'pending' and not r.to_card order by r.created_at",
  disputesTodo: `${ADMIN.replace('o.id,', "o.id, d.reason, d.part_state part, d.part_satang asked, d.return_state back, d.shop_reply <> '' replied, business_days_after(coalesce(d.team_at, d.opened_at), 5) decide_by,").replace('from orders o join shops', 'from orders o join disputes d on d.order_id = o.id join shops')} where o.status = 'disputed' order by decide_by, o.no`,
  shopsTodo: "select s.*, b.bank_name, b.account_name, b.account_no, b.account_last4 from shops s join shop_private b on b.shop_id = s.id where s.status = 'in_review'",
  kycOf: "select k.*, b.bank_name, b.account_name, b.account_no, b.account_last4, b.return_address from kyc k join shop_private b on b.shop_id = k.shop_id where k.shop_id = $1",
  kycMine: "select k.*, b.bank_name, b.account_name, b.account_no from kyc k left join shop_private b on b.shop_id = k.shop_id where k.shop_id = $1",
  sales: "select sales_now() v",
  lateOrders: `${ADMIN} where (o.status in ('paid', 'preparing') and o.ship_by < clock()) or (o.status = 'shipped' and o.shipped_at < clock() - interval '14 days') order by o.no`,
  taxYear: "select tax_year($1::int) v",
  platform: "select legal_name, tax_id, address, form from platform",
  allDocs: "select * from documents order by issued_at desc, no desc limit 500",
  // $1 = words, $2 = a status, late, or nothing, $3 = one shop.
  findOrders: `${ADMIN} where ($3::uuid is null or o.shop_id = $3) and ($2 = '' or o.status = $2 or ($2 = 'late' and o.status in ('paid', 'preparing') and o.ship_by < clock()))
    and ($1 = '' or strpos(lower(concat_ws(' ', o.no, s.name, p.name, o.tracking, (select string_agg(x.title, ' ') from order_items x where x.order_id = o.id))), lower($1)) > 0) order by o.no desc limit 200`,
  adminOrder: `${PHOTO(ADMIN)} where o.id = $1`,
  allShops: "select s.*, on_vacation(s.id) away, (select count(*)::int from listings l where l.shop_id = s.id and l.status = 'active' and l.for_buyer is null and l.variant_of is null and (l.edition_total is null or l.sold < l.edition_total)) works, (select coalesce(sum(goods_satang), 0)::int from orders o where o.shop_id = s.id and o.money in ('held', 'released')) sales from shops s order by s.name",
  removedWorks: "select id, title, image, kind, price_satang from listings where shop_id = $1 and status = 'removed' and for_buyer is null and variant_of is null order by title",
  allWorks: "select l.id, l.title, l.image, l.status, case when l.options = '[]' then l.edition_total - l.sold < 1 else not exists (select 1 from listings v where v.variant_of = l.id and v.status <> 'removed' and (v.edition_total is null or v.sold < v.edition_total)) end gone, s.name shop, l.price_satang from listings l join shops s on s.id = l.shop_id where l.status <> 'removed' and l.for_buyer is null and l.variant_of is null order by s.name, l.title",
  balances: "select account, sum(amount_satang)::int n from ledger group by 1",
  booksCheck: "select * from books_check()",
  allEntries: "select l.at, l.kind, l.account, l.amount_satang, o.no, s.name shop, coalesce((select f.reference from refunds f where l.kind = 'refund_sent' and f.order_id = l.order_id), (select p.reference from payouts p where l.kind in ('payout_paid', 'payout_rejected') and p.shop_id = l.shop_id and p.closed_at = l.at limit 1), '') reference from ledger l left join orders o on o.id = l.order_id left join shops s on s.id = l.shop_id order by l.id limit 20000",
  lastEntries: "select txn, kind, min(at) at, (select no from orders where id = (array_agg(order_id) filter (where order_id is not null))[1]) no, (select name from shops where id = (array_agg(shop_id) filter (where shop_id is not null))[1]) shop, json_agg(json_build_array(account, amount_satang) order by id) lines from ledger group by txn, kind order by max(id) desc limit 25",
};

/** Read from tables 019_decide_and_tools.sql makes: until it is installed there is nothing, and the rest of the shop goes on as before. */
export const LATER = new Set(["extras", "extraOf", "sets", "codesFor", "waiting", "myWaits", "cartSale", "cartCodes", "asks", "notesOfCart", "orderExtra", "numbers", "shopCodes", "cartOffers", "myCodes", "viewsOf", "checkoutPrices", "overpaidOf", "overpaidIn", "overpaidTodo", "shopLook", "shopCats", "shopBest", "deals", "replies", "chatCodes", "feeNow"]);
