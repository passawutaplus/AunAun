import { Face } from "./face";
import { useEffect, useState } from "react";
import { useBackCloses } from "@/redesign/shell/panels";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import SharePanel from "@/redesign/work/SharePanel";
import "@/redesign/styles/work.css";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Btn, Card, Empty, here, Icon, useApp, useRows } from "./ui";
import { tx } from "./words";

/** Do it, or ask to sign in first and come back to this page. */
function useMine() {
  const { me, act, login } = useApp();
  return (work: (who: string) => Promise<unknown>, done: string) => (me ? act(() => work(me), done) : login(here(), work));
}

/** `on` = over a picture in a list, or beside the buy button; otherwise a button with the number beside it. */
export function Like({ l, on }: { l: Row; on?: "picture" | "bar" }) {
  const { m, me } = useApp();
  const mine = useMine();
  if (l.shop_id === me) return on || !l.likes ? null : <span className="likes"><Icon name="heart" />{l.likes}</span>;
  const press = () => mine((who) => m.call(who, "like_set", l.id, !l.liked), l.liked ? tx("เอาออกจากที่ถูกใจแล้ว", "Removed from your likes") : tx("ถูกใจแล้ว ดูได้ใน My Shopping", "Liked. Find it in My Shopping"));
  return (
    <button type="button" className={on === "picture" ? "heart" : on ? "counted" : "round soft counted"} aria-pressed={!!l.liked} aria-label={`Like ${l.title}${l.likes ? `, ${l.likes}` : ""}`} onClick={press}>
      <Icon name="heart" />{on !== "picture" && !!l.likes && <b>{l.likes}</b>}
    </button>
  );
}

/** The share panel is no dialog of its own: the keyboard goes in, stays in, and comes back; the phone's Back closes it. */
function Inside({ onClose }: { onClose: () => void }) {
  useBackCloses(true, onClose);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null, box = document.querySelector<HTMLElement>(".sh-box"), all = () => [...(box?.querySelectorAll<HTMLElement>("a[href], button, input") ?? [])].filter((x) => x.offsetParent);
    all()[0]?.focus();
    const keep = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const list = all(), at = list.indexOf(document.activeElement as HTMLElement), to = e.shiftKey ? (at <= 0 ? list.length - 1 : -1) : at < 0 || at === list.length - 1 ? 0 : -1;
      if (to >= 0) { e.preventDefault(); list[to]?.focus(); }
    };
    document.addEventListener("keydown", keep);
    return () => { document.removeEventListener("keydown", keep); from?.focus({ preventScroll: true }); };
  }, []);
  return null;
}

/** The main site's own share panel, with a link that opens for everyone. */
export function Share({ path, title, image }: { path: string; title: string; image: string }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="round soft" aria-label={`Share ${title}`} onClick={() => setOpen(true)}><Icon name="share" /></button>
      {open && <Inside onClose={() => setOpen(false)} />}
      {open && createPortal(<SharePanel url={`${location.origin}${path}`} title={title} image={image.startsWith("/") ? `${location.origin}${image}` : image} imageRatio={0.8} onClose={() => setOpen(false)} say={toast} />, document.querySelector(".sc-app") ?? document.body)}
    </>
  );
}

/** One button: the shop's new works and the artist's posts. `shop` = a row of the query "shop" or "myFollows". */
export function Follow({ shop }: { shop: Row }) {
  const { m, me } = useApp();
  const mine = useMine();
  if (shop.id === me) return null;
  const on = shop.following.length > 0;
  const set = async (who: string) => { for (const what of ["shop", "artist"]) if (shop.following.includes(what) === on) await m.call(who, "follow_set", shop.id, what, !on); };
  return <button type="button" className="btn ghost follow" aria-pressed={on} aria-label={`${on ? "Following" : "Follow"} ${shop.name}`} onClick={() => mine(set, on ? tx("เลิกติดตามแล้ว", "Unfollowed") : tx("ติดตามแล้ว มีงานหรือโพสต์ใหม่เราบอก", "Following. We tell you about new works and posts"))}><Icon name={on ? "check" : "plus"} />{on ? "Following" : "Follow"}</button>;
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
            <Follow shop={s} />
          </div>
        ))}
        {!shops.length && <p className="th">{tx("ยังไม่มี", "None yet")}</p>}
      </Card>
    </div>
  );
}
