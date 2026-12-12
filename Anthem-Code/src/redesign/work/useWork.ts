import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  getCommentSmiles,
  getPictureRatios,
  getWork,
  getWorkCatalog,
  getWorkImageLikes,
  getWorkLike,
  getWorkOwner,
  getWorkStudio,
  type WorkRow,
} from "@/server/queries/work";
import { useProfilesByIds } from "@/core/profiles/useProfilesByIds";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { tw } from "../text/work";
import { getShowcaseRows, type ShowcaseRow } from "@/server/queries/showcase";
import { homeWorksQuery } from "../main/useCreators";
import { useAfterFirstPaint } from "../lib/useNearViewport";
import {
  blockPerson,
  recordWorkHistory,
  recordWorkView,
  sendReport,
  setCommentSmiled,
  setImageLiked,
  setWorkLiked,
  type WorkReportReason,
} from "@/server/mutations/work";
import { BLOCKED_USER_IDS_KEY } from "@/hooks/useBlockedUserIds";
import { isCategoryAllowed } from "@/lib/cookieConsent";
import { trackProductEvent } from "@/lib/productEvents";
import { recordProjectViewAffinity } from "@/lib/viewAffinity";
import { getHiddenProjectIds, getHiddenProjectIdsSnapshot, hideProjectId, subscribeHiddenProjects } from "@/lib/hiddenProjects";
import { mapWriteFlowError } from "@/lib/writeFlowErrors";
import { workMedia, workText } from "./workContent";

/** One work, its owner and what the page derives from it (pictures, words). */
export function useWork(id: string | undefined, opts: { countView?: boolean } = {}) {
  const countView = opts.countView ?? true;
  const qc = useQueryClient();
  const work = useQuery({ queryKey: ["sc-work", id], queryFn: () => getWork(id!), enabled: !!id, staleTime: 60_000 });
  // Speed: opened from the home grid, the owner is already known from its cache, so the owner's profile (the
  // name and avatar at the top) loads alongside the work instead of after it, and shows the grid's copy meanwhile.
  const fromHome = useMemo(() => {
    const home = id ? qc.getQueryData<HomeWorks>(homeWorksQuery.queryKey) : undefined;
    const ownerOf = home?.works.find((w) => w.id === id)?.owner_id ?? undefined;
    return { ownerOf, profile: ownerOf ? home?.profiles.find((p) => p.user_id === ownerOf) : undefined };
  }, [qc, id]);
  const ownerId = work.data?.owner_id ?? fromHome.ownerOf;
  const owner = useQuery({
    queryKey: ["sc-work-owner", ownerId],
    queryFn: () => getWorkOwner(ownerId!),
    enabled: !!ownerId,
    staleTime: 5 * 60_000,
    placeholderData: () => {
      const p = fromHome.profile;
      return p && p.user_id === ownerId
        ? { user_id: p.user_id, display_name: p.display_name, username: p.username, avatar_url: p.avatar_url, instagram: null, website: null, contact_email: null, public_visibility: p.public_visibility }
        : undefined;
    },
  });
  const media = useMemo(() => (work.data ? workMedia(work.data) : []), [work.data]);
  const text = useMemo(() => (work.data ? workText(work.data) : ""), [work.data]);

  // A visit (old ProjectDetailPage): the view count for the owner (once per browser session), and — with the
  // analytics cookie allowed — the product event, the category taste on this device and, signed in, the
  // viewing history that For You learns from (anthem.project_views).
  const { user } = useAuth();
  const uid = user?.id;
  const loaded = !!work.data;
  const category = work.data?.category ?? work.data?.sc_category ?? null;
  // Speed: the view count (a write) and the analytics wait until the page has painted, off the picture's way.
  const painted = useAfterFirstPaint(1500, id, loaded);
  useEffect(() => {
    if (!countView || !id || !loaded || !painted) return;
    void recordWorkView(id).catch(() => undefined);
    if (!isCategoryAllowed("analytics")) return;
    void trackProductEvent("project_view", { project_id: id }, { debounceMs: 5_000 });
    recordProjectViewAffinity({ category });
  }, [countView, id, loaded, painted, category]);
  useEffect(() => {
    if (countView && id && loaded && painted && uid && isCategoryAllowed("analytics")) void recordWorkHistory(uid, id).catch(() => undefined);
  }, [countView, id, loaded, painted, uid]);

  return { work, owner, media, text };
}

