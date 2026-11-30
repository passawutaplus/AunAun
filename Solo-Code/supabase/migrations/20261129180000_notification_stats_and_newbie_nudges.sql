-- 1) Admin notification stats (owner approved 2026-11-29): devices with push, opt-outs, sent/read by category.
-- 2) New-member nudges: one in-app + push note a day for the first days, Thai titles (owner prefers the original
--    Thai push style). Kinds start with "news." so the "News from SAMECOR" switch turns them off.

CREATE OR REPLACE FUNCTION public.admin_notification_stats(_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_days int := GREATEST(1, LEAST(COALESCE(_days, 30), 365));
  v_start timestamptz := now() - make_interval(days => v_days);
  v_out jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  WITH n AS (
    SELECT
      CASE
        WHEN kind LIKE 'chat.%' THEN 'chat'
        WHEN kind ~ '^(social\.)?follow' THEN 'follow'
        WHEN kind ~ '(comment|reply)' THEN 'comment'
        WHEN kind ~ '(like|milestone)' THEN 'like'
        WHEN kind ~ '^(hire|collab|job)' THEN 'hire'
        WHEN kind LIKE 'rec.%' THEN 'recommended'
        WHEN kind LIKE 'event%' THEN 'event'
        WHEN kind LIKE 'news.%' OR kind = 'system.announcement' THEN 'news'
        WHEN kind ~ '^(kyc|wallet|cashout|topup|deposit|escrow|payment|payout|security|account|receipt)' THEN 'account'
        ELSE 'other'
      END AS cat,
      is_read
    FROM shared.notifications
    WHERE app = 'anthem' AND created_at >= v_start AND kind !~ '^(admin_|asset_scan_)'
  )
  SELECT jsonb_build_object(
    'days', v_days,
    'members', (SELECT count(*) FROM public.profiles),
    'devices', jsonb_build_object(
      'total', (SELECT count(*) FROM shared.push_subscriptions),
      'people', (SELECT count(DISTINCT user_id) FROM shared.push_subscriptions),
      'ios', (SELECT count(*) FROM shared.push_subscriptions WHERE shell = 'ios'),
      'android', (SELECT count(*) FROM shared.push_subscriptions WHERE shell = 'android'),
      'web', (SELECT count(*) FROM shared.push_subscriptions WHERE coalesce(shell, 'web') NOT IN ('ios', 'android')),
      'active_30d', (SELECT count(*) FROM shared.push_subscriptions WHERE last_success_at >= now() - interval '30 days'),
      'new_in_period', (SELECT count(*) FROM shared.push_subscriptions WHERE created_at >= v_start)
    ),
    'opt_outs', jsonb_build_object(
      'all_off', (SELECT count(*) FROM shared.notification_preferences WHERE push_all_off),
      'paused_now', (SELECT count(*) FROM shared.notification_preferences WHERE push_paused_until > now()),
      'quiet_night_off', (SELECT count(*) FROM shared.notification_preferences WHERE push_quiet_night = false),
      'recommendations_off', (SELECT count(*) FROM shared.notification_preferences WHERE recommendations = false),
      'by_topic', coalesce((
        SELECT jsonb_object_agg(k, c) FROM (
          SELECT k, count(*) AS c
          FROM shared.notification_preferences p, jsonb_each(coalesce(p.push_off, '{}'::jsonb)) AS e(k, v)
          WHERE v = 'true'::jsonb
          GROUP BY k
        ) t), '{}'::jsonb)
    ),
    'email', jsonb_build_object(
      'weekly_on', (SELECT count(*) FROM public.profiles pr
                     LEFT JOIN shared.notification_preferences p ON p.user_id = pr.user_id
                     WHERE coalesce(p.weekly, true)),
      'chat_unread_on', (SELECT count(*) FROM public.profiles pr
                          LEFT JOIN shared.notification_preferences p ON p.user_id = pr.user_id
                          WHERE coalesce(p.email_chat_unread, true))
    ),
    'sent', jsonb_build_object(
      'total', (SELECT count(*) FROM n),
      'read', (SELECT count(*) FROM n WHERE is_read),
      'by_topic', coalesce((
        SELECT jsonb_agg(jsonb_build_object('topic', cat, 'sent', s, 'read', r) ORDER BY s DESC)
        FROM (SELECT cat, count(*) AS s, count(*) FILTER (WHERE is_read) AS r FROM n GROUP BY cat) t), '[]'::jsonb)
    ),
    'queued_now', (SELECT count(*) FROM shared.push_queue WHERE sent_at IS NULL)
  ) INTO v_out;

  RETURN v_out;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_notification_stats(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_notification_stats(integer) TO authenticated;

-- New-member nudges. At most one per person per run (daily 19:00 Bangkok), each kind once ever, only in the first
-- 9 days, and only while it still applies.
CREATE OR REPLACE FUNCTION shared.run_newbie_nudges()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  r record;
  v_sent int := 0;
BEGIN
  FOR r IN
    SELECT pr.user_id, pr.created_at,
      (pr.avatar_url IS NULL OR btrim(pr.avatar_url) = '' OR pr.bio IS NULL OR btrim(pr.bio) = '') AS profile_gap,
      NOT EXISTS (SELECT 1 FROM anthem.projects p WHERE p.owner_id = pr.user_id) AS no_work,
      NOT EXISTS (SELECT 1 FROM anthem.follows f WHERE f.follower_id = pr.user_id) AS no_follow,
      ARRAY(SELECT n.kind FROM shared.notifications n
             WHERE n.user_id = pr.user_id AND n.kind LIKE 'news.onboarding_%') AS got,
      EXISTS (SELECT 1 FROM shared.notifications n
               WHERE n.user_id = pr.user_id AND n.kind LIKE 'news.onboarding_%'
                 AND n.created_at > now() - interval '20 hours') AS sent_today
    FROM public.profiles pr
    WHERE pr.created_at <= now() - interval '20 hours'
      AND pr.created_at > now() - interval '9 days'
  LOOP
    CONTINUE WHEN r.sent_today;

    IF r.profile_gap AND NOT ('news.onboarding_profile' = ANY (r.got)) THEN
      INSERT INTO shared.notifications (user_id, app, kind, title, body, link)
      VALUES (r.user_id, 'anthem', 'news.onboarding_profile', 'ทำโปรไฟล์ให้ครบ',
              'ใส่รูปโปรไฟล์และแนะนำตัวสั้นๆ คนที่เข้ามาดูจะรู้จักคุณมากขึ้น และมีโอกาสได้งานมากขึ้น', '/settings');
      v_sent := v_sent + 1;
    ELSIF r.no_work AND r.created_at <= now() - interval '44 hours'
          AND NOT ('news.onboarding_first_work' = ANY (r.got)) THEN
      INSERT INTO shared.notifications (user_id, app, kind, title, body, link)
      VALUES (r.user_id, 'anthem', 'news.onboarding_first_work', 'ลงผลงานชิ้นแรก',
              'ผลงานชิ้นแรกช่วยให้คนค้นเจอคุณ ใช้เวลาไม่กี่นาที เริ่มจากรูปเดียวก็ได้', '/portfolio/new');
      v_sent := v_sent + 1;
    ELSIF r.no_follow AND r.created_at <= now() - interval '68 hours'
          AND NOT ('news.onboarding_follow' = ANY (r.got)) THEN
      INSERT INTO shared.notifications (user_id, app, kind, title, body, link)
      VALUES (r.user_id, 'anthem', 'news.onboarding_follow', 'ค้นหาครีเอเตอร์ที่น่าติดตาม',
              'ติดตามคนที่ชอบงาน แล้วหน้าแรกจะมีผลงานที่ตรงใจคุณมากขึ้น', '/exhibition');
      v_sent := v_sent + 1;
    END IF;
  END LOOP;
  RETURN v_sent;
END;
$function$;

REVOKE ALL ON FUNCTION shared.run_newbie_nudges() FROM PUBLIC, anon, authenticated;

-- 12:00 UTC = 19:00 Bangkok.
SELECT cron.unschedule('samecor-newbie-nudges') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'samecor-newbie-nudges');
SELECT cron.schedule('samecor-newbie-nudges', '0 12 * * *', $$SELECT shared.run_newbie_nudges();$$);
