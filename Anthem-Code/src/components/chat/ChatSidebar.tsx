import { tr, useT } from "@/lib/i18n";
import { CHAT } from "@/lib/i18n/chat";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Flag,
  MessageCircle,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { InlineLoader } from "@/components/ui/BanterLoader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { profilesPublicFrom } from "@/lib/profileAccess";
import { useAuth } from "@/hooks/useAuth";
import {
  useConversations,
  useConversationPins,
  useConversationUnreadCounts,
  useHideConversation,
  isGroupConversation,
  otherParticipantId,
  type ChatKind,
  type Conversation,
} from "@/hooks/useChat";
import CreateGroupDialog from "@/components/chat/CreateGroupDialog";
import ChatMuteMenuItem from "@/components/chat/ChatMuteMenuItem";
import ReportDialog from "@/components/report/ReportDialog";
import { isAplus1SubscriptionsEnabled } from "@/lib/aplus1Launch";
import { clockTimeTH } from "@/lib/format";
import { replyPreviewText } from "@/lib/chatReply";
import {
  HIRE_CHAT_LOCKED_HINT,
  HIRE_CHAT_LOCKED_LIST_LABEL,
} from "@/lib/hireRejectChat";
import { cn } from "@/lib/utils";
import { DEMO_RESEARCH_ACCOUNTS, isDemoMode } from "@/lib/demoMode";
import { toast } from "sonner";
import { useSubscription } from "@/core/subscription/useSubscription";
import { ChatFilterRail } from "@/components/chat/ChatFilterRail";
import { ChatMobileListHeader } from "@/components/chat/ChatMobileListHeader";
import { userFacingError } from "@/lib/userFacingError";

interface Props {
  selectedId?: string;
  tab: "all" | ChatKind;
  onTabChange: (tab: "all" | ChatKind) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onSelectConversation?: (conversationId: string) => void;
  /** Replays the chat tour (phone header "?"). */
  onTour?: () => void;
  className?: string;
}

type LastMessageRow = {
  conversation_id: string;
  content: string | null;
  attachment_url: string | null;
  sender_id: string;
  created_at: string;
  message_type?: string | null;
  deleted_at?: string | null;
};

