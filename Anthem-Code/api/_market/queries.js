/** Everything the pages may read. The browser sends a name, never SQL. */
const ITEMS = `(select json_agg(json_build_object('id', i.id, 'title', i.title, 'image', i.image, 'kind', i.kind, 'qty', i.qty, 'unit', i.unit_satang) order by i.title) from order_items i where i.order_id = o.id) items`;
const LISTING = `l.id, l.shop_id, l.kind, l.title, l.story, l.medium, l.size, l.image, l.ai_use, l.price_satang, l.shipping_satang, l.edition_total, l.sold, l.reserved,
  l.status, s.name shop, on_vacation(s.id) away, s.vacation_until, s.vacation_note`;
const BUYER = `select o.*, s.name shop, ${ITEMS} from orders o join shops s on s.id = o.shop_id`;
const SELLER = `select o.*, p.name buyer, ${ITEMS} from orders o join people p on p.id = o.buyer_id`;
const ADMIN = `select o.*, s.name shop, p.name buyer, ${ITEMS} from orders o join shops s on s.id = o.shop_id join people p on p.id = o.buyer_id`;

export const QUERIES = {
  clock: "select clock() t",
  notices: "select * from notices order by id desc limit 40",
  disputeOf: "select * from disputes where order_id = $1",
  myDocs: "select * from documents where user_id = $1 order by issued_at desc, no desc",
  orderDocs: "select * from documents where order_id = $1 and user_id = $2 order by issued_at",
  certificateFind: "select * from certificate_find($1)",

  // Buyer
  shopWindow: `select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.status = 'active' order by l.created_at desc, l.title`,
  work: `select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.id = $1`,
  worksOfShop: `select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.shop_id = $1 and l.status = 'active' order by l.created_at desc`,
  reviewsOfWork: "select * from reviews where listing_id = $1 order by created_at desc",
  shop: "select *, on_vacation(id) away from shops where id = $1",
  cart: `select i.qty, ${LISTING} from cart_items i join listings l on l.id = i.listing_id join shops s on s.id = l.shop_id order by s.name, l.kind = 'digital', i.added_at`,
  cartCount: "select count(*)::int n from cart_items",
  cartQty: "select qty from cart_items where listing_id = $1",
  checkout: "select *, (select count(*)::int from orders where checkout_id = c.id) orders from checkouts c where id = $1",
  buyerOrders: `${BUYER} where o.buyer_id = $1 and o.paid_at is not null order by o.no desc`,
  buyerOrder: `${BUYER} where o.id = $1`,
  refundOf: "select * from refunds where order_id = $1",
  certificatesOf: "select c.*, i.title from certificates c join order_items i on i.id = c.order_item_id where i.order_id = $1 and c.status <> 'void' order by i.title, edition_no",
  reviewedIn: "select r.order_item_id from reviews r join order_items i on i.id = r.order_item_id where i.order_id = $1",

  // Artist
  wallet: "select * from wallet()",
  sellerTodo: `${SELLER} where o.shop_id = $1 and (o.status in ('paid', 'preparing') or (o.status = 'disputed' and exists (select 1 from disputes d where d.order_id = o.id and d.shop_reply = ''))) order by o.ship_by`,
  sellerOrders: `${SELLER} where o.shop_id = $1 and o.paid_at is not null order by o.no desc`,
  sellerOrder: `${SELLER} where o.id = $1`,
  shipTo: "select * from ship_to($1)",
  myWorks: "select id, kind, title, story, medium, size, image, ai_use, price_satang, shipping_satang, edition_total, sold, status from listings where shop_id = $1 and status <> 'removed' order by created_at desc",
  bank: "select * from shop_private where shop_id = $1",
  payouts: "select * from payouts where shop_id = $1 order by requested_at desc",
  vacationDays: "select coalesce(sum(extract(epoch from ends_at - starts_at)) / 86400, 0)::float n from vacations where starts_at > clock() - interval '1 year'",
  tomorrow: "select clock() + interval '24 hours' t",

  // Admin
  payoutsTodo: "select p.*, s.name shop from payouts p join shops s on s.id = p.shop_id where p.status = 'requested' order by due_at",
  refundsTodo: "select r.*, o.no, b.name buyer from refunds r join orders o on o.id = r.order_id join people b on b.id = o.buyer_id where r.status = 'pending' order by r.created_at",
  disputesTodo: `${ADMIN} where o.status = 'disputed' order by o.no`,
  shopsTodo: "select s.*, b.bank_name, b.account_name, b.account_last4 from shops s join shop_private b on b.shop_id = s.id where s.status = 'in_review'",
  lateOrders: `${ADMIN} where (o.status in ('paid', 'preparing') and o.ship_by < clock()) or (o.status = 'shipped' and o.shipped_at < clock() - interval '14 days') order by o.no`,
  taxYear: "select tax_year($1::int) v",
  platform: "select legal_name, tax_id, address, form from platform",
  allDocs: "select * from documents order by issued_at desc, no desc limit 100",
  allOrders: `${ADMIN} order by o.no desc limit 200`,
  adminOrder: `${ADMIN} where o.id = $1`,
  allShops: "select s.*, on_vacation(s.id) away, (select count(*)::int from listings l where l.shop_id = s.id and l.status = 'active') works from shops s order by s.name",
  allWorks: "select l.id, l.title, l.image, l.status, s.name shop, l.price_satang from listings l join shops s on s.id = l.shop_id where l.status <> 'removed' order by s.name, l.title",
  withoutShop: "select * from people p where role = 'member' and not exists (select 1 from shops where id = p.id)",
  balances: "select account, sum(amount_satang)::int n from ledger group by 1",
  booksCheck: "select * from books_check()",
  lastEntries: "select txn, kind, min(at) at, json_agg(json_build_array(account, amount_satang) order by id) lines from ledger group by txn, kind order by max(id) desc limit 25",
};
