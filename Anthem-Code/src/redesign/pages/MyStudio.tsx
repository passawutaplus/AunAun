import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useFollowState } from "@/hooks/useFollow";
import { getStudioEvents, type StudioWork } from "@/server/queries/studio";
import FirstWorkCard from "../firstwork/FirstWorkCard";
import { isFirstWorkOff } from "../firstwork/firstWork";
import ScLoader from "../main/ScLoader";
import { useMyCatalogs } from "../profile/useMyProfile";
import { MARKET_ON } from "@/market/flag";
import { SC_LINKS } from "../routes";
import { onEscape } from "../shell/panels";
import { usePageSeo } from "../lib/usePageSeo";
import LoadError from "../shell/LoadError";
import { ts, type StudioKey } from "../text/studio";
import StudioCatalogs from "../studio/StudioCatalogs";
import StudioDocuments from "../studio/StudioDocuments";
import StudioEvents from "../studio/StudioEvents";
import StudioInsights from "../studio/StudioInsights";
import StudioOverview, { type StudioTab } from "../studio/StudioOverview";
import StudioProfile from "../studio/StudioProfile";
import StudioWorks from "../studio/StudioWorks";
import { useDeleteWork, useStudioProfile, useStudioWorks } from "../studio/useStudio";
import "../styles/first-work.css";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/profile.css";
import "../styles/my-studio.css";

/** Marketplace preview. Not in samecor.com's build. */
const StudioShop = MARKET_ON ? lazy(() => import("@/market/site").then((m) => ({ default: m.StudioShop }))) : null;

const TABS: ReadonlyArray<readonly [StudioTab, StudioKey]> = [
  ["overview", "msTabOverview"],
  ["profile", "msTabProfile"],
  ["works", "msTabWorks"],
  ["event", "msTabEvent"],
  ["catalogs", "msTabCatalogs"],
  ["documents", "msTabDocuments"],
  ["insights", "msTabInsights"],
];
const isTab = (v: string | null): v is StudioTab => !!v && TABS.some(([k]) => k === v);

/** Old URLs of the old studio land on the matching tab. */
const PATH_TAB: Record<string, StudioTab> = {
  "/dashboard/projects": "works",
  "/portfolio/manage": "works",
  "/dashboard/catalogs": "catalogs",
  "/dashboard/insights": "insights",
  "/dashboard/exhibition": "event",
  // Quotations / invoices / receipts (owner 2026-11-28; old "เอกสารและรายรับ").
  "/dashboard/documents": "documents",
  "/dashboard/billing": "documents",
};

export const studioHref = (tab: StudioTab) => (tab === "overview" ? SC_LINKS.myStudio : `${SC_LINKS.myStudio}?tab=${tab}`);

