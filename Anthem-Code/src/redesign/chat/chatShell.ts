/**
 * The small part of the chat store the site frame (RedesignShell) needs on every page: the query keys, the unread
 * count and "open a chat with this person". The full store (useChatStore: rooms, messages, actions) is loaded only
 * when a chat surface mounts or a greeting is sent, so guests on the home page do not download it.
 */
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getUnreadRooms } from "@/server/queries/chatRooms";

export const chatKeys = {
  rooms: (uid?: string) => ["sc-chat-rooms", uid] as const,
  /** A room opened by link that is not in the newest 100 (under `rooms`, so the same refreshes reach it). */
  room: (uid?: string, roomId?: string | null) => ["sc-chat-rooms", uid, "one", roomId] as const,
  unread: (uid?: string) => ["sc-chat-unread", uid] as const,
  msgs: (uid?: string, roomId?: string | null) => ["sc-chat-msgs", uid, roomId] as const,
  lock: ["sc-chat-lock"] as const,
};

/** Red number on the chat buttons (header, tab bar, ChatDock): unread rooms that are not muted. */
export function useUnreadRooms() {
  const { user } = useAuth();
  const { data = 0 } = useQuery({
    queryKey: chatKeys.unread(user?.id),
    enabled: !!user?.id,
    queryFn: getUnreadRooms,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  return data;
}

/** "ทักทาย" from a work / profile / creator card: the existing 1:1 chat with that person, or a new one. */
export function useOpenChatWith() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useCallback(
    async (otherId: string): Promise<string> => {
      const { openChatWithUser } = await import("./useChatStore");
      return openChatWithUser(qc, user, otherId);
    },
    [user, qc],
  );
}
