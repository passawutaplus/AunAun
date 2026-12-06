-- Weekly picks, Pinterest style: alternate week by week between 5 picks (odd ISO weeks) and 3 picks (even weeks),
-- so the notification shows a strip of 5 or 3 thumbnails. Only two things change vs 20261129120000_push_queue_and_taste_picks.sql:
--   WHERE rk.rn <= CASE WHEN extract(week FROM current_date)::int % 2 = 1 THEN 5 ELSE 3 END   and   ' และอีก ' || (cardinality(ids) - 2) in the body.
-- NOT applied yet: waits for the owner's OK (production DB change).
CREATE OR REPLACE FUNCTION anthem.queue_weekly_picks()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  inserted integer;
BEGIN
  WITH recipients AS (
    SELECT r.user_id FROM shared.recommendation_recipients() r
  ),
  -- What each person reacted to in the last 120 days, weighted: saved 4, liked 3, opened 1.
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
    SELECT s.user_id, s.w, s.at, p.id, p.title, p.category, p.owner_id,
           coalesce(p.tags, '{}') AS tags, coalesce(p.tools, '{}') AS tools
    FROM signals s JOIN anthem.projects p ON p.id = s.project_id
  ),
  cat_w AS (SELECT user_id, category AS k, sum(w) AS w FROM liked WHERE category IS NOT NULL GROUP BY 1, 2),
  tag_w AS (SELECT user_id, lower(t) AS k, sum(w) AS w FROM liked, unnest(tags) t GROUP BY 1, 2),
  tool_w AS (SELECT user_id, lower(t) AS k, sum(w) AS w FROM liked, unnest(tools) t GROUP BY 1, 2),
  owner_w AS (SELECT user_id, owner_id AS k, sum(w) AS w FROM liked GROUP BY 1, 2),
  -- The most recent work they saved or liked: the "because you liked …" seed.
  seed AS (
    SELECT DISTINCT ON (user_id) user_id, id AS seed_id, title AS seed_title, category AS seed_cat, tags AS seed_tags
    FROM liked WHERE w >= 3 ORDER BY user_id, at DESC
  ),
  cand AS (
    SELECT r.user_id, p.id, p.title, p.category, coalesce(p.tags, '{}') AS tags,
           coalesce((SELECT w FROM cat_w c WHERE c.user_id = r.user_id AND c.k = p.category), 0) * 3
         + coalesce((SELECT sum(t.w) FROM tag_w t WHERE t.user_id = r.user_id AND t.k IN (SELECT lower(x) FROM unnest(p.tags) x)), 0) * 2
         + coalesce((SELECT sum(t.w) FROM tool_w t WHERE t.user_id = r.user_id AND t.k IN (SELECT lower(x) FROM unnest(p.tools) x)), 0)
         + coalesce((SELECT w FROM owner_w o WHERE o.user_id = r.user_id AND o.k = p.owner_id), 0) * 2
         + ln(1 + coalesce(p.likes, 0)) AS score
    FROM recipients r
    JOIN anthem.projects p
      ON p.status = 'Published'
     AND p.owner_id <> r.user_id
     AND p.cover_url IS NOT NULL
     AND p.created_at > now() - interval '365 days'
    WHERE NOT EXISTS (SELECT 1 FROM signals s WHERE s.user_id = r.user_id AND s.project_id = p.id)
      -- Not picked for them in the last 8 weeks.
      AND NOT EXISTS (
        SELECT 1 FROM shared.notifications n
        WHERE n.user_id = r.user_id AND n.kind = 'rec.weekly' AND n.created_at > now() - interval '56 days'
          AND n.metadata -> 'project_ids' ? p.id::text
      )
  ),
  ranked AS (
    SELECT c.*, row_number() OVER (PARTITION BY c.user_id ORDER BY c.score DESC, c.id) AS rn FROM cand c
  ),
  picked AS (
    SELECT rk.user_id,
           array_agg(rk.id ORDER BY rk.rn) AS ids,
           array_agg(rk.title ORDER BY rk.rn) AS titles,
           -- Name the seed only when the top pick really shares its category or a tag.
           bool_or(rk.rn = 1 AND s.seed_id IS NOT NULL
                   AND (rk.category IS NOT DISTINCT FROM s.seed_cat OR rk.tags && s.seed_tags)) AS seeded,
           max(s.seed_title) AS seed_title,
           max(s.seed_id::text) AS seed_id
    FROM ranked rk LEFT JOIN seed s ON s.user_id = rk.user_id
    WHERE rk.rn <= CASE WHEN extract(week FROM current_date)::int % 2 = 1 THEN 5 ELSE 3 END
    GROUP BY rk.user_id
    HAVING count(*) >= 2
  ),
  ins AS (
    INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
    SELECT user_id, 'anthem', 'rec.weekly',
           CASE WHEN seeded AND coalesce(seed_title, '') <> ''
                THEN 'เพราะคุณถูกใจ “' || left(seed_title, 40) || '”'
                ELSE 'คัดมาให้คุณสัปดาห์นี้' END,
           cardinality(ids) || ' ผลงานที่น่าจะถูกใจคุณ — ' ||
           coalesce(titles[1], '') || ', ' || coalesce(titles[2], '') ||
           CASE WHEN cardinality(ids) > 2 THEN ' และอีก ' || (cardinality(ids) - 2) ELSE '' END,
           '/project/' || ids[1],
           jsonb_build_object('project_ids', to_jsonb(ids), 'seed_project_id', CASE WHEN seeded THEN seed_id END,
                              'idempotency_key', 'rec.weekly:' || user_id || ':' || current_date)
    FROM picked
    RETURNING 1
  )
  SELECT count(*) INTO inserted FROM ins;
  RETURN inserted;
END $$;
REVOKE EXECUTE ON FUNCTION anthem.queue_weekly_picks() FROM PUBLIC, anon, authenticated;