/** Other works of the same person, newest first (More from). `enabled`: the section is near the screen. */
export function useOwnerWorks(ownerId: string | null | undefined, excludeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["sc-owner-works", ownerId, excludeId],
    enabled: enabled && !!ownerId && !!excludeId,
    staleTime: 5 * 60_000,
    queryFn: (): Promise<ShowcaseRow[]> => getShowcaseRows({ ownerIds: [ownerId!], excludeIds: [excludeId!] }, 0, 3),
  });
}

/** The public catalog that holds the work, and the covers of its other works. `enabled`: near the screen. */
export function useWorkCatalog(projectId: string | undefined, enabled = true) {
  const catalog = useQuery({
    queryKey: ["sc-work-catalog", projectId],
    enabled: enabled && !!projectId,
    staleTime: 5 * 60_000,
    queryFn: () => getWorkCatalog(projectId!),
  });
  const ids = catalog.data?.projectIds.slice(0, 2) ?? [];
  const items = useQuery({
    queryKey: ["sc-work-catalog-items", ids],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const rows = await getShowcaseRows({ ids }, 0, ids.length - 1);
      return ids.map((x) => rows.find((r) => r.id === x)).filter((r): r is ShowcaseRow => !!r);
    },
  });
  return { catalog: catalog.data ?? null, items: items.data ?? [] };
}

type HomeWorks = Awaited<ReturnType<typeof homeWorksQuery.queryFn>>;

type LikeMap = Record<string, { likes: number; liked: boolean }>;
type LikeState = { perImage: boolean; map: LikeMap };

/**
 * Likes on the pictures of a work. Before the per-picture table exists (owner SQL not run yet),
 * the work's own like shows on its first picture only.
 */
export function useImageLikes(projectId: string | undefined, firstUrl: string | undefined, enabled = true) {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  const key = useMemo(() => ["sc-work-image-likes", projectId, uid ?? ""], [projectId, uid]);

  const { data } = useQuery({
    queryKey: key,
    // the first picture carries the work's own like in the fallback mode, so wait for it
    enabled: enabled && !!projectId && !!firstUrl,
    queryFn: async (): Promise<LikeState> => {
      const rows = await getWorkImageLikes(projectId!);
      if (rows) return { perImage: true, map: Object.fromEntries(rows.map((r) => [r.image_url, { likes: r.likes, liked: r.liked }])) };
      return { perImage: false, map: firstUrl ? { [firstUrl]: await getWorkLike(projectId!) } : {} };
    },
  });

  const { mutate } = useMutation({
    mutationFn: ({ url, like, perImage }: { url: string; like: boolean; perImage: boolean }) =>
      perImage ? setImageLiked(uid!, projectId!, url, like) : setWorkLiked(uid!, projectId!, like),
    onMutate: async ({ url, like }) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<LikeState>(key);
      qc.setQueryData<LikeState>(key, (old) => {
        if (!old) return old;
        const cur = old.map[url] ?? { likes: 0, liked: false };
        return { ...old, map: { ...old.map, [url]: { likes: Math.max(0, cur.likes + (like ? 1 : -1)), liked: like } } };
      });
      return { before };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.before),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: ["project-like-count", projectId] });
      void qc.invalidateQueries({ queryKey: ["project-liked", projectId, uid] });
    },
  });

  /** null = this picture has no like button (old single-like mode, pictures after the first). */
  const likeFor = useCallback(
    (url: string, index: number) => {
      if (!data) return null;
      if (!data.perImage && index > 0) return null;
      return data.map[url] ?? { likes: 0, liked: false };
    },
    [data],
  );

  const toggle = useCallback(
    (url: string) => {
      if (!uid) return false;
      // Signed in but the likes are still loading: nothing to do yet (not "go and log in").
      if (!data) return true;
      const cur = data.map[url];
      mutate({ url, like: !cur?.liked, perImage: data.perImage });
      return true;
    },
    [uid, data, mutate],
  );

  return { likeFor, toggle, signedIn: !!uid };
}

/** Smiles on comments: which ones the signed-in person smiled at. `available` is false before the table exists. */
export function useCommentSmiles(projectId: string | undefined, commentIds: readonly string[], enabled = true) {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  const idsKey = [...commentIds].sort().join(",");
  const key = useMemo(() => ["sc-comment-smiles", projectId, idsKey], [projectId, idsKey]);

  const { data } = useQuery({
    queryKey: key,
    enabled: enabled && !!projectId,
    queryFn: () => getCommentSmiles(commentIds),
  });

  const mine = useMemo(() => new Set((data ?? []).filter((r) => r.user_id === uid).map((r) => r.comment_id)), [data, uid]);

  const { mutate } = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => setCommentSmiled(uid!, id, on),
    onMutate: async ({ id, on }) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Array<{ comment_id: string; user_id: string }> | null>(key);
      qc.setQueryData<Array<{ comment_id: string; user_id: string }> | null>(key, (old) => {
        const rows = (old ?? []).filter((r) => !(r.comment_id === id && r.user_id === uid));
        return on ? [...rows, { comment_id: id, user_id: uid! }] : rows;
      });
      return { before };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.before),
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });

  const toggle = useCallback(
    (id: string) => {
      if (!uid) return false;
      mutate({ id, on: !mine.has(id) });
      return true;
    },
    [uid, mine, mutate],
  );

  return { available: data !== null && data !== undefined, mine, toggle };
}

