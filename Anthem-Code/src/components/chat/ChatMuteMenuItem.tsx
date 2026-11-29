import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Pin, PinOff } from "lucide-react";
import { useConversationPins } from "@/hooks/useChat";
import { toast } from "sonner";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";

/**
 * Per-chat push switch (shared.conversation_prefs.muted). The same switch is flipped by the
 * "ปิดแจ้งเตือนแชทนี้" button on chat notifications (push-reply edge function); send-push skips muted chats.
 * Messages still arrive in the chat and the in-app notification list.
 */
type PrefsTable = {
  from: (t: "conversation_prefs") => {
    select: (c: string) => {
      eq: (
        k: string,
        v: string,
      ) => {
        eq: (
          k: string,
          v: string,
        ) => {
          maybeSingle: () => Promise<{ data: { muted?: boolean } | null }>;
        };
      };
    };
    upsert: (
      row: Record<string, unknown>,
      opts: { onConflict: string },
    ) => Promise<{ error: Error | null }>;
  };
};

const prefs = () =>
  (supabase as unknown as { schema: (s: "shared") => PrefsTable }).schema(
    "shared",
  );

export default function ChatMuteMenuItem({
  conversationId,
  userId,
}: {
  conversationId: string;
  userId: string | undefined;
}) {
  const qc = useQueryClient();
  const key = ["chat-muted", conversationId, userId];
  const { data: muted = false } = useQuery({
    queryKey: key,
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await prefs()
        .from("conversation_prefs")
        .select("muted")
        .eq("conversation_id", conversationId)
        .eq("user_id", userId!)
        .maybeSingle();
      return data?.muted === true;
    },
  });
  const toggle = useMutation({
    mutationFn: async (next: boolean) => {
      const { error } = await prefs().from("conversation_prefs").upsert(
        {
          conversation_id: conversationId,
          user_id: userId,
          muted: next,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "conversation_id,user_id" },
      );
      if (error) throw error;
      return next;
    },
    onSuccess: (next) => {
      qc.setQueryData(key, next);
      toast.success(
        next ? "ปิดแจ้งเตือนแชทนี้แล้ว" : "เปิดแจ้งเตือนแชทนี้แล้ว",
      );
    },
    onError: () => toast.error("เปลี่ยนการแจ้งเตือนไม่สำเร็จ ลองอีกครั้ง"),
  });

  if (!userId) return null;
  return (
    <DropdownMenuItem
      disabled={toggle.isPending}
      onClick={() => toggle.mutate(!muted)}
    >
      {muted ? (
        <Bell className="mr-2 h-4 w-4" />
      ) : (
        <BellOff className="mr-2 h-4 w-4" />
      )}
      {muted ? "Unmute chat" : "Mute chat"}
      <span className="ml-1 text-[11px] text-muted-foreground">
        {muted ? "เปิดแจ้งเตือน" : "ปิดแจ้งเตือน"}
      </span>
    </DropdownMenuItem>
  );
}

/** "Pin chat" in the open chat's menu: same pins as the chat list (useConversationPins). */
export function ChatPinMenuItem({
  conversationId,
}: {
  conversationId: string;
}) {
  const { data: pins = [], togglePin } = useConversationPins();
  const pinned = pins.some((p) => p.conversation_id === conversationId);
  return (
    <DropdownMenuItem
      disabled={togglePin.isPending}
      onClick={() =>
        togglePin.mutate(
          { conversationId, pinned },
          {
            onSuccess: () =>
              toast.success(pinned ? "เลิกปักหมุดแชทแล้ว" : "ปักหมุดแชทแล้ว"),
          },
        )
      }
    >
      {pinned ? (
        <PinOff className="mr-2 h-4 w-4" />
      ) : (
        <Pin className="mr-2 h-4 w-4" />
      )}
      {pinned ? "Unpin chat" : "Pin chat"}
      <span className="ml-1 text-[11px] text-muted-foreground">
        {pinned ? "เลิกปักหมุด" : "ปักหมุด"}
      </span>
    </DropdownMenuItem>
  );
}
