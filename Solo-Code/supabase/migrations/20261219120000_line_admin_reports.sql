-- Admin LINE group, new schedule (owner asked 2026-12-19, Picker left out):
--   * one morning card at 09:00 Bangkok ("morning") replaces the two 09:00 cards "digest" and "page_stats";
--   * a weekly summary on Mondays at 09:01 ("weekly", the 7 days before that Monday);
--   * a monthly summary on the 1st at 09:02 ("monthly", the whole previous month).
-- The new-member batches every 2 hours (line-admin-members) and the instant alerts stay as they are.
-- The old "digest" / "page_stats" kinds keep working in line-admin-notify, they are only no longer scheduled.
-- Every function below is SECURITY DEFINER and callable by service_role only (the edge function).

ALTER TABLE public.admin_line_outbox DROP CONSTRAINT IF EXISTS admin_line_outbox_kind_check;
ALTER TABLE public.admin_line_outbox ADD CONSTRAINT admin_line_outbox_kind_check
  CHECK (kind = ANY (ARRAY['member', 'feedback', 'report', 'digest', 'event', 'trend', 'creator_invite',
                           'sponsor', 'shop_order', 'donation', 'waitlist', 'page_stats',
                           'morning', 'weekly', 'monthly']));

-- Our own test accounts, left out of every count (same rule as admin_line_digest).
CREATE OR REPLACE FUNCTION public.admin_line_test_ids()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(array_agg(id), '{}')
    FROM auth.users
   WHERE email ~* '@example\.(com|test)$' OR lower(email) = 'tester@samecor.com';
$$;

-- New confirmed accounts in [_from, _to) by how they signed in: google / apple / line / facebook / email.
CREATE OR REPLACE FUNCTION public.admin_line_provider_counts(_from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_object_agg(p, n), '{}'::jsonb)
    FROM (
      SELECT CASE coalesce(u.raw_app_meta_data ->> 'provider', 'email')
               WHEN 'custom:line' THEN 'line'
               ELSE coalesce(u.raw_app_meta_data ->> 'provider', 'email')
             END AS p,
             count(*) AS n
        FROM auth.users u
       WHERE u.email_confirmed_at >= _from AND u.email_confirmed_at < _to
         AND NOT (u.id = ANY (public.admin_line_test_ids()))
       GROUP BY 1
    ) x;
$$;

-- People who did something while signed in during [_from, _to): browsed, chatted or saved a work.
CREATE OR REPLACE FUNCTION public.admin_line_active_count(_from timestamptz, _to timestamptz)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(DISTINCT uid)::integer
    FROM (
      SELECT e.user_id AS uid FROM public.product_events e
       WHERE e.created_at >= _from AND e.created_at < _to AND e.user_id IS NOT NULL
      UNION
      SELECT m.sender_id FROM shared.messages m
       WHERE m.created_at >= _from AND m.created_at < _to
      UNION
      SELECT p.owner_id FROM anthem.projects p
       WHERE p.updated_at >= _from AND p.updated_at < _to
    ) a
   WHERE uid IS NOT NULL AND NOT (uid = ANY (public.admin_line_test_ids()));
$$;

