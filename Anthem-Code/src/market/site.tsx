import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MARKET_LINKS } from "./flag";
import { Remote, type Query, type Row } from "./market";
import { baht, tx } from "./words";
import "./site.css";

/** The marketplace on the main site's own pages (preview builds only: whoever shows these checks MARKET_ON). */
const useMarket = (name: Query, arg: string) =>
  useQuery({ queryKey: ["market", name, arg], enabled: !!arg, staleTime: 60_000, retry: false, queryFn: () => new Remote().q(null, name, [arg]) }).data;

const gone = (l: Row) => l.edition_total != null && l.sold >= l.edition_total;

/** On a post: buy it here. On my own post that is not for sale yet: sell it. */
export function PostForSale({ post, own }: { post: string; own: boolean }) {
  const rows = useMarket("forPost", post);
  if (!rows) return null;
  if (!rows.length) return own ? <Link className="mk-buy" to={`${MARKET_LINKS.studio}/works?post=${post}`}><span><b>Sell this work</b><small>{tx("ลงขายใน Marketplace", "In the Marketplace")}</small></span></Link> : null;
  return <>{rows.map((l) => (
    <Link key={l.id} className="mk-buy" to={`${MARKET_LINKS.shop}/work/${l.id}`}>
      <span><b>{gone(l) ? "Sold" : "Buy this work"}</b><small>{l.title} · {baht(l.price_satang)}</small></span><i aria-hidden="true">→</i>
    </Link>
  ))}</>;
}

/** On a profile: the person's shop. */
export function ProfileShop({ handle }: { handle: string }) {
  const shop = useMarket("shopOfProfile", handle)?.[0];
  return shop ? <Link className="mk-buy" to={`${MARKET_LINKS.shop}/shop/${shop.id}`}><span><b>Shop</b><small>{shop.name} · {shop.works} works</small></span><i aria-hidden="true">→</i></Link> : null;
}

/** In My Studio: the way to selling. */
export const StudioShop = () => (
  <Link className="mk-buy" to={MARKET_LINKS.studio}><span><b>My Shop</b><small>{tx("ขายงาน ออเดอร์ และเงินของคุณ", "Sell your works, orders and money")}</small></span><i aria-hidden="true">→</i></Link>
);

/** On the Help page: buying and selling, in pictures. */
export const HelpMarket = () => (
  <Link className="mk-buy" to={`${MARKET_LINKS.shop}/rules`}><span><b>Buying and selling art</b><small>{tx("จ่ายเงิน ส่งของ คืนเงิน และขายงาน", "Paying, shipping, refunds and selling")}</small></span><i aria-hidden="true">→</i></Link>
);
