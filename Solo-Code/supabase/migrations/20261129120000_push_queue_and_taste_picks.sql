-- Push, round 2 (2026-11-29, agreed with the founder):
-- 1. shared.push_queue: pushes that wait. send-push puts new followers here until 20:00 Bangkok (one summary
--    a day) and anything that is not chat / hiring / money here during quiet hours 22:00–08:00.
--    push-flush (hourly cron below) sends what is due, dropping rows already read in the app.
-- 2. anthem.queue_weekly_picks() now picks by taste, Pinterest style: what you liked, saved and opened
--    (category, tags, tools, creators) scores unseen works; titled "เพราะคุณถูกใจ “…”" when it can name
--    the work that led to the picks. Same slot as before (Friday 19:05 Bangkok).
-- 3. Thai titles for the recommendation pushes.

-- 1 ── queue ─────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS shared.push_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL UNIQUE REFERENCES shared.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind text NOT NULL,
  send_after timestamptz NOT NULL,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_queue_due_idx ON shared.push_queue (send_after) WHERE sent_at IS NULL;
-- Only the edge functions (service role) touch it.
ALTER TABLE shared.push_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shared.push_queue FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION shared.flush_push_queue()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret text;
BEGIN
  -- Old sent rows are only bookkeeping.
  DELETE FROM shared.push_queue WHERE sent_at < now() - interval '14 days';
  IF NOT EXISTS (SELECT 1 FROM shared.push_queue WHERE sent_at IS NULL AND send_after <= now()) THEN
    RETURN;
  END IF;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret' LIMIT 1;
  IF v_secret IS NULL THEN
    RETURN;
  END IF;
  PERFORM net.http_post(
    url := 'https://zkflkpbmbozrchqncpzi.supabase.co/functions/v1/push-flush',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END $$;
REVOKE EXECUTE ON FUNCTION shared.flush_push_queue() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('samecor-push-flush') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'samecor-push-flush');
-- Minute 1 of every hour: catches 08:00 and 20:00 Bangkok (01:00 / 13:00 UTC) and anything left over.
SELECT cron.schedule('samecor-push-flush', '1 * * * *', 'select shared.flush_push_queue()');

-- 2 ── taste picks ───────────────────────────────────────────────────────────────────────────────────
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
    WHERE rk.rn <= 3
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
           CASE WHEN cardinality(ids) > 2 THEN ' และอีก 1' ELSE '' END,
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

-- 3 ── Thai title for the daily "new from people you follow" push (body unchanged) ─────────────────────
CREATE OR REPLACE FUNCTION anthem.queue_following_digest()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  inserted integer;
BEGIN
  WITH cand AS (
    SELECT r.user_id, p.id, p.title, p.owner_id,
           row_number() OVER (PARTITION BY r.user_id ORDER BY p.likes DESC NULLS LAST, p.created_at DESC) AS rn
    FROM shared.recommendation_recipients() r
    JOIN anthem.follows f ON f.follower_id = r.user_id
    JOIN anthem.projects p
      ON p.owner_id = f.following_id
     AND p.status = 'Published'
     AND p.created_at > now() - interval '26 hours'
     AND p.owner_id <> r.user_id
    WHERE NOT EXISTS (SELECT 1 FROM anthem.project_views v WHERE v.user_id = r.user_id AND v.project_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM anthem.project_likes l WHERE l.user_id = r.user_id AND l.project_id = p.id)
  ),
  picked AS (
    SELECT user_id,
           array_agg(id ORDER BY rn) AS ids,
           array_agg(owner_id ORDER BY rn) AS owners,
           array_agg(title ORDER BY rn) AS titles
    FROM cand WHERE rn <= 2
    GROUP BY user_id
  ),
  named AS (
    SELECT pk.*,
           coalesce(nullif(trim(a.display_name), ''), a.username, 'ครีเอเตอร์') AS name1,
           coalesce(nullif(trim(b.display_name), ''), b.username, 'ครีเอเตอร์') AS name2
    FROM picked pk
    LEFT JOIN public.profiles a ON a.user_id = pk.owners[1]
    LEFT JOIN public.profiles b ON b.user_id = pk.owners[2]
  ),
  ins AS (
    INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
    SELECT user_id, 'anthem', 'rec.following', 'ผลงานใหม่จากคนที่คุณติดตาม',
           CASE
             WHEN cardinality(ids) = 1 THEN name1 || ' ลงผลงานใหม่ — ' || coalesce(titles[1], '')
             WHEN owners[1] = owners[2] THEN name1 || ' ลงผลงานใหม่ 2 ชิ้น'
             ELSE name1 || ' และ ' || name2 || ' ลงผลงานใหม่'
           END,
           '/project/' || ids[1],
           jsonb_build_object('project_ids', to_jsonb(ids), 'actor_id', owners[1],
                              'idempotency_key', 'rec.following:' || user_id || ':' || current_date)
    FROM named
    RETURNING 1
  )
  SELECT count(*) INTO inserted FROM ins;
  RETURN inserted;
END $$;
