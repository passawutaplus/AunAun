import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { loginHref } from "../lib/loginHref";
import { againPercent } from "./momentLimits";
import { useMomentActions, useMomentStats, useMomentWall } from "./useEventMoments";
import MomentCard, { MomentThumb, personName } from "./MomentCard";
import MomentViewer from "./MomentViewer";
import MomentPeek from "./MomentPeek";
import "../styles/peek.css";
import ShareMoment from "./ShareMoment";
import { momentErrorText } from "@/server/mutations/eventMoments";
import type { EventMoment, MomentSort } from "@/server/queries/eventMoments";
import "../styles/moments.css";
import { enLang, u, type UIKey } from "../text/ui";

const FILTERS: { key: MomentSort; label: UIKey }[] = [
  { key: "latest", label: "moAll" },
  { key: "videos", label: "moVideos" },
  { key: "appreciated", label: "moPopular" },
];

type Props = { eventId: string; isOwner: boolean; say: (t: string) => void };

/**
 * "Moments" under an event that has started (owner 2026-12-06, design F): a wall of pictures and short clips from people
 * who went. No stars. Header numbers: moments from visitors, % would go again. Tap a card to open it as a plate.
 */
export default function EventMoments({ eventId, isOwner, say }: Props) {
  const { user } = useAuth();
  const [sort, setSort] = useState<MomentSort>("latest");
  const [open, setOpen] = useState<number | null>(null);
  const [peek, setPeek] = useState<number | null>(null);
  const [share, setShare] = useState(false);
  const stats = useMomentStats(eventId).data;
  const wall = useMomentWall(eventId, sort);
  const top = useMomentWall(eventId, "appreciated");
  const { appreciate, report, remove, refresh } = useMomentActions(eventId);

  const rows = useMemo(() => wall.data?.pages.flatMap((p) => p.rows) ?? [], [wall.data]);
  const people = useMemo(() => Object.assign({}, ...(wall.data?.pages.map((p) => p.people) ?? []), ...(top.data?.pages.map((p) => p.people) ?? [])), [wall.data, top.data]);
  const best = useMemo(() => (top.data?.pages[0]?.rows ?? []).filter((m) => m.appreciate_count > 0).slice(0, 3), [top.data]);
  const pct = stats ? againPercent(stats.againYes, stats.againTotal) : null;
  const index = (m: EventMoment) => rows.findIndex((r) => r.id === m.id);

  // Links from notifications: ?moment=share opens the share sheet, ?moment=<id> opens that moment.
  const [params, setParams] = useSearchParams();
  const want = params.get("moment");
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!want || wall.isLoading) return;
    const done = () => {
      const next = new URLSearchParams(params);
      next.delete("moment");
      setParams(next, { replace: true });
    };
    box.current?.scrollIntoView({ block: "start" });
    if (want === "share") {
      if (user) setShare(true);
      done();
      return;
    }
    const i = rows.findIndex((r) => r.id === want);
    if (i >= 0) setOpen(i);
    else if (want) say(u("moGone"));
    done();
  }, [want, wall.isLoading, rows, user, params, setParams, say]);

  const needLogin = () => say(u("moLogin"));
  const doAppreciate = (m: EventMoment) => {
    if (!user) return needLogin();
    appreciate.mutate(m, { onError: (e) => say(momentErrorText(e)) });
  };
  /** Two taps: only ever adds ♡ (a second double tap does not take it away). */
  const doLike = (m: EventMoment) => {
    if (!user) {
      needLogin();
      return false;
    }
    if (!m.appreciated) doAppreciate(m);
    return true;
  };
  const doReport = (m: EventMoment) => {
    if (!user) return needLogin();
    report.mutate(m.id, { onSuccess: () => say(u("moReported")), onError: (e) => say(momentErrorText(e)) });
  };
  const doRemove = (m: EventMoment) => {
    remove.mutate(m.id, {
      onSuccess: () => {
        setOpen(null);
        say(u("moDeleted"));
      },
      onError: (e) => say(momentErrorText(e)),
    });
  };

  const empty = !wall.isLoading && !rows.length;
  // The SQL is not installed yet (or the call failed): show nothing instead of a broken block.
  if (wall.isError) return null;

  return (
    <section ref={box} id="moments" className="mo" aria-labelledby="mo-h">
      <div className="mo-hd">
        <div>
          <h2 id="mo-h" lang={enLang()}>
            {u("moTitle")}
          </h2>
          {/* The numbers sit under the title instead of the lead line and a separate box (owner 2026-12-12). */}
          {stats && stats.moments > 0 ? (
            <p className="mo-sum" lang={enLang()}>
              <b>{stats.moments}</b>{" "}
              {u("moStatLine", {
                moments: u(stats.moments === 1 ? "moMomentOne" : "moMomentMany"),
                n: stats.visitors,
                visitors: u(stats.visitors === 1 ? "moVisitorOne" : "moVisitorMany"),
              })}
              {pct != null ? (
                <>
                  {" · "}
                  <b>{pct}%</b> {u("moAgain", { n: stats.againTotal })}
                </>
              ) : null}
            </p>
          ) : (
            <p>{u("moLead")}</p>
          )}
        </div>
        {user ? (
          <button type="button" className="mo-share" lang={enLang()} onClick={() => setShare(true)}>
            {u("moShareYours")}
          </button>
        ) : (
          <Link className="mo-share" lang={enLang()} to={loginHref()}>
            {u("moShareYours")}
          </Link>
        )}
      </div>

      {best.length && (stats?.moments ?? 0) > 3 ? (
        <div className="mo-best">
          <h3 lang={enLang()}>{u("moBest")}</h3>
          <div>
            {best.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setSort("appreciated");
                  setOpen(Math.max(0, (top.data?.pages[0]?.rows ?? []).findIndex((r) => r.id === m.id)));
                }}
                aria-label={`${personName(people[m.user_id])}: ${m.line}`}
              >
                <span className="mo-img">
                  <MomentThumb m={m} width={384} sizes="30vw" />
                </span>
                <span>
                  {personName(people[m.user_id])} · ♡ {m.appreciate_count}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {rows.length || sort !== "latest" ? (
        <div className="mo-chips" role="group" aria-label={u("moFilter")}>
          {FILTERS.map((f) => (
            <button key={f.key} type="button" lang={enLang()} aria-pressed={sort === f.key} onClick={() => setSort(f.key)}>
              {u(f.label)}
            </button>
          ))}
        </div>
      ) : null}

      {empty ? (
        <p className="mo-empty">{sort === "latest" ? u("moFirst") : u("moNone")}</p>
      ) : (
        <div className="mo-wall">
          {rows.map((m) => (
            <MomentCard
              key={m.id}
              m={m}
              person={people[m.user_id]}
              onOpen={() => setOpen(index(m))}
              onLike={() => doLike(m)}
              onPeek={() => setPeek(index(m))}
            />
          ))}
        </div>
      )}
      {wall.hasNextPage ? (
        <button type="button" className="mo-more" lang={enLang()} disabled={wall.isFetchingNextPage} onClick={() => void wall.fetchNextPage()}>
          {u("moMore")}
        </button>
      ) : null}

      {open != null && rows[open] ? (
        <MomentViewer
          items={rows}
          index={open}
          people={people}
          total={stats?.moments ?? rows.length}
          userId={user?.id}
          canRemoveAny={isOwner}
          onIndex={(i) => {
            setOpen(i);
            if (i >= rows.length - 3 && wall.hasNextPage) void wall.fetchNextPage();
          }}
          onClose={() => setOpen(null)}
          onAppreciate={doAppreciate}
          onReport={doReport}
          onRemove={doRemove}
        />
      ) : null}
      {peek != null && rows[peek] ? (
        <MomentPeek
          items={rows}
          index={peek}
          people={people}
          onIndex={(i) => {
            setPeek(i);
            if (i >= rows.length - 3 && wall.hasNextPage) void wall.fetchNextPage();
          }}
          onClose={() => setPeek(null)}
          onOpen={(i) => {
            setPeek(null);
            setOpen(i);
          }}
          onAppreciate={doAppreciate}
        />
      ) : null}
      {share && user ? <ShareMoment eventId={eventId} userId={user.id} onClose={() => setShare(false)} onPosted={refresh} say={say} /> : null}
    </section>
  );
}