-- Partner page links (samecor.com/go/<slug>) over [_from, _to): taps, unique people, sign-ups.
CREATE OR REPLACE FUNCTION public.admin_line_pages_range(_from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH taps AS (
    SELECT e.id, e.created_at, e.props ->> 'source' AS source, nullif(e.props ->> 'page', '') AS label,
           coalesce(e.props ->> 'visitor', e.id::text) || '|' || coalesce(e.props ->> 'day', '') AS person
      FROM public.product_events e
     WHERE e.event_name = 'cta_ecosystem'
       AND e.props ->> 'landing' = 'smart_link'
       AND coalesce(e.props ->> 'source', '') <> ''
       AND e.created_at < _to
  ),
  per AS (
    SELECT t.source,
           (array_agg(t.label ORDER BY t.created_at DESC) FILTER (WHERE t.label IS NOT NULL))[1] AS label,
           count(*) FILTER (WHERE t.created_at >= _from) AS taps,
           count(DISTINCT t.person) FILTER (WHERE t.created_at >= _from) AS people,
           (SELECT count(*) FROM auth.users u
             WHERE u.raw_user_meta_data -> 'signup_source' ->> 'source' = t.source
               AND u.created_at >= _from AND u.created_at < _to) AS signups
      FROM taps t
     GROUP BY t.source
  )
  SELECT coalesce(jsonb_agg(to_jsonb(per) ORDER BY per.signups DESC, per.taps DESC, per.source), '[]'::jsonb)
    FROM per;
$$;

-- Most-viewed works over [_from, _to), and the creators behind them.
CREATE OR REPLACE FUNCTION public.admin_line_top_works(_from timestamptz, _to timestamptz, _limit integer DEFAULT 5)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('title', left(x.title, 40), 'owner', x.owner, 'views', x.views)
                            ORDER BY x.views DESC), '[]'::jsonb)
    FROM (
      SELECT p.title, pr.username::text AS owner, count(*) AS views
        FROM public.product_events e
        JOIN anthem.projects p ON p.id::text = e.props ->> 'project_id'
        LEFT JOIN public.profiles pr ON pr.id = p.owner_id
       WHERE e.event_name = 'project_view'
         AND e.created_at >= _from AND e.created_at < _to
         AND coalesce(e.referrer, '') !~* 'localhost|127\.0\.0\.1|\.vercel\.app'
         AND (e.user_id IS NULL OR NOT (e.user_id = ANY (public.admin_line_test_ids())))
       GROUP BY p.id, p.title, pr.username
       ORDER BY views DESC
       LIMIT greatest(1, least(_limit, 10))
    ) x;
$$;

CREATE OR REPLACE FUNCTION public.admin_line_top_creators(_from timestamptz, _to timestamptz, _limit integer DEFAULT 3)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'username', x.username, 'views', x.views, 'works', x.works)
                            ORDER BY x.views DESC), '[]'::jsonb)
    FROM (
      SELECT coalesce(nullif(pr.display_name, ''), pr.username)::text AS name, pr.username::text AS username,
             count(*) AS views, count(DISTINCT p.id) AS works
        FROM public.product_events e
        JOIN anthem.projects p ON p.id::text = e.props ->> 'project_id'
        JOIN public.profiles pr ON pr.id = p.owner_id
       WHERE e.event_name = 'project_view'
         AND e.created_at >= _from AND e.created_at < _to
         AND coalesce(e.referrer, '') !~* 'localhost|127\.0\.0\.1|\.vercel\.app'
         AND (e.user_id IS NULL OR NOT (e.user_id = ANY (public.admin_line_test_ids())))
         AND NOT (p.owner_id = ANY (public.admin_line_test_ids()))
       GROUP BY pr.id, pr.display_name, pr.username
       ORDER BY views DESC
       LIMIT greatest(1, least(_limit, 10))
    ) x;
$$;

CREATE OR REPLACE FUNCTION public.admin_line_confirmed_between(_from timestamptz, _to timestamptz)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer FROM auth.users u
   WHERE u.email_confirmed_at >= _from AND u.email_confirmed_at < _to
     AND NOT (u.id = ANY (public.admin_line_test_ids()));
$$;

-- Morning card: yesterday's digest + page links + how new people signed in + what waits for the admin + site status.
CREATE OR REPLACE FUNCTION public.admin_line_morning()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  day_from timestamptz := now() - interval '24 hours';
BEGIN
  RETURN jsonb_build_object(
    'digest', public.admin_line_digest(),
    'pages', public.admin_line_page_stats(),
    'logins', public.admin_line_provider_counts(day_from, now()),
    'pending', jsonb_build_object(
      'feedback',  (SELECT count(*) FROM anthem.app_feedback WHERE status = 'new'),
      'reports',   (SELECT count(*) FROM anthem.user_reports WHERE status IN ('open', 'reviewing')),
      'invites',   (SELECT count(*) FROM anthem.creator_invitations WHERE status = 'submitted'),
      'orders',    (SELECT count(*) FROM anthem.shop_orders WHERE status = 'new' AND NOT coalesce(is_test, false)),
      'sponsors',  (SELECT count(*) FROM anthem.sponsor_inquiries WHERE status = 'new' AND NOT coalesce(is_test, false)),
      'donations', (SELECT count(*) FROM anthem.donations WHERE status = 'pledged' AND NOT coalesce(is_test, false))
    ),
    'uptime', coalesce((SELECT jsonb_agg(jsonb_build_object('url', us.url, 'up', us.is_up, 'since', us.since) ORDER BY us.url)
                          FROM public.uptime_state us WHERE us.url !~* 'picker'), '[]'::jsonb)
  );
