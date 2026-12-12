import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestPushAsk } from "@/lib/pushAsk";
import { withImageSizes } from "@/lib/imageSize";
import { useFeedProjectSelect } from "./useFeedProjectSelect";
import { supabase } from "@/integrations/supabase/client";
import type {
  TablesInsert,
  TablesUpdate,
  Tables,
} from "@/integrations/supabase/types";
import {
  PROJECT_FEED_CARD_SELECT,
  PROJECT_FEED_CARD_SELECT_WITH_AI,
} from "@/lib/dbSelects";
import {
  fetchProjectRow,
  fetchProjectRows,
  fetchFeedCardRows,
} from "@/lib/fetchProjectRow";
// projectMediaCleanup / projectContentBlocks are loaded on use (delete, a save that hits an old schema): the
// home feed imports this file for its read hooks and should not download the editor helpers.
import {
  blendPersonalizedProjects,
  buildCategoryWeights,
  buildOpportunityTypeWeights,
  mergeViewCategoryWeights,
  pickTopCategories,
  pickTopOpportunityTypes,
  resolveTopCategories,
} from "@/lib/forYouBlend";
import { getFeedSearchCategoryWeights } from "@/lib/feedSearchSignals";
import { getViewAffinityWeights } from "@/lib/viewAffinity";
import { isOptionalQueryError } from "@/lib/supabaseErrors";

export type DBProject = Tables<"projects"> & {
  collab_user_ids?: string[] | null;
  ai_assisted?: boolean | null;
  ai_disclosure_note?: string | null;
};

async function fetchPublishedFeedCards(
  build: (select: string) => PromiseLike<{
    data: unknown[] | null;
    error: { message?: string; code?: string } | null;
  }>,
): Promise<DBProject[]> {
  return fetchFeedCardRows(
    build,
    PROJECT_FEED_CARD_SELECT_WITH_AI,
    PROJECT_FEED_CARD_SELECT,
  ) as Promise<DBProject[]>;
}

/**
 * Edge-cached public feed (`api/public-feed`) for signed-out visitors only — signed-in users
 * must see their own just-published work immediately. Null when unavailable (local dev, outage).
 */
