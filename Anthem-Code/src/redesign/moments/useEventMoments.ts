import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getChatPeople, type ChatPersonRow } from "@/server/queries/chatRooms";
import { getMomentStats, listEventMoments, MOMENT_PAGE, type EventMoment, type MomentSort } from "@/server/queries/eventMoments";
import { deleteEventMoment, reportEventMoment, toggleMomentAppreciation } from "@/server/mutations/eventMoments";

export function useMomentStats(eventId: string) {
  return useQuery({ queryKey: ["sc-moment-stats", eventId], queryFn: () => getMomentStats(eventId), staleTime: 60_000 });
}

/** The wall, 24 at a time. Names come from the public profiles in one extra query per page. */
export function useMomentWall(eventId: string, sort: MomentSort) {
  return useInfiniteQuery({
    queryKey: ["sc-moments", eventId, sort],
    initialPageParam: 0,
    staleTime: 60_000,
    queryFn: async ({ pageParam }) => {
      const rows = await listEventMoments(eventId, sort, pageParam);
      const people = await getChatPeople([...new Set(rows.map((r) => r.user_id))]).catch(() => ({}) as Record<string, ChatPersonRow>);
      return { rows, people, next: rows.length === MOMENT_PAGE ? pageParam + MOMENT_PAGE : null };
    },
    getNextPageParam: (last) => last.next,
  });
}

export type WallPerson = Record<string, ChatPersonRow>;

export function useMomentActions(eventId: string) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["sc-moments", eventId] });
    void qc.invalidateQueries({ queryKey: ["sc-moment-stats", eventId] });
  };
  const appreciate = useMutation({ mutationFn: (m: EventMoment) => toggleMomentAppreciation(m.id), onSuccess: refresh });
  const report = useMutation({ mutationFn: (id: string) => reportEventMoment(id), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => deleteEventMoment(id), onSuccess: refresh });
  return { appreciate, report, remove, refresh };
}
