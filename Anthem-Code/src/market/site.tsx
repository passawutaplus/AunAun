import { spread } from "./options";
import { useEffect, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Face } from "./face";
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
      <span><b>{gone(l) ? "Sold" : "Buy this work"}</b><small>{l.title} · {spread(l) && "from "}{baht(l.price_satang)}</small></span><i aria-hidden="true">→</i>
    </Link>
  ))}</>;
}

/** On a profile: does this person have an open shop with something in it? Then the profile gets a Store tab. Shows nothing itself. */
export function ProfileShop({ handle, onFound }: { handle: string; onFound: () => void }) {
  const n = useMarket("shopOfProfile", handle)?.[0]?.works ?? 0;
  useEffect(() => { if (n) onFound(); }, [n]);
  return null;
}
const Stars = ({ n }: { n: number }) => <span className="mk-stars" role="img" aria-label={`${Number(n.toFixed(1))} of 5`} style={{ "--on": `${n * 20}%` } as CSSProperties}>★★★★★</span>;
/** The Store tab: a look at the shop. Four rows of works, then what buyers said; the rest is in the shop itself. */
export function ProfileShopTab({ handle, own }: { handle: string; own: boolean }) {
  const shop = useMarket("shopOfProfile", handle)?.[0];
  const all = useMarket("worksOfShop", shop?.id ?? "");
  const reviews = useMarket("reviewsOfShop", shop?.id ?? "") ?? [];
  if (!shop || !all) return null;
  // Pinned by the artist, in the order they pinned them, then the newest.
  const at = (l: Row) => (l.pinned_at ? +new Date(l.pinned_at) : Infinity);
  const rows = [...all].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
  const page = `${MARKET_LINKS.shop}/shop/${shop.id}`;
  return (
    <div className="mk-shop">
      {own && <Link className="mk-shop-own" to={MARKET_LINKS.studio}>Manage store</Link>}
      <div className="mk-shop-grid">{rows.slice(0, 12).map((l) => (
        <Link key={l.id} to={`${MARKET_LINKS.shop}/work/${l.id}`}><span><img src={l.image} alt="" loading="lazy" /></span><b>{l.title}</b><small>{gone(l) ? "Sold" : `${spread(l) ? "from " : ""}${baht(l.price_satang)}`}</small></Link>
      ))}</div>
      <Link className="mk-shop-all" to={page}>{rows.length > 1 ? `See all ${rows.length} works` : "View shop"}</Link>
      {!!reviews.length && (
        <section>
          <h2>Reviews <small><Stars n={reviews.reduce((n, r) => n + r.stars, 0) / reviews.length} /> {(reviews.reduce((n, r) => n + r.stars, 0) / reviews.length).toFixed(1)} ({reviews.length})</small></h2>
          <ul>{reviews.slice(0, 4).map((r) => <li key={r.order_item_id}><span className="mk-by"><Face src={r.avatar} name={r.buyer_name} /><b>{r.buyer_name}</b></span><Stars n={r.stars} />{r.body && <p>{r.body}</p>}{!!r.media?.length && <Link to={page} className="mk-seen" aria-label={`${r.media.length} pictures`}>{r.media.slice(0, 4).map((x: Row) => <img key={x.id} src={x.thumb} alt="" loading="lazy" />)}</Link>}<small>{r.title}</small></li>)}</ul>
          {reviews.length > 4 && <Link className="mk-shop-own" to={page}>All reviews</Link>}
        </section>
      )}
    </div>
  );
}

/** In My Studio: the way to selling. */
export const StudioShop = () => (
  <Link className="mk-buy" to={MARKET_LINKS.studio}><span><b>My Store</b><small>{tx("ขายงาน ออเดอร์ และเงินของคุณ", "Sell your works, orders and money")}</small></span><i aria-hidden="true">→</i></Link>
);

/** On the Help page: buying and selling, in pictures. */
export const HelpMarket = () => (
  <Link className="mk-buy" to={`${MARKET_LINKS.shop}/rules`}><span><b>Buying and selling art</b><small>{tx("จ่ายเงิน ส่งของ คืนเงิน และขายงาน", "Paying, shipping, refunds and selling")}</small></span><i aria-hidden="true">→</i></Link>
);
