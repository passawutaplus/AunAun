import { Face } from "./face";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import SharePanel from "@/redesign/work/SharePanel";
import "@/redesign/styles/work.css";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Btn, Card, Empty, Icon, Info, useApp, useRows } from "./ui";
import { tx } from "./words";

/** Do it, or ask to sign in first and come back to this page. */
function useMine() {
  const { me, act, login } = useApp();
  return (work: () => Promise<unknown>, done: string) => (me ? act(work, done) : login(location.pathname));
}

/** `on` = over a picture in a list, or beside the buy button; otherwise a button with the number beside it. */
export function Like({ l, on }: { l: Row; on?: "picture" | "bar" }) {
  const { m, me } = useApp();
  const mine = useMine();
  if (l.shop_id === me) return on || !l.likes ? null : <span className="likes"><Icon name="heart" />{l.likes}</span>;
  const press = () => mine(() => m.call(me, "like_set", l.id, !l.liked), l.liked ? tx("เอาออกจากที่ถูกใจแล้ว", "Removed from your likes") : tx("ถูกใจแล้ว ดูได้ใน My Shopping", "Liked. Find it in My Shopping"));
  return (
    <button type="button" className={on === "picture" ? "heart" : on ? "counted" : "round soft counted"} aria-pressed={!!l.liked} aria-label={`Like ${l.title}${l.likes ? `, ${l.likes}` : ""}`} onClick={press}>
      <Icon name="heart" />{on !== "picture" && !!l.likes && <b>{l.likes}</b>}
    </button>
  );
}

/** The main site's own share panel, with a link that opens for everyone. */
export function Share({ path, title, image }: { path: string; title: string; image: string }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="round soft" aria-label={`Share ${title}`} onClick={() => setOpen(true)}><Icon name="share" /></button>
      {open && createPortal(<SharePanel url={`${location.origin}${path}`} title={title} image={image.startsWith("/") ? `${location.origin}${image}` : image} imageRatio={0.8} onClose={() => setOpen(false)} say={toast} />, document.querySelector(".sc-app") ?? document.body)}
    </>
  );
}

/** `shop` = a row of the query "shop" or "myFollows". */
export function Follow({ shop, what }: { shop: Row; what: "shop" | "artist" }) {
  const { m, me } = useApp();
  const mine = useMine();
  if (shop.id === me) return null;
  const on = shop.following.includes(what);
  const name = what === "shop" ? "shop" : "artist";
  const done = on ? tx("เลิกติดตามแล้ว", "Unfollowed") : what === "shop" ? tx("ติดตามร้านแล้ว มีงานใหม่เราบอก", "Following. We tell you about new works") : tx("ติดตามศิลปินแล้ว เห็นโพสต์ใน Following", "Following. Their posts show in Following");
  return <button type="button" className="btn ghost follow" aria-pressed={on} onClick={() => mine(() => m.call(me, "follow_set", shop.id, what, !on), done)}><Icon name={on ? "check" : "plus"} />{on ? `Following ${name}` : `Follow ${name}`}</button>;
}

/** My Shopping: what I like and whom I follow. */
export function Likes({ grid }: { grid: (rows: Row[]) => React.ReactNode }) {
  const { me, go } = useApp();
  const works = useRows("myLikes", [me]);
  const shops = useRows("myFollows", [me]);
  if (!works || !shops) return null;
  if (!works.length && !shops.length) return <Empty text={tx("กดหัวใจที่งาน หรือกดติดตามร้าน แล้วจะมาอยู่ที่นี่", "Tap a heart on a work, or follow a shop, and it shows up here")} action={<Btn onClick={() => go(MARKET_LINKS.shop)}>Browse works</Btn>} />;
  return (
    <div className="stack">
      <Card title="Liked works">{works.length ? grid(works) : <p className="th">{tx("ยังไม่มี", "None yet")}</p>}</Card>
      <Card title="Following" info="follows">
        {shops.map((s) => (
          <div className="line followed" key={s.id}>
            <Face look="face-s" src={s.avatar} name={s.name} />
            <div><Link to={`${MARKET_LINKS.shop}/shop/${s.id}`}><b>{s.name}</b></Link><small>{s.works} works{s.away && ` · ${tx("พักร้อน", "on vacation")}`}</small></div>
            <div className="acts"><Follow shop={s} what="shop" /><Follow shop={s} what="artist" /></div>
          </div>
        ))}
        {!shops.length && <p className="th">{tx("ยังไม่มี", "None yet")}</p>}
      </Card>
    </div>
  );
}

/** The person behind the shop, on SAMECOR. */
export const Artist = ({ shop }: { shop: Row }) => (
  <section className="card artist">
    <Face look="face-s" src={shop.avatar} name={shop.name} />
    <div><span className="lab">Artist<Info about="follows" /></span>{shop.profile ? <Link className="link" to={`/@${shop.profile}`}>@{shop.profile}</Link> : <b className="cut">@{shop.handle}</b>}{!!shop.fans && <small>{shop.fans} {shop.fans > 1 ? "followers" : "follower"}</small>}</div>
    <Follow shop={shop} what="artist" />
  </section>
);
