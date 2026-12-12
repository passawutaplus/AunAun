import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { tr } from "@/lib/i18n";
import { getRecentFollowers } from "@/server/queries/studio";
import { SC_LINKS } from "../routes";
import { useGreet } from "../shell/panels";
import PeopleRow from "../studio/PeopleRow";
import { SHELL } from "../text/shell";
import { ts } from "../text/studio";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/my-studio.css";
import "../styles/notifications.css";

/** How many people the page lists ("See all" of My Studio → People shows 3). */
export const PEOPLE_PAGE_LIMIT = 30;

/** My Studio → People → "See all" (/dashboard/people): the people who follow me, newest first, one per row. */
export default function StudioPeople() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="ms-wait" aria-busy="true" />;
  if (!user) return <Navigate to={`${SC_LINKS.login}?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <PeopleList uid={user.id} />;
}

function PeopleList({ uid }: { uid: string }) {
  const navigate = useNavigate();
  const people = useQuery({ queryKey: ["sc-studio-followers", uid, PEOPLE_PAGE_LIMIT], queryFn: () => getRecentFollowers(uid, PEOPLE_PAGE_LIMIT), staleTime: 60_000 });
  const greeting = useGreet();
  const list = people.data ?? [];

  const goBack = () => {
    if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else navigate(SC_LINKS.myStudio);
  };

  return (
    <main className="sc-main nf-m ms-ppl-page">
      <div className="nf-top">
        <button type="button" className="nf-back" aria-label={tr(SHELL.back)} onClick={goBack}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <h1>{ts("ppTitle")}</h1>
      </div>
      {people.isError ? (
        <p className="nf-none" role="alert">
          {ts("ppLoadFailed")}
        </p>
      ) : people.isPending ? (
        <div className="ms-wait" aria-busy="true" />
      ) : list.length ? (
        <div className="ms-ppl-list ms-ppl-col">
          {list.map((p) => (
            <PeopleRow key={p.user_id} person={p} onGreet={(el) => greeting.greet({ otherId: p.user_id }, el)} />
          ))}
        </div>
      ) : (
        <p className="nf-none">{ts("ppNone")}</p>
      )}
      {greeting.error ? (
        <div role="status" className="cd-say">
          {greeting.error}
        </div>
      ) : null}
    </main>
  );
}
