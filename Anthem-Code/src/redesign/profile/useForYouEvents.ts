import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getUpcomingEvents } from "@/server/queries/profilePage";
import { isoDay } from "../main/useHomeEvents";
import { interestWords, rankForYou, weekKey } from "../studio/forYou";
import { useMyProfile, useMyWorks, type MyEvent } from "./useMyProfile";

const KEY = (uid: string) => `samecor-for-you:${uid}`;

/** This week's picks, kept so the list does not shuffle during the week (a new week picks again). */
function readPicks(uid: string, week: string): string[] | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(uid)) ?? "null") as { week?: string; ids?: unknown } | null;
    return raw?.week === week && Array.isArray(raw.ids) ? raw.ids.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}
function savePicks(uid: string, week: string, ids: string[]) {
  try {
    localStorage.setItem(KEY(uid), JSON.stringify({ week, ids }));
  } catch {
    /* private mode: picks again next visit */
  }
}

/**
 * Profile › Events › For you (owner 2026-12-11): events the platform thinks fit this person, picked once a week
 * from their works, profile categories and the kinds of events they marked Interested.
 */
export function useForYouEvents(uid: string, mine: readonly MyEvent[], open: boolean) {
  const today = isoDay(new Date());
  const week = weekKey();
  const events = useQuery({ queryKey: ["sc-for-you-events", today], queryFn: () => getUpcomingEvents(today), enabled: open, staleTime: 30 * 60_000 });
  const { data: profile } = useMyProfile(open ? uid : undefined);
  const { data: works } = useMyWorks(open ? uid : undefined).q;

  const list = useMemo<MyEvent[]>(() => {
    const all = events.data ?? [];
    if (!all.length) return [];
    const skip = new Set(mine.map((e) => e.id));
    const byId = new Map(all.map((e) => [e.id, e]));
    const kept = readPicks(uid, week)?.map((id) => byId.get(id)).filter((e): e is NonNullable<typeof e> => !!e && !skip.has(e.id));
    let picks = kept;
    if (!picks || picks.length < 3) {
      const kinds = new Map<string, number>();
      for (const e of mine) if (!e.hosted) kinds.set(e.category, (kinds.get(e.category) ?? 0) + 1);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const words = interestWords((works ?? []) as any, (profile as { sc_categories?: string[] } | null | undefined)?.sc_categories);
      picks = rankForYou(all, words, kinds, skip, week);
      savePicks(uid, week, picks.map((e) => e.id));
    }
    return picks.map((e) => ({ ...e, hosted: false }));
  }, [events.data, mine, works, profile, uid, week]);

  return { list, pending: events.isPending && open, failed: events.isError, retry: () => void events.refetch() };
}
