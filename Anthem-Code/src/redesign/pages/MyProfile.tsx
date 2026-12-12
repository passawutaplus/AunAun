import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useFollowState } from "@/hooks/useFollow";
import { imageLoadingProps, proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { displayProfileAddress } from "@/lib/profileAddress";
import { SC_LINKS } from "../routes";
import { instagramHandle, instagramUrl, mailUrl, websiteLabel, websiteUrl } from "../lib/contactLinks";
import EmptyNote from "../main/EmptyNote";
import ScLoader from "../main/ScLoader";
import { profileHref } from "../main/useCreators";
import AboutPanel from "../profile/AboutPanel";
import { ProfileCover, SocialIcons } from "../profile/ProfileExtras";
import { hasSocials, socialsOf } from "../profile/socials";
import MyEvents from "../profile/MyEvents";
import MyFollowing from "../profile/MyFollowing";
import MySaved from "../profile/MySaved";
import { count, toTile, toolsOf, type Tile } from "../profile/tiles";
import { useMyCatalogs, useMyProfile, useMyWorks } from "../profile/useMyProfile";
import { usePageSeo } from "../lib/usePageSeo";
import { PinMark } from "../studio/StudioWorks";
import LoadError from "../shell/LoadError";
import { tp, type ProfKey } from "../text/profile";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/profile.css";
import "../styles/my-profile.css";
import "../styles/work.css";
import SharePanel from "../work/SharePanel";

type Tab = "works" | "saved" | "events" | "following" | "about";
const TABS: ReadonlyArray<[Tab, ProfKey]> = [
  ["works", "pfTabWorks"],
  ["saved", "mpTabSaved"],
  ["events", "pfTabEvents"],
  ["following", "mpTabFollowing"],
  ["about", "pfTabAbout"],
];

/** Old tab names of `?tab=`: collections → Saved, designers (people I follow) → Following, inspire (mood boards, cut) → Saved. */
const OLD_TAB: Record<string, Tab> = { collections: "saved", designers: "following", inspire: "saved" };

/** Old URLs that land on a tab: /portfolio/saved and /collections → Saved, /portfolio/followers → Following. */
const tabOfPath = (path: string): Tab => (/^\/(portfolio\/saved|collections)\/?$/.test(path) ? "saved" : /^\/portfolio\/followers\/?$/.test(path) ? "following" : "works");

/** `/portfolio` — my own profile (mock MyProfile.dc.html, which must match Profile). */
export default function MyProfilePage() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="pf-wait" aria-busy="true" />;
  if (!user) return <Navigate to={`${SC_LINKS.login}?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <MyProfileView uid={user.id} />;
}

function MyProfileView({ uid }: { uid: string }) {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const profile = useMyProfile(uid);
  const p = profile.data ?? null;
  const counts = useFollowState(uid);
  const { q: worksQ, lock } = useMyWorks(uid);
  const { q: catalogsQ, setPublic: setCatalogPublic } = useMyCatalogs(uid);
  const works = useMemo(() => worksQ.data ?? [], [worksQ.data]);
  const catalogs = useMemo(() => (catalogsQ.data ?? []).filter((c) => c.title), [catalogsQ.data]);
  const [cat, setCat] = useState("all");

  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);
  const say = useCallback((t: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const askedRaw = params.get("tab");
  const asked = askedRaw ? OLD_TAB[askedRaw] ?? askedRaw : null;
  const tab: Tab = asked && TABS.some(([t]) => t === asked) ? (asked as Tab) : tabOfPath(location.pathname);
  const pickTab = (t: Tab) => {
    const next = new URLSearchParams(params);
    if (t === tabOfPath(location.pathname)) next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true });
  };

  const name = p?.display_name?.trim() || p?.username || "";
  const handle = p?.username ?? "";
  // Only the owner sees this page: never indexed; the public one is /@handle.
  usePageSeo({ title: name || "My Profile", path: location.pathname, noindex: true });

  const current = catalogs.find((k) => k.id === cat) ?? null;
  const tiles = useMemo(() => {
    // Works come in the profile order: pinned first, numbered like the old site (pinned in My Studio › Works).
    let pins = 0;
    const all = works.map((w) => {
      const t = toTile(w);
      const pin = w.is_pinned ? ++pins : 0;
      return t ? { ...t, locked: w.status === "Private", pin } : null;
    }).filter((t): t is MyTile => !!t);
    if (!current) return all;
    const byId = new Map(all.map((t) => [t.id, t]));
    return current.projectIds.map((id) => byId.get(id)).filter((t): t is MyTile => !!t);
  }, [works, current]);

  // Share profile (owner 2026-12-11): the same share sheet as works and events.
  // Declared before the early returns so hooks run in the same order every render.
  const [shareOpen, setShareOpen] = useState(false);

  if (profile.isPending) return <div className="pf-wait" aria-busy="true" />;
  if (profile.isError && !p) {
    return (
      <main className="sc-main pf-m mp-m">
        <LoadError onRetry={() => void profile.refetch()} />
      </main>
    );
  }

  const cats = p?.sc_categories ?? [];
  const city = p ? displayProfileAddress(p.profile_address, p.location, "short") : "";
  const meta = [cats.join(" · "), city].filter(Boolean).join(" · ");
  const bio = p?.bio?.trim() ?? "";
  const ig = instagramUrl(p?.instagram);
  const web = websiteUrl(p?.website);
  const mail = mailUrl(p?.contact_email);
  const socials = socialsOf(p);
  const avatar = proxiedImageUrl(p?.avatar_url, 256);
  const publicHref = profileHref({ user_id: uid, username: handle || null });

  const share = () => setShareOpen(true);

  const toggleLock = (t: MyTile) => {
    lock.mutate({ id: t.id, locked: !t.locked });
    say(t.locked ? tp("mpShown") : tp("mpLocked"));
  };

  const toggleCatalog = () => {
    if (!current) return;
    setCatalogPublic.mutate({ id: current.id, isPublic: !current.isPublic });
    say(tp(current.isPublic ? "mpCatHidden" : "mpCatShown", { title: current.title }));
  };

  return (
    <main className="sc-main pf-m mp-m">
      <ProfileCover url={p?.cover_url} phoneUrl={p?.cover_phone_url} />
      <div className="pf-grid">
        <aside aria-label={tp("mpAside")} className="pf-aside">
          {avatar ? <img alt="" src={avatar} width={112} height={112} className="pf-av" /> : <span aria-hidden="true" className="pf-av" />}
          <h1 className="pf-name">{name}</h1>
          {handle ? <span className="pf-handle">@{handle}</span> : null}
          {meta ? <p className="pf-meta">{meta}</p> : null}
          <div className="pf-stats">
            <button type="button" onClick={() => pickTab("works")}>
              <b>{count(works.length)}</b>{tp("pfWorks", { n: works.length })}
            </button>
            <div>
              <b>{count(counts.followers)}</b>{tp("pfFollowers", { n: counts.followers })}
            </div>
            <button type="button" onClick={() => pickTab("following")}>
              <b>{count(counts.following)}</b>{tp("pfFollowing")}
            </button>
          </div>
          {bio ? <p className="mp-bio">{bio}</p> : null}
          <div className="pf-acts mp-acts">
            {/* The mock opens My Studio → Profile; that page comes in step 10. */}
            <Link to={`${SC_LINKS.myStudio}?tab=profile`} className="mp-edit">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
              {tp("mpEdit")}
            </Link>
            <button type="button" className="mp-share" onClick={share} aria-label={tp("mpShare")}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1" /></svg>
              <span>{tp("mpShare")}</span>
            </button>
          </div>
          {ig || mail || web || hasSocials(socials) ? (
            <div className="pf-cc-row">
              {ig ? (
                <a href={ig} target="_blank" rel="noopener noreferrer" className="pf-cc" aria-label={`Instagram @${instagramHandle(p?.instagram)}`} title={`Instagram @${instagramHandle(p?.instagram)}`}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.6" /><path d="M16.8 7.2h.01" strokeWidth="2" /></svg>
                </a>
              ) : null}
              {mail ? (
                <a href={mail} className="pf-cc" aria-label={tp("pfEmail")} title={tp("pfEmail")}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3.5 6.5l8.5 6.5 8.5-6.5" /></svg>
                </a>
              ) : null}
              {web ? (
                <a href={web} target="_blank" rel="noopener noreferrer" className="pf-cc" aria-label={websiteLabel(p?.website)} title={websiteLabel(p?.website)}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" /></svg>
                </a>
              ) : null}
              <SocialIcons s={socials} />
            </div>
          ) : null}
          <Link to={publicHref} className="mp-public">
            {tp("mpPublicView")}
          </Link>
        </aside>

        <section aria-label={tp("mpMine")} className="pf-card">
          <nav aria-label={tp("pfSections")} className="pf-tabs mp-tabs">
            {TABS.map(([t, label]) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => pickTab(t)} data-tab={t}>
                {tp(label)}
              </button>
            ))}
          </nav>

          {tab === "works" ? (
            <>
              {catalogs.length ? (
                <div className="pf-chips">
                  {[{ id: "all", title: tp("pfAll") }, ...catalogs].map((k) => (
                    <button key={k.id} type="button" aria-pressed={cat === k.id} onClick={() => setCat(k.id)}>
                      {k.title}
                    </button>
                  ))}
                </div>
              ) : null}
              {current ? (
                <div className="mp-catbar">
                  <span className="mp-catbar-name">{current.title}</span>
                  <span className="mp-n">{tp("pfWorksN", { n: count(current.projectIds.length) })}</span>
                  <span className="mp-grow" />
                  <button
                    type="button"
                    className="mp-pill mp-pill-white"
                    aria-pressed={current.isPublic}
                    title={current.isPublic ? tp("mpCatSeenHide") : tp("mpOnlyYouShow")}
                    onClick={toggleCatalog}
                  >
                    {current.isPublic ? tp("mpPublic") : tp("mpPrivate")}
                  </button>
                </div>
              ) : null}
              <MyPin tiles={tiles} onLock={toggleLock} />
              {worksQ.isPending ? (
                <ScLoader label={tp("pfLoadingWorks")} />
              ) : worksQ.isError && !worksQ.data ? (
                <LoadError onRetry={() => void worksQ.refetch()} />
              ) : !tiles.length ? (
                current ? (
                  <EmptyNote text={tp("mpCatEmpty", { title: current.title })} action={{ label: tp("mpArrange"), to: `${SC_LINKS.myStudio}?tab=catalogs` }} />
                ) : (
                  <EmptyNote text={tp("pfNoWorksSelf")} action={{ label: tp("pfUpload"), to: SC_LINKS.upload }} />
                )
              ) : null}
            </>
          ) : null}

          {tab === "saved" ? <MySaved uid={uid} say={say} /> : null}
          {tab === "events" ? <MyEvents uid={uid} say={say} /> : null}
          {tab === "following" ? <MyFollowing uid={uid} /> : null}

          {tab === "about" ? (
            <AboutPanel
              bio={bio}
              cats={cats}
              tools={p?.skills?.length ? p.skills.join(", ") : toolsOf(works.filter((w) => w.status === "Published"))}
              city={city}
              followers={counts.followers}
              ig={ig}
              web={web}
              mail={mail}
              instagram={p?.instagram ?? null}
              website={p?.website ?? null}
              email={p?.contact_email ?? null}
              socials={socials}
              cvUserId={uid}
              cvOwner
            />
          ) : null}
        </section>
      </div>
      {toast ? (
        <div role="status" className="mp-toast">
          {toast}
        </div>
      ) : null}
      {shareOpen ? (
        <SharePanel url={window.location.origin + publicHref} title={name} image={p?.avatar_url ?? ""} imageRatio={1} onClose={() => setShareOpen(false)} say={say} />
      ) : null}
    </main>
  );
}

type MyTile = Tile & { locked: boolean; pin: number };

/** My works: each opens over this page; the corner button is the globe (shown) / lock (only me). */
function MyPin({ tiles, onLock }: { tiles: MyTile[]; onLock: (t: MyTile) => void }) {
  const location = useLocation();
  const linkState = useMemo(() => ({ backgroundLocation: location, scList: tiles.map((t) => t.id) }), [location, tiles]);
  return (
    <div className="pf-pin">
      {tiles.map((t, i) => {
        const style: CSSProperties = { aspectRatio: String(t.ratio ?? 1) };
        const label = t.locked ? tp("mpOnlyYouShow") : tp("mpSeenLock");
        return (
          <div key={t.id} className="pf-tile" style={style}>
            <img
              data-sc-work=""
              className="pf-art"
              src={proxiedImageUrl(t.cover, 640)}
              srcSet={proxiedImageSrcSet(t.cover, [384, 640, 828, 1080]) || undefined}
              sizes="(max-width: 600px) 50vw, 30vw"
              alt=""
              {...imageLoadingProps(i === 0 ? "high" : i < 6 ? "eager" : "lazy")}
              style={t.ratio ? undefined : { objectFit: "contain" }}
            />
            <span className="pf-art pf-shade" aria-hidden="true" />
            <Link to={`/showcase/${t.id}`} state={linkState} aria-label={tp("pfOpen", { title: t.title })} className="pf-open" />
            {t.pin ? <PinMark n={t.pin} /> : null}
            <span className="pf-tt">
              <b>{t.title}</b>
              {t.cat ? <span>{t.cat}</span> : null}
            </span>
            <button type="button" className="pf-sv mp-vis" aria-pressed={!t.locked} aria-label={label} title={label} data-locked={t.locked ? "" : undefined} onClick={() => onLock(t)}>
              {t.locked ? (
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9.5" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              ) : (
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" /></svg>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}