/** Works hidden on this device (old "ซ่อนผลงานนี้", same localStorage list as the old site). */
export function useHiddenWorks() {
  const hidden = useSyncExternalStore(subscribeHiddenProjects, getHiddenProjectIds, getHiddenProjectIdsSnapshot);
  return { hidden, hide: hideProjectId };
}

/** Block a person; everything that hides blocked people's works, comments and chats refreshes. */
export function useBlockPerson() {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (other: string) => {
      if (!uid) throw new Error(tw("wuLogin"));
      return blockPerson(uid, other);
    },
    onSuccess: () => {
      for (const key of [["user-blocks", uid], ["blocked-chat-users", uid], [BLOCKED_USER_IDS_KEY, uid], ["community-posts"]]) {
        void qc.invalidateQueries({ queryKey: key });
      }
    },
  });
}

/** The RPC's own messages start with a code ("DUPLICATE: …"); show the words only. */
export function reportErrorText(err: unknown): string {
  const raw = typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : "";
  const m = /^(RATE_LIMIT|DUPLICATE|AUTH|INVALID):\s*([\s\S]+)$/.exec(raw);
  return m ? m[2].trim() : mapWriteFlowError(err, tw("wuReportFailed"));
}

export function useSendReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { targetType: "project" | "comment"; targetId: string; ownerId: string | null; reason: WorkReportReason; details: string }) =>
      sendReport(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["reports", "mine"] }),
  });
}

/**
 * The own ratio (width / height) of pictures from other works, so a grid shows them uncropped: the sizes
 * saved with the works first; a picture without one is measured from a small copy. `done` once every picture
 * has a ratio (0 = could not tell).
 */
export function usePictureRatios(items: ReadonlyArray<{ projectId: string; url: string }>) {
  const ids = useMemo(() => [...new Set(items.map((i) => i.projectId))].sort(), [items]);
  const saved = useQuery({
    queryKey: ["sc-picture-ratios", ids],
    enabled: ids.length > 0,
    staleTime: 10 * 60_000,
    queryFn: () => getPictureRatios(ids),
  });
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const started = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Without saved sizes (or when they cannot be read) every picture is measured.
  const failed = saved.isError;
  const known = useMemo(() => saved.data ?? (failed ? {} : null), [saved.data, failed]);
  useEffect(() => {
    if (!known) return;
    for (const { url } of items) {
      if (known[url] || started.current.has(url)) continue;
      started.current.add(url);
      const img = new Image();
      const put = (r: number) => alive.current && setMeasured((m) => ({ ...m, [url]: r }));
      img.onload = () => put(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0);
      img.onerror = () => put(0);
      img.src = proxiedImageUrl(url, 384);
    }
  }, [items, known]);

  const ratioOf = useCallback((url: string): number | undefined => known?.[url] || measured[url], [known, measured]);
  const done = !!known && items.every((i) => known[i.url] || i.url in measured);
  return { ratioOf, done: items.length === 0 || done };
}

/**
 * Who made the work with its owner (old page): "ทำร่วมกับ" (collab_user_ids) and team credits
 * (credited_user_ids) as one list without the owner, and the studio it is credited to.
 */
export function useWorkCredits(row: WorkRow | null | undefined) {
  const ids = useMemo(() => {
    const all = [...(row?.collab_user_ids ?? []), ...(row?.credited_user_ids ?? [])];
    return [...new Set(all.filter((x): x is string => typeof x === "string" && !!x && x !== row?.owner_id))];
  }, [row]);
  const { data: profiles } = useProfilesByIds(ids);
  const people = useMemo(() => ids.map((x) => profiles?.map[x]).filter((p): p is NonNullable<typeof p> => !!p), [ids, profiles]);
  const studioId = row?.studio_id ?? null;
  const { data: studio = null } = useQuery({
    queryKey: ["sc-work-studio", studioId],
    enabled: !!studioId,
    staleTime: 10 * 60_000,
    queryFn: () => getWorkStudio(studioId!),
  });
  return { people, studio };
}