async function fetchCachedPublicFeed(
  kind: "recent" | "top",
): Promise<DBProject[] | null> {
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) return null;
    const res = await fetch(`/api/public-feed?kind=${kind}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (
      !res.ok ||
      !res.headers.get("content-type")?.includes("application/json")
    )
      return null;
    const rows: unknown = await res.json();
    return Array.isArray(rows) ? (rows as DBProject[]) : null;
  } catch {
    return null;
  }
}

async function writeProjectRow(
  mode: "insert" | "update",
  args: {
    row?: TablesInsert<"projects">;
    id?: string;
    patch?: TablesUpdate<"projects">;
  },
): Promise<DBProject> {
  const attempt = async (
    payload: TablesInsert<"projects"> | TablesUpdate<"projects">,
  ) => {
    if (mode === "insert") {
      const row = {
        ...(payload as TablesInsert<"projects">),
        id: (payload as TablesInsert<"projects">).id ?? crypto.randomUUID(),
      };
      const { error } = await supabase.from("projects").insert(row);
      if (error) throw error;
      const data = await fetchProjectRow(row.id);
      if (!data?.id) throw new Error("PROJECT_ID_MISSING");
      return data;
    }
    const { error } = await supabase
      .from("projects")
      .update(payload)
      .eq("id", args.id!);
    if (error) throw error;
    const data = await fetchProjectRow(args.id!);
    if (!data?.id) throw new Error("PROJECT_ID_MISSING");
    return data;
  };

  const rawPayload = mode === "insert" ? args.row! : args.patch!;
  // Record each single image's natural size so the public page reserves its box (no layout shift).
  const payload: typeof rawPayload =
    rawPayload &&
    Array.isArray((rawPayload as { content_blocks?: unknown }).content_blocks)
      ? ({
          ...rawPayload,
          content_blocks: await withImageSizes(
            (rawPayload as { content_blocks: unknown[] }).content_blocks,
          ),
        } as typeof rawPayload)
      : rawPayload;
  try {
    return await attempt(payload);
  } catch (e) {
    const {
      isSchemaAiDisclosureError,
      isSchemaClientPermissionError,
      isSchemaContentPresentationError,
      stripOptionalAiDisclosureFields,
      stripOptionalClientPermissionFields,
      stripOptionalProjectContentFields,
    } = await import("@/lib/projectContentBlocks");
    if (isSchemaClientPermissionError(e)) {
      console.warn(
        "[projects] client permission column missing — saving without it",
        e,
      );
      return await attempt(
        stripOptionalClientPermissionFields(payload as Record<string, unknown>),
      );
    }
    if (isSchemaAiDisclosureError(e)) {
      console.warn(
        "[projects] ai disclosure columns missing — saving without them",
        e,
      );
      return await attempt(
        stripOptionalAiDisclosureFields(payload as Record<string, unknown>),
      );
    }
    if (isSchemaContentPresentationError(e)) {
      console.warn(
        "[projects] content_blocks columns missing — saving without module layout (images only)",
        e,
      );
      return await attempt(
        stripOptionalProjectContentFields(payload as Record<string, unknown>),
      );
    }
    throw e;
  }
}

const PUBLISHED_LIST_LIMIT = 120;
const TOP_LIST_LIMIT = 200;
const FOR_YOU_LIMIT = 80;
const EXPLORE_RECENT_FILL = 40;

async function fetchRecentPublished(limit: number): Promise<DBProject[]> {
  return fetchPublishedFeedCards((select) =>
    supabase
      .from("projects")
      .select(select)
      .eq("status", "Published")
      .order("created_at", { ascending: false })
      .limit(limit),
  );
}

/** Keep personalized order but ensure fresh + own published work always surfaces. */
function mergeExploreFeed(
  personalized: DBProject[],
  recent: DBProject[],
  ownPublished: DBProject[],
): DBProject[] {
  const byId = new Map<string, DBProject>();
  for (const p of [...ownPublished, ...personalized, ...recent]) {
    if (!byId.has(p.id)) byId.set(p.id, p);
  }
  const ordered: DBProject[] = [];
  const seen = new Set<string>();
  for (const p of [...ownPublished, ...personalized, ...recent]) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    ordered.push(byId.get(p.id)!);
  }
  return ordered;
}

export const useMyProjects = (userId: string | undefined) =>
  useQuery({
    queryKey: ["my-projects", userId],
    queryFn: async () => {
      if (!userId) return [];
      return fetchProjectRows((select) =>
        supabase
          .from("projects")
          .select(select)
          .eq("owner_id", userId)
          .order("is_pinned", { ascending: false })
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false }),
      );
    },
    enabled: !!userId,
  });

export const usePublishedProjects = () => {
  const select = useFeedProjectSelect();
  return useQuery({
    queryKey: ["published-projects"],
    queryFn: async () =>
      (await fetchCachedPublicFeed("recent")) ??
      fetchPublishedFeedCards((select) =>
        supabase
          .from("projects")
          .select(select)
          .eq("status", "Published")
          .order("created_at", { ascending: false })
          .limit(PUBLISHED_LIST_LIMIT),
      ),
    select,
  });
};

export const useTopProjects = () => {
  const select = useFeedProjectSelect();
  return useQuery({
    queryKey: ["top-projects"],
    queryFn: async () =>
      (await fetchCachedPublicFeed("top")) ??
      fetchPublishedFeedCards((select) =>
        supabase
          .from("projects")
          .select(select)
          .eq("status", "Published")
          .order("likes", { ascending: false })
          .order("views", { ascending: false })
          .limit(TOP_LIST_LIMIT),
      ),
    select,
  });
};

export const useFollowingProjects = (userId: string | undefined) => {
  const select = useFeedProjectSelect();
  return useQuery({
    queryKey: ["following-projects", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data: follows, error: fErr } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", userId!);
      if (fErr) throw fErr;
      const ids = (follows ?? []).map((f) => f.following_id);
      if (!ids.length) return [];
      return fetchPublishedFeedCards((select) =>
        supabase
          .from("projects")
          .select(select)
          .eq("status", "Published")
          .in("owner_id", ids)
          .order("created_at", { ascending: false })
          .limit(PUBLISHED_LIST_LIMIT),
      );
    },
    select,
  });
};

export const useForYouProjects = (userId: string | undefined) => {
  const select = useFeedProjectSelect();
  return useQuery({
    queryKey: ["for-you-projects", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [viewsRes, bookmarksRes, likesRes, imgLikesRes, profileRes] =
        await Promise.all([
          supabase
            .from("project_views")
            .select("project_id")
            .eq("user_id", userId!)
            .order("viewed_at", { ascending: false })
            .limit(100),
          supabase
            .from("project_bookmarks")
            .select("project_id")
            .eq("user_id", userId!),
          supabase
            .from("project_likes")
            .select("project_id")
            .eq("user_id", userId!),
          supabase
            .from("image_likes")
            .select("project_id")
            .eq("user_id", userId!)
            .order("created_at", { ascending: false })
            .limit(50),
          supabase
            .from("profiles")
            .select("feed_interests")
            .eq("user_id", userId!)
            .maybeSingle(),
        ]);

      const feedInterests = (profileRes.data?.feed_interests ?? []) as string[];
      const searchCategoryWeights = getFeedSearchCategoryWeights(userId!);

      const likedIds = new Set<string>([
        ...(likesRes.data ?? []).map((r) => r.project_id),
        ...(imgLikesRes.data ?? []).map((r) => r.project_id),
      ]);
      const seenIds = new Set<string>([
        ...(viewsRes.data ?? []).map((r) => r.project_id),
        ...(bookmarksRes.data ?? []).map((r) => r.project_id),
        ...likedIds,
      ]);

      let aiRecs: DBProject[] = [];
      if (likedIds.size > 0) {
        const { data: recIds, error: recErr } = await supabase.rpc(
          "recommend_from_likes",
          {
            _user_id: userId!,
            _limit: 40,
          },
        );
        if (!recErr) {
          const ids = (recIds ?? []).map((r: { id: string }) => r.id);
          if (ids.length) {
            const full = await fetchPublishedFeedCards((select) =>
              supabase.from("projects").select(select).in("id", ids),
            );
            const orderMap = new Map(ids.map((id, i) => [id, i]));
            aiRecs = full.sort(
              (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0),
            );
          }
        } else if (!isOptionalQueryError(recErr)) {
          throw recErr;
        }
      }

      // Views are newest-first — preserve order for recency-weighted affinity.
      const viewedIdsOrdered = (viewsRes.data ?? []).map((r) => r.project_id);
      const signalIdList = Array.from(
        new Set([...viewedIdsOrdered, ...Array.from(seenIds)]),
      );

      const viewedCategoriesNewestFirst: string[] = [];
      const viewedOppTypesNewestFirst: string[][] = [];
      const behaviorCategories: string[] = [];

      if (signalIdList.length > 0) {
        const { data: signalProjects } = await supabase
          .from("projects")
          .select("id, category, opportunity_types")
          .in("id", signalIdList);
        const byId = new Map(
          (signalProjects ?? []).map((p) => [
            p.id,
            p as {
              id: string;
              category: string | null;
              opportunity_types: string[] | null;
            },
          ]),
        );
        for (const id of viewedIdsOrdered) {
          const p = byId.get(id);
          if (!p) continue;
          if (p.category) viewedCategoriesNewestFirst.push(p.category);
          viewedOppTypesNewestFirst.push(p.opportunity_types ?? []);
        }
        for (const p of byId.values()) {
          if (p.category) behaviorCategories.push(p.category);
        }
      }

      const localAffinity = getViewAffinityWeights();
      let categoryWeights = buildCategoryWeights({
        behaviorCategories,
        feedInterests,
        searchCategoryWeights,
      });
      categoryWeights = mergeViewCategoryWeights(
        categoryWeights,
        viewedCategoriesNewestFirst,
      );
      for (const [cat, w] of Object.entries(localAffinity.categories)) {
        categoryWeights[cat] = (categoryWeights[cat] ?? 0) + w;
      }

      const opportunityWeights = {
        ...buildOpportunityTypeWeights(viewedOppTypesNewestFirst),
      };
      for (const [t, w] of Object.entries(localAffinity.opportunityTypes)) {
        opportunityWeights[t] = (opportunityWeights[t] ?? 0) + w;
      }

      const topCats =
        pickTopCategories(categoryWeights, feedInterests).length > 0
          ? pickTopCategories(categoryWeights, feedInterests)
          : resolveTopCategories({
              behaviorCategories,
              feedInterests,
              searchCategoryWeights,
            });
      const topOppTypes = pickTopOpportunityTypes(opportunityWeights);

      const fetchPool = async (): Promise<DBProject[]> => {
        if (topCats.length > 0) {
          return fetchPublishedFeedCards((select) =>
            supabase
              .from("projects")
              .select(select)
              .eq("status", "Published")
              .in("category", topCats)
              .order("likes", { ascending: false })
              .limit(FOR_YOU_LIMIT),
          );
        }
        return fetchPublishedFeedCards((select) =>
          supabase
            .from("projects")
            .select(select)
            .eq("status", "Published")
            .order("created_at", { ascending: false })
            .limit(60),
        );
      };

      // Prefer projects whose opportunity_types overlap view affinity (extra pool).
      let oppBoost: DBProject[] = [];
      if (topOppTypes.length > 0) {
        try {
          oppBoost = await fetchPublishedFeedCards((select) =>
            supabase
              .from("projects")
              .select(select)
              .eq("status", "Published")
              .overlaps("opportunity_types", topOppTypes)
              .order("likes", { ascending: false })
              .limit(40),
          );
        } catch (oppErr) {
          if (
            !isOptionalQueryError(oppErr as { message?: string; code?: string })
          )
            throw oppErr;
        }
      }

      if (!seenIds.size && aiRecs.length === 0) {
        const personalized = await fetchPool();
        const blended = blendPersonalizedProjects(
          oppBoost,
          personalized,
          seenIds,
          { categoryWeights, opportunityWeights },
        );
        const [recentPublished, ownPublished] = await Promise.all([
          fetchRecentPublished(EXPLORE_RECENT_FILL),
          fetchPublishedFeedCards((select) =>
            supabase
              .from("projects")
              .select(select)
              .eq("status", "Published")
              .eq("owner_id", userId!)
              .order("created_at", { ascending: false })
              .limit(20),
          ),
        ]);
        return mergeExploreFeed(blended, recentPublished, ownPublished);
      }

      const catBased = await fetchPool();
      const blended = blendPersonalizedProjects(
        [...aiRecs, ...oppBoost],
        catBased,
        seenIds,
        { categoryWeights, opportunityWeights },
      );

      const [recentPublished, ownPublished] = await Promise.all([
        fetchRecentPublished(EXPLORE_RECENT_FILL),
        fetchPublishedFeedCards((select) =>
          supabase
            .from("projects")
            .select(select)
            .eq("status", "Published")
            .eq("owner_id", userId!)
            .order("created_at", { ascending: false })
            .limit(20),
        ),
      ]);

      return mergeExploreFeed(blended, recentPublished, ownPublished);
    },
    select,
  });
};

export const useProject = (id: string | undefined) =>
  useQuery({
    queryKey: ["project", id],
    queryFn: async () => {
      if (!id) return null;
      return fetchProjectRow(id);
    },
    enabled: !!id,
  });

export const useCreateProject = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TablesInsert<"projects">) =>
      writeProjectRow("insert", { row: payload }),
    onSuccess: () => {
      requestPushAsk("post");
      qc.invalidateQueries({ queryKey: ["my-projects"] });
      qc.invalidateQueries({ queryKey: ["published-projects"] });
      qc.invalidateQueries({ queryKey: ["has-published-project"] });
      qc.invalidateQueries({ queryKey: ["drill-gallery"] });
      qc.invalidateQueries({ queryKey: ["for-you-projects"] });
      qc.invalidateQueries({ queryKey: ["top-projects"] });
    },
  });
};

export const useUpdateProject = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: TablesUpdate<"projects">;
    }) => writeProjectRow("update", { id, patch }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["my-projects"] });
      qc.invalidateQueries({ queryKey: ["published-projects"] });
      qc.invalidateQueries({ queryKey: ["has-published-project"] });
      qc.invalidateQueries({ queryKey: ["for-you-projects"] });
      qc.invalidateQueries({ queryKey: ["top-projects"] });
      qc.invalidateQueries({ queryKey: ["project", vars.id] });
    },
  });
};

export const useDeleteProject = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { removeUnreferencedProjectFiles, snapshotProjectFiles } = await import("@/lib/projectMediaCleanup");
      const files = await snapshotProjectFiles(id);
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) throw error;
      // The row is gone; its images and attachments must not stay reachable by URL.
      if (files) void removeUnreferencedProjectFiles(files);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-projects"] });
      qc.invalidateQueries({ queryKey: ["published-projects"] });
      qc.invalidateQueries({ queryKey: ["has-published-project"] });
      qc.invalidateQueries({ queryKey: ["drill-gallery"] });
      qc.invalidateQueries({ queryKey: ["for-you-projects"] });
      qc.invalidateQueries({ queryKey: ["top-projects"] });
    },
  });
};