const ChatSidebar = ({
  selectedId,
  tab,
  onTabChange,
  search,
  onSearchChange,
  onSelectConversation,
  onTour,
  className,
}: Props) => {
  const tChat = useT(CHAT);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tier } = useSubscription();
  const [groupOpen, setGroupOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetId: string;
    targetOwnerId: string;
  } | null>(null);
  const { data: conversations = [], isLoading, isError, refetch } = useConversations(
    tab === "all" ? undefined : tab,
  );
  const { data: pins = [], togglePin } = useConversationPins();
  const hideConversation = useHideConversation();
  const pinnedSet = useMemo(() => new Set(pins.map((p) => p.conversation_id)), [pins]);

  const otherIds = useMemo(
    () =>
      Array.from(
        new Set(
          conversations
            .filter((c) => !isGroupConversation(c))
            .map((c) => otherParticipantId(c, user?.id ?? ""))
            .filter(Boolean) as string[],
        ),
      ),
    [conversations, user?.id],
  );

  const { data: profilesMap = {} } = useQuery({
    queryKey: ["chat-list-profiles", otherIds],
    enabled: otherIds.length > 0,
    queryFn: async () => {
      const { data } = await profilesPublicFrom()
        .select("user_id, display_name, avatar_url")
        .in("user_id", otherIds);
      const map: Record<string, { name: string; avatar: string }> = {};
      (data ?? []).forEach((p) => {
        const uid = p.user_id ?? (p as { id?: string }).id;
        if (uid) map[uid] = { name: p.display_name || tr(CHAT.user), avatar: p.avatar_url || "" };
      });
      return map;
    },
  });

  const convIds = conversations.map((c) => c.id);
  const { data: lastMessages = {} } = useQuery({
    queryKey: ["chat-last-msgs", convIds],
    enabled: convIds.length > 0,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rpc = await (supabase.rpc as any)("chat_last_messages", { conv_ids: convIds });
      let data = rpc.data as LastMessageRow[] | null;
      if (rpc.error) {
        // RPC not deployed yet — legacy path (fetches whole threads).
        const legacy = await supabase
          .from("messages")
          .select("conversation_id, content, attachment_url, sender_id, created_at, message_type, deleted_at")
          .in("conversation_id", convIds)
          .order("created_at", { ascending: false });
        data = legacy.data as unknown as LastMessageRow[] | null;
      }
      const map: Record<string, { preview: string; mine: boolean; created_at: string }> = {};
      (data ?? []).forEach((m) => {
        if (map[m.conversation_id]) return;
        if (m.deleted_at) {
          map[m.conversation_id] = {
            preview: tr(CHAT.messageUnsent),
            mine: m.sender_id === user?.id,
            created_at: m.created_at,
          };
          return;
        }
        const preview = replyPreviewText({
          content: m.content,
          attachment_url: m.attachment_url,
          message_type: m.message_type,
          deleted_at: m.deleted_at,
        });
        map[m.conversation_id] = {
          preview,
          mine: m.sender_id === user?.id,
          created_at: m.created_at,
        };
      });
      return map;
    },
  });

  const hireRequestIds = useMemo(
    () =>
      Array.from(
        new Set(
          conversations
            .filter((c) => c.kind === "hire" && !!c.request_id)
            .map((c) => c.request_id as string),
        ),
      ),
    [conversations],
  );

  const { data: lockedHireRequestIds = new Set<string>() } = useQuery({
    queryKey: ["chat-list-hire-locked", hireRequestIds],
    enabled: hireRequestIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("hiring_requests")
        .select("id, post_reject_chat")
        .in("id", hireRequestIds)
        .eq("post_reject_chat", "locked");
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.id as string));
    },
  });

  const { data: unreadCounts = {} } = useConversationUnreadCounts(convIds);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = conversations;
    if (q) {
      list = conversations.filter((c) => {
        if (isGroupConversation(c)) {
          const title = (c.title ?? c.project_title ?? "").toLowerCase();
          return title.includes(q);
        }
        const otherId = otherParticipantId(c, user?.id ?? "");
        const p = otherId ? profilesMap[otherId] : undefined;
        const name = (p?.name ?? "").toLowerCase();
        const title = (c.project_title ?? "").toLowerCase();
        return name.includes(q) || title.includes(q);
      });
    }
    return [...list].sort((a, b) => {
      const aPin = pinnedSet.has(a.id) ? 1 : 0;
      const bPin = pinnedSet.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      const aTime = lastMessages[a.id]?.created_at ?? a.last_message_at;
      const bTime = lastMessages[b.id]?.created_at ?? b.last_message_at;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });
  }, [conversations, search, profilesMap, user?.id, pinnedSet, lastMessages]);

  const selectConversation = (c: Conversation) => {
    if (onSelectConversation) {
      onSelectConversation(c.id);
      return;
    }
    navigate(`/chat/${c.id}`, { replace: true });
  };

  const handleCreateGroup = () => {
    if (!isAplus1SubscriptionsEnabled()) {
      toast.message(tChat("groupSoon"));
      return;
    }
    const canCreate = tier === "pro" || tier === "pro_plus" || tier === "inhouse";
    if (!canCreate) {
      toast.error(tChat("groupProOnly"), {
        action: { label: tChat("upgrade"), onClick: () => navigate("/upgrade") },
      });
      return;
    }
    setGroupOpen(true);
  };

  const handleTogglePin = (convId: string) => {
    const wasPinned = pinnedSet.has(convId);
    togglePin.mutate(
      { conversationId: convId, pinned: wasPinned },
      {
        onSuccess: () => toast.success(tChat(wasPinned ? "unpinned" : "pinned")),
        onError: (err: Error) => toast.error(userFacingError(err, tChat("pinFailed"))),
      },
    );
  };

  const handleAskDelete = (convId: string) => {
    setDeleteTargetId(convId);
  };

  const handleConfirmDelete = () => {
    if (!deleteTargetId) return;
    const id = deleteTargetId;
    hideConversation.mutate(id, {
      onSuccess: () => {
        toast.success(tChat("chatRemoved"));
        setDeleteTargetId(null);
        if (selectedId === id) navigate("/chat");
      },
      onError: (err: Error) => toast.error(userFacingError(err, tChat("chatRemoveFailed"))),
    });
  };

  return (
    <aside className={cn("flex flex-col h-full border-r border-border bg-card", className)}>
      <ChatMobileListHeader
        tab={tab}
        onTabChange={onTabChange}
        search={search}
        onSearchChange={onSearchChange}
        onTour={onTour}
        onCreateGroup={isAplus1SubscriptionsEnabled() ? handleCreateGroup : undefined}
      />
      <div className="hidden shrink-0 border-b border-border px-3 pb-2 pt-2.5 md:block">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={tChat("searchPlaceholder")}
              className="h-9 rounded-full border border-border bg-background pl-8 text-sm shadow-none"
            />
          </div>
          {isAplus1SubscriptionsEnabled() ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 rounded-full"
              aria-label={tChat("createGroup")}
              onClick={handleCreateGroup}
            >
              <Plus className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
        <ChatFilterRail tab={tab} onTabChange={onTabChange} className="mt-2" />
      </div>

      <div className="flex-1 overflow-y-auto px-1.5 py-1">
        {isLoading && <InlineLoader />}
        {isError && (
          // No raw error text: it can be English or internal. A retry is enough to recover.
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-sm">
            <p className="text-foreground">{tChat("listLoadFailed")}</p>
            <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => void refetch()}>
              {tChat("retry")}
            </Button>
          </div>
        )}
        {!isLoading && !isError && filtered.length === 0 && (
          <div className="text-center py-12 text-muted-foreground px-4">
            <MessageCircle className="w-10 h-10 mx-auto mb-2 opacity-40" />
            {search.trim() ? (
              <>
                <p className="font-medium text-foreground">{tChat("noSearchResults")}</p>
                <p className="text-sm mt-1">{tChat("noSearchResultsHint")}</p>
              </>
            ) : (
              <>
                <p className="font-medium text-foreground">{tChat("empty")}</p>
                <p className="text-sm mt-1">{tChat("emptyHint")}</p>
              </>
            )}
            {isDemoMode() && !search.trim() && (
              <p className="text-xs mt-3 text-primary/90 leading-relaxed">
                ข้อมูล demo 5 แชทอยู่ที่บัญชี{" "}
                <span className="font-medium">{DEMO_RESEARCH_ACCOUNTS[0].email}</span>
                <br />
                ออกจากระบบแล้วล็อกอินใหม่ด้วยรหัสที่ส่งให้ผู้รีวิวเป็นการส่วนตัว
              </p>
            )}
          </div>
        )}

        <ul className="space-y-0.5">
          {filtered.map((c) => {
            const isGroup = isGroupConversation(c);
            const otherId = otherParticipantId(c, user?.id ?? "");
            const p = otherId ? profilesMap[otherId] : undefined;
            const last = lastMessages[c.id];
            const isHire = c.kind === "hire";
            const isConnect = c.kind === "connect";
            const isLocked = Boolean(
              isHire &&
                ((c.request_id && lockedHireRequestIds.has(c.request_id)) ||
                  last?.preview === HIRE_CHAT_LOCKED_LIST_LABEL),
            );
            const groupTag =
              isGroup && (c.group_tag === "hire" || c.group_tag === "collab")
                ? c.group_tag
                : null;
            const selected = selectedId === c.id;
            const unread = unreadCounts[c.id] ?? 0;
            const isPinned = pinnedSet.has(c.id);
            const reportUserId =
              !isGroup
                ? otherId
                : c.created_by && c.created_by !== user?.id
                  ? c.created_by
                  : null;
            const accentBorder = isGroup
              ? groupTag === "hire"
                ? "border-[hsl(var(--chat-hire))]"
                : groupTag === "collab"
                  ? "border-[hsl(var(--chat-collab))]"
                  : "border-primary"
              : isHire
                ? "border-[hsl(var(--chat-hire))]"
                : isConnect
                  ? "border-primary"
                  : "border-[hsl(var(--chat-collab))]";
            const badgeBg = isGroup
              ? groupTag === "hire"
                ? "bg-[hsl(var(--chat-hire-soft))] text-[hsl(var(--chat-hire))]"
                : groupTag === "collab"
                  ? "bg-[hsl(var(--chat-collab-soft))] text-[hsl(var(--chat-collab))]"
                  : "bg-primary/10 text-primary"
              : isHire
                ? "bg-[hsl(var(--chat-hire-soft))] text-[hsl(var(--chat-hire))]"
                : "bg-[hsl(var(--chat-collab-soft))] text-[hsl(var(--chat-collab))]";
            const listName = isGroup ? c.title || c.project_title || tChat("groupChat") : p?.name ?? tChat("user");
            const listBadge = isGroup
              ? groupTag === "hire"
                ? tChat("badgeGroupHire")
                : groupTag === "collab"
                  ? tChat("badgeGroupCollab")
                  : tChat("badgeGroup")
              : isHire
                ? tChat("badgeHire")
                : isConnect
                  ? null
                  : tChat("badgeCollab");

            return (
              <li key={c.id} className="relative">
                <button
                  type="button"
                  onClick={() => selectConversation(c)}
                  className={cn(
                    "w-full flex items-center gap-2.5 px-2.5 py-2 pr-9 rounded-lg transition-colors text-left border-l-[3px]",
                    selected ? cn("bg-accent/80", accentBorder) : "border-transparent hover:bg-accent/50",
                    isPinned && !selected && "bg-muted/40",
                  )}
                >
                  <div className="relative shrink-0">
                    {isGroup ? (
                      <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center">
                        <Users className="w-4 h-4 text-primary" />
                      </div>
                    ) : p?.avatar ? (
                      <img loading="lazy" decoding="async" src={p.avatar} alt="" className="w-10 h-10 rounded-full object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center font-medium text-muted-foreground text-sm">
                        {(p?.name ?? "?")[0]}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-semibold text-foreground truncate text-sm">{listName}</span>
                        {listBadge ? (
                          <span
                            className={cn(
                              "shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full",
                              badgeBg,
                            )}
                          >
                            {listBadge}
                          </span>
                        ) : null}
                        {isLocked && (
                          <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {HIRE_CHAT_LOCKED_LIST_LABEL}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums ml-auto">
                        {clockTimeTH(last?.created_at ?? c.last_message_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p
                        className={cn(
                          "text-xs truncate flex-1",
                          isLocked ? "text-muted-foreground/90" : "text-muted-foreground",
                        )}
                        title={isLocked ? HIRE_CHAT_LOCKED_HINT : undefined}
                      >
                        {isLocked
                          ? HIRE_CHAT_LOCKED_HINT
                          : last
                            ? (last.mine ? tChat("youPrefix") : "") + last.preview
                            : isGroup
                              ? tChat("startGroup")
                              : isHire
                                ? tChat("startHire")
                                : tChat("startCollab")}
                      </p>
                      {unread > 0 && (
                        <span className="shrink-0 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-semibold rounded-full bg-destructive text-destructive-foreground">
                          {unread > 99 ? "99+" : unread}
                        </span>
                      )}
                    </div>
                    {!isGroup && c.project_title && (
                      <p className="text-[10px] text-muted-foreground/80 truncate mt-0.5 pr-1">
                        {c.project_title}
                      </p>
                    )}
                  </div>
                </button>
                <div className="absolute top-1/2 -translate-y-1/2 right-1 z-10 flex items-center gap-0.5">
                  {isPinned && (
                    <Pin className="w-3 h-3 text-primary shrink-0" aria-hidden />
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1 rounded-full hover:bg-background/80 text-muted-foreground hover:text-foreground"
                        aria-label={tChat("chatMenu")}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenuItem onClick={() => handleTogglePin(c.id)}>
                        {isPinned ? (
                          <PinOff className="w-4 h-4 mr-2" />
                        ) : (
                          <Pin className="w-4 h-4 mr-2" />
                        )}
                        {tChat(isPinned ? "unpin" : "pin")}
                      </DropdownMenuItem>
                      <ChatMuteMenuItem conversationId={c.id} userId={user?.id} />
                      {reportUserId ? (
                        <DropdownMenuItem
                          onClick={() =>
                            setReportTarget({
                              targetId: reportUserId,
                              targetOwnerId: reportUserId,
                            })
                          }
                        >
                          <Flag className="w-4 h-4 mr-2" />
                          {tChat("reportChat")}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => handleAskDelete(c.id)}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        {tChat("removeChat")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <AlertDialog open={!!deleteTargetId} onOpenChange={(open) => !open && setDeleteTargetId(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{tChat("removeChatTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tChat("removeChatBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={hideConversation.isPending}>{tChat("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={hideConversation.isPending}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {tChat(hideConversation.isPending ? "removing" : "removeChat")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {reportTarget && (
        <ReportDialog
          targetType="user"
          targetId={reportTarget.targetId}
          targetOwnerId={reportTarget.targetOwnerId}
          open={!!reportTarget}
          onOpenChange={(open) => {
            if (!open) setReportTarget(null);
          }}
          hideTrigger
        />
      )}

      <CreateGroupDialog
        open={groupOpen}
        onOpenChange={setGroupOpen}
        onCreated={(convId) => {
          setGroupOpen(false);
          if (onSelectConversation) onSelectConversation(convId);
          else navigate(`/chat/${convId}`, { replace: true });
        }}
      />
    </aside>
  );
};

export default ChatSidebar;