END;
$$;

-- Weekly summary: the 7 Bangkok days before _end (default: today, so a Monday run covers Monday to Sunday).
CREATE OR REPLACE FUNCTION public.admin_line_weekly(_end date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e date := coalesce(_end, (now() AT TIME ZONE 'Asia/Bangkok')::date);
  t_to timestamptz := e::timestamp AT TIME ZONE 'Asia/Bangkok';
  t_from timestamptz := (e - 7)::timestamp AT TIME ZONE 'Asia/Bangkok';
  p_from timestamptz := (e - 14)::timestamp AT TIME ZONE 'Asia/Bangkok';
  test_ids uuid[] := public.admin_line_test_ids();
BEGIN
  RETURN jsonb_build_object(
    'from', to_char(e - 7, 'YYYY-MM-DD'),
    'to', to_char(e - 1, 'YYYY-MM-DD'),
    'total_members', (SELECT count(*) FROM auth.users WHERE email_confirmed_at < t_to AND NOT (id = ANY (test_ids))),
    'new_members', public.admin_line_confirmed_between(t_from, t_to),
    'new_members_prev', public.admin_line_confirmed_between(p_from, t_from),
    'logins', public.admin_line_provider_counts(t_from, t_to),
    'active', public.admin_line_active_count(t_from, t_to),
    'active_prev', public.admin_line_active_count(p_from, t_from),
    -- people who joined the week before: how many published a first work within 7 days of joining
    'cohort', public.admin_line_confirmed_between(p_from, t_from),
    'cohort_posted', (SELECT count(*) FROM auth.users u
                       WHERE u.email_confirmed_at >= p_from AND u.email_confirmed_at < t_from
                         AND NOT (u.id = ANY (test_ids))
                         AND EXISTS (SELECT 1 FROM anthem.projects p
                                      WHERE p.owner_id = u.id AND p.status = 'Published'
                                        AND p.created_at < u.email_confirmed_at + interval '7 days')),
    'new_works', (SELECT count(*) FROM anthem.projects
                   WHERE created_at >= t_from AND created_at < t_to AND status = 'Published'
                     AND NOT (owner_id = ANY (test_ids))),
    'pages', public.admin_line_pages_range(t_from, t_to),
    'top_works', public.admin_line_top_works(t_from, t_to, 5),
    'top_creators', public.admin_line_top_creators(t_from, t_to, 3)
  );
END;
$$;

-- Monthly summary: the whole Bangkok month _month (default: the month before the current one).
CREATE OR REPLACE FUNCTION public.admin_line_monthly(_month date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m date := date_trunc('month', coalesce(_month,
              (date_trunc('month', (now() AT TIME ZONE 'Asia/Bangkok')::date) - interval '1 month')::date))::date;
  m_from timestamptz := m::timestamp AT TIME ZONE 'Asia/Bangkok';
  m_to timestamptz := (m + interval '1 month')::timestamp AT TIME ZONE 'Asia/Bangkok';
  p_from timestamptz := (m - interval '1 month')::timestamp AT TIME ZONE 'Asia/Bangkok';
  test_ids uuid[] := public.admin_line_test_ids();
  cohort integer;
  retained integer;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM public.product_events e WHERE e.user_id = u.id AND e.created_at >= m_from AND e.created_at < m_to
           UNION ALL
           SELECT 1 FROM shared.messages s WHERE s.sender_id = u.id AND s.created_at >= m_from AND s.created_at < m_to
           UNION ALL
           SELECT 1 FROM anthem.projects p WHERE p.owner_id = u.id AND p.updated_at >= m_from AND p.updated_at < m_to))
    INTO cohort, retained
    FROM auth.users u
   WHERE u.email_confirmed_at >= p_from AND u.email_confirmed_at < m_from
     AND NOT (u.id = ANY (test_ids));

  RETURN jsonb_build_object(
    'month', to_char(m, 'YYYY-MM'),
    'total_members', (SELECT count(*) FROM auth.users WHERE email_confirmed_at < m_to AND NOT (id = ANY (test_ids))),
    'total_members_prev', (SELECT count(*) FROM auth.users WHERE email_confirmed_at < m_from AND NOT (id = ANY (test_ids))),
    'new_members', public.admin_line_confirmed_between(m_from, m_to),
    'new_members_prev', public.admin_line_confirmed_between(p_from, m_from),
    'logins', public.admin_line_provider_counts(m_from, m_to),
    'active', public.admin_line_active_count(m_from, m_to),
    'active_prev', public.admin_line_active_count(p_from, m_from),
    'cohort', cohort,
    'retained', retained,
    'new_works', (SELECT count(*) FROM anthem.projects
                   WHERE created_at >= m_from AND created_at < m_to AND status = 'Published'
                     AND NOT (owner_id = ANY (test_ids))),
    'orders', (SELECT count(*) FROM anthem.shop_orders
                WHERE created_at >= m_from AND created_at < m_to AND status IN ('paid', 'shipped')
                  AND NOT coalesce(is_test, false)),
    'orders_thb', (SELECT coalesce(sum(total_thb), 0) FROM anthem.shop_orders
                    WHERE created_at >= m_from AND created_at < m_to AND status IN ('paid', 'shipped')
                      AND NOT coalesce(is_test, false)),
    'donations', (SELECT count(*) FROM anthem.donations
                   WHERE created_at >= m_from AND created_at < m_to AND status = 'received'
                     AND NOT coalesce(is_test, false)),
    'donations_thb', (SELECT coalesce(sum(amount_thb), 0) FROM anthem.donations
                       WHERE created_at >= m_from AND created_at < m_to AND status = 'received'
                         AND NOT coalesce(is_test, false)),
    'sponsors', (SELECT count(*) FROM anthem.sponsor_inquiries
                  WHERE created_at >= m_from AND created_at < m_to AND NOT coalesce(is_test, false)),
    'top_creators', public.admin_line_top_creators(m_from, m_to, 3)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_line_enqueue(_kind text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _kind NOT IN ('morning', 'weekly', 'monthly') THEN
    RETURN;
  END IF;
  INSERT INTO public.admin_line_outbox (kind) VALUES (_kind);
  PERFORM public.admin_line_wake();
EXCEPTION WHEN OTHERS THEN
  NULL;
END;
$$;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'admin_line_test_ids()',
    'admin_line_provider_counts(timestamptz, timestamptz)',
    'admin_line_active_count(timestamptz, timestamptz)',
    'admin_line_pages_range(timestamptz, timestamptz)',
    'admin_line_top_works(timestamptz, timestamptz, integer)',
    'admin_line_top_creators(timestamptz, timestamptz, integer)',
    'admin_line_confirmed_between(timestamptz, timestamptz)',
    'admin_line_morning()',
    'admin_line_weekly(date)',
    'admin_line_monthly(date)',
    'admin_line_enqueue(text)'
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END;
$$;

-- Schedules (pg_cron runs in UTC; 02:00 UTC = 09:00 Bangkok).
DO $$
BEGIN
  PERFORM cron.unschedule('line-admin-digest');
EXCEPTION WHEN OTHERS THEN NULL;
END;
$$;
DO $$
BEGIN
  PERFORM cron.unschedule('line-admin-page-stats');
EXCEPTION WHEN OTHERS THEN NULL;
END;
$$;
DO $$
BEGIN
  PERFORM cron.unschedule(j) FROM unnest(ARRAY['line-admin-morning', 'line-admin-weekly', 'line-admin-monthly']) j
   WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = j);
END;
$$;
SELECT cron.schedule('line-admin-morning', '0 2 * * *', $$select public.admin_line_enqueue('morning')$$);
SELECT cron.schedule('line-admin-weekly', '1 2 * * 1', $$select public.admin_line_enqueue('weekly')$$);
SELECT cron.schedule('line-admin-monthly', '2 2 1 * *', $$select public.admin_line_enqueue('monthly')$$);