/** `/dashboard` — My Studio, the back office: profile, works, events, catalogs, numbers (mock MyStudio.dc.html). */
export default function MyStudioPage() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="ms-wait" aria-busy="true" />;
  if (!user) return <Navigate to={`${SC_LINKS.login}?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <MyStudioView uid={user.id} />;
}

function MyStudioView({ uid }: { uid: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const param = params.get("tab");
  const tab: StudioTab = isTab(param) ? param : PATH_TAB[location.pathname.replace(/\/+$/, "")] ?? "overview";
  const goTab = useCallback((t: StudioTab) => navigate(studioHref(t), { replace: true, preventScrollReset: true }), [navigate]);

  const profileQ = useStudioProfile(uid);
  const profile = profileQ.data ?? null;
  const worksQ = useStudioWorks(uid);
  const works = worksQ.data ?? [];
  const counts = useFollowState(uid);
  const catalogsQ = useMyCatalogs(uid).q;
  const catalogs = catalogsQ.data ?? [];
  const events = useQuery({ queryKey: ["sc-studio-events", uid], queryFn: () => getStudioEvents(uid), enabled: tab === "event", staleTime: 30_000 });
  const del = useDeleteWork(uid);
  const [confirm, setConfirm] = useState<StudioWork | null>(null);
  useEffect(() => (confirm ? onEscape(() => setConfirm(null)) : undefined), [confirm]);

  // Profile saved and no work yet: one reminder to post the first one (owner 2026-12-22).
  const [firstWork, setFirstWork] = useState<{ category: string | null } | null>(null);

  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);
  const say = useCallback((t: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const handle = profile?.username ?? "";
  // The back office: only the owner sees it, never indexed.
  usePageSeo({ title: "My Studio", path: location.pathname, noindex: true });

  // A tab that could not load shows the retry box, never an empty form or list (the Profile tab would save over it).
  const baseFailed = (profileQ.isError && !profileQ.data) || (worksQ.isError && !worksQ.data);
  const retryBase = () => {
    if (profileQ.isError) void profileQ.refetch();
    if (worksQ.isError) void worksQ.refetch();
  };

  return (
    <main className="sc-main pf-m ms-m">
      <div className="pf-grid">
        <aside aria-label={ts("msTitle")} className="ms-aside">
          <h1>{ts("msTitle")}</h1>
          {handle ? <p>@{handle}</p> : null}
          <div className="ms-aside-btns">
            <Link to={SC_LINKS.upload} className="ms-hb2 ms-hb2-ink ms-new-work">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              {ts("msNewWork")}
            </Link>
            <Link to={SC_LINKS.eventNew} className="ms-hb2 ms-hb2-soft">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
                <path d="M3.5 10h17M8 3v4M16 3v4" />
              </svg>
              {ts("stPostEvent")}
            </Link>
          </div>
          {StudioShop ? <Suspense><StudioShop /></Suspense> : null}
        </aside>

        <section aria-label={ts("msTitle")} className="ms-card">
          <nav aria-label={ts("msSections")} className="ms-tabs">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => goTab(k)}>
                {ts(label)}
              </button>
            ))}
          </nav>

          {profileQ.isPending || worksQ.isPending ? (
            <ScLoader label={ts("stLoading")} />
          ) : baseFailed ? (
            <LoadError onRetry={retryBase} />
          ) : tab === "overview" ? (
            <StudioOverview uid={uid} profile={profile} works={works} followers={counts.followers} goTab={goTab} />
          ) : tab === "profile" ? (
            <StudioProfile
              key={profile?.user_id ?? "none"}
              uid={uid}
              profile={profile}
              say={say}
              onSaved={(cats) => {
                if (worksQ.isSuccess && !works.length && !isFirstWorkOff(uid)) setFirstWork({ category: cats[0] ?? null });
              }}
            />
          ) : tab === "works" ? (
            <StudioWorks uid={uid} works={works} onDelete={setConfirm} say={say} />
          ) : tab === "event" ? (
            events.isPending ? (
              <ScLoader label={ts("stLoading")} />
            ) : events.isError && !events.data ? (
              <LoadError onRetry={() => void events.refetch()} />
            ) : (
              <StudioEvents events={events.data ?? []} />
            )
          ) : tab === "catalogs" ? (
            catalogsQ.isPending ? (
              <ScLoader label={ts("stLoading")} />
            ) : catalogsQ.isError && !catalogsQ.data ? (
              <LoadError onRetry={() => void catalogsQ.refetch()} />
            ) : (
              <StudioCatalogs uid={uid} catalogs={catalogs} works={works} say={say} />
            )
          ) : tab === "documents" ? (
            <StudioDocuments uid={uid} say={say} />
          ) : (
            <StudioInsights uid={uid} works={works} />
          )}
        </section>
      </div>

      {confirm ? (
        <div className="ms-veil">
          <div aria-hidden="true" className="ms-veil-hit" onClick={() => setConfirm(null)} />
          {/* The mock deletes at once; a work and its pictures cannot come back, so it asks first (question for the owner/Beam). */}
          <div className="ms-box" role="dialog" aria-modal="true" aria-labelledby="ms-del-h">
            <h2 id="ms-del-h">{ts("stDelTitle", { title: confirm.title?.trim() || ts("stUntitled") })}</h2>
            <p>{ts("msDelNote")}</p>
            <div className="ms-box-row">
              <button type="button" className="ms-btn-line" autoFocus onClick={() => setConfirm(null)}>
                {ts("stCancel")}
              </button>
              <button
                type="button"
                className="ms-btn-ink ms-btn-del"
                onClick={() => {
                  const w = confirm;
                  setConfirm(null);
                  del.mutate(w.id, { onSuccess: () => say(ts("stDeleted")), onError: () => say(ts("stDelFailed")) });
                }}
              >
                {ts("stDelete")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {firstWork ? <FirstWorkCard category={firstWork.category} onClose={() => setFirstWork(null)} /> : null}

      {toast && !firstWork ? (
        <div role="status" className="ms-toast">
          {toast}
        </div>
      ) : null}
    </main>
  );
}
