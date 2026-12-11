import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Notification } from "@/core/notifications";
import { useProfilesByIds } from "@/core/profiles/useProfilesByIds";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { homeEventsQuery } from "../main/useHomeEvents";
import { actorOf, toNotificationRow, type NotificationRow } from "./notificationRows";

/**
 * Rows of the bell panel and the Notifications page: the shown inbox items with the actor's name + avatar and the
 * event's picture. Loads people / events only while `enabled` (the panel is open, or the page is on screen).
 */
export function useNotificationRows(items: Notification[], enabled: boolean): NotificationRow[] {
  const actorIds = useMemo(
    () => (enabled ? [...new Set(items.map(actorOf).filter((id): id is string => !!id))] : []),
    [enabled, items],
  );
  const { data: actors } = useProfilesByIds(actorIds);
  const { data: eventRows } = useQuery({
    ...homeEventsQuery,
    enabled: enabled && items.some((n) => n.kind === "event_reminder"),
  });
  return useMemo((): NotificationRow[] => {
    if (!enabled) return [];
    const now = new Date();
    const events = new Map((eventRows ?? []).map((e) => [e.id, e]));
    return items.map((n) =>
      toNotificationRow(n, {
        now,
        person: (id) => {
          const p = id ? actors?.map[id] : undefined;
          return p ? { name: p.username || p.display_name?.trim() || "", avatar: proxiedImageUrl(p.avatar_url, 96) } : null;
        },
        event: (id) => (id ? events.get(id) ?? null : null),
      }),
    );
  }, [enabled, items, actors, eventRows]);
}
