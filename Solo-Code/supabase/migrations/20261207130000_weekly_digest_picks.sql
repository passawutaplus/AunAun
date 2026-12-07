-- Weekly summary e-mail for everyone (owner 2026-12-07): people with nothing of their own to report still get
-- "works picked for you", ranked by taste the same way as the Friday push picks (saved 4, liked 3, opened 1 in the
-- last 120 days: category x3, tags x2, tools, creator x2, plus popularity). Brand-new members with no history get
-- the popular recent works. At most one work per creator, never their own, never ones they already reacted to.

CREATE OR REPLACE FUNCTION public.weekly_digest_picks(_users uuid[], _per integer DEFAULT 4)
RETURNS TABLE (user_id uuid, picks jsonb)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH recipients AS (SELECT DISTINCT u AS user_id FROM unnest(_users) u),
  signals AS (
    SELECT b.user_id, b.project_id, 4 AS w, b.created_at AS at FROM anthem.project_bookmarks b
      JOIN recipients r ON r.user_id = b.user_id WHERE b.created_at > now() - interval '120 days'
    UNION ALL
    SELECT c.owner_id, ci.project_id, 4, ci.added_at FROM anthem.collection_items ci
      JOIN anthem.collections c ON c.id = ci.collection_id
      JOIN recipients r ON r.user_id = c.owner_id
     WHERE ci.project_id IS NOT NULL AND ci.added_at > now() - interval '120 days'
    UNION ALL
    SELECT l.user_id, l.project_id, 3, l.created_at FROM anthem.project_likes l
      JOIN recipients r ON r.user_id = l.user_id WHERE l.created_at > now() - interval '120 days'
    UNION ALL
    SELECT v.user_id, v.project_id, 1, v.viewed_at FROM anthem.project_views v
      JOIN recipients r ON r.user_id = v.user_id WHERE v.viewed_at > now() - interval '120 days'
  ),
  liked AS (
    SELECT s.user_id, s.w, p.category, p.owner_id, coalesce(p.tags, '{}') AS tags, coalesce(p.tools, '{}') AS tools
      FROM signals s JOIN anthem.projects p ON p.id = s.project_id
  ),
  cat_w AS (SELECT user_id, category AS k, sum(w) AS w FROM liked WHERE category IS NOT NULL GROUP BY 1, 2),
  tag_w AS (SELECT user_id, lower(t) AS k, sum(w) AS w FROM liked, unnest(tags) t GROUP BY 1, 2),
  tool_w AS (SELECT user_id, lower(t) AS k, sum(w) AS w FROM liked, unnest(tools) t GROUP BY 1, 2),
  owner_w AS (SELECT user_id, owner_id AS k, sum(w) AS w FROM liked GROUP BY 1, 2),
  cand AS (
    SELECT r.user_id, p.id, p.title, p.owner_id, p.cover_url, p.cover_width, p.cover_height,
           coalesce((SELECT w FROM cat_w c WHERE c.user_id = r.user_id AND c.k = p.category), 0) * 3
         + coalesce((SELECT sum(t.w) FROM tag_w t WHERE t.user_id = r.user_id AND t.k IN (SELECT lower(x) FROM unnest(coalesce(p.tags, '{}')) x)), 0) * 2
         + coalesce((SELECT sum(t.w) FROM tool_w t WHERE t.user_id = r.user_id AND t.k IN (SELECT lower(x) FROM unnest(coalesce(p.tools, '{}')) x)), 0)
         + coalesce((SELECT w FROM owner_w o WHERE o.user_id = r.user_id AND o.k = p.owner_id), 0) * 2
         + ln(1 + coalesce(p.likes, 0))
         + greatest(0, 1 - extract(epoch FROM now() - p.created_at) / 86400 / 90) AS score
    FROM recipients r
    JOIN anthem.projects p
      ON p.status = 'Published' AND p.owner_id <> r.user_id AND p.cover_url IS NOT NULL
     AND p.created_at > now() - interval '365 days'
    WHERE NOT EXISTS (SELECT 1 FROM signals s WHERE s.user_id = r.user_id AND s.project_id = p.id)
  ),
  one_per_creator AS (
    SELECT c.*, row_number() OVER (PARTITION BY c.user_id, c.owner_id ORDER BY c.score DESC, c.id) AS per_owner
      FROM cand c
  ),
  ranked AS (
    SELECT o.*, row_number() OVER (PARTITION BY o.user_id ORDER BY o.score DESC, o.id) AS rn
      FROM one_per_creator o WHERE o.per_owner = 1
  )
  SELECT rk.user_id,
         jsonb_agg(jsonb_build_object(
           'id', rk.id, 'title', rk.title, 'cover_url', rk.cover_url,
           'cover_width', rk.cover_width, 'cover_height', rk.cover_height,
           'creator', coalesce(nullif(pr.display_name, ''), pr.username)
         ) ORDER BY rk.rn)
    FROM ranked rk
    LEFT JOIN public.profiles pr ON pr.user_id = rk.owner_id
   WHERE rk.rn <= greatest(1, least(coalesce(_per, 4), 8))
   GROUP BY rk.user_id;
$function$;

REVOKE ALL ON FUNCTION public.weekly_digest_picks(uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.weekly_digest_picks(uuid[], integer) TO service_role;
