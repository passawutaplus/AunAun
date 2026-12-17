-- "Stat จากเพจ": one LINE card a day at 09:00 Bangkok in the admin group, with yesterday's numbers for every
-- partner page link (samecor.com/go/<slug>, see Anthem-Code/smart-links.js). Owner asked 2026-12-17.
-- Taps come from product_events (event cta_ecosystem, props.landing = smart_link); unique people are the
-- daily visitor keys (no cookies, no IP kept); sign-ups are accounts whose user_metadata.signup_source.source
-- matches the page's source.

ALTER TABLE public.admin_line_outbox DROP CONSTRAINT IF EXISTS admin_line_outbox_kind_check;
ALTER TABLE public.admin_line_outbox ADD CONSTRAINT admin_line_outbox_kind_check
  CHECK (kind = ANY (ARRAY['member', 'feedback', 'report', 'digest', 'event', 'trend', 'creator_invite',
                           'sponsor', 'shop_order', 'donation', 'waitlist', 'page_stats']));

CREATE OR REPLACE FUNCTION public.admin_line_page_stats(_day date DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH d AS (
    SELECT coalesce(_day, (now() AT TIME ZONE 'Asia/Bangkok')::date - 1) AS day
  ),
  taps AS (
    SELECT
      e.id,
      e.props->>'source' AS source,
      nullif(e.props->>'page', '') AS label,
      coalesce(e.props->>'device', 'web') AS device,
      e.props->>'visitor' AS visitor,
      coalesce(e.props->>'day', to_char(e.created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'))::date AS tap_day,
      e.created_at
    FROM public.product_events e
    WHERE e.event_name = 'cta_ecosystem'
      AND e.props->>'landing' = 'smart_link'
      AND coalesce(e.props->>'source', '') <> ''
  ),
  sources AS (
    SELECT t.source,
           (array_agg(t.label ORDER BY t.created_at DESC) FILTER (WHERE t.label IS NOT NULL))[1] AS label,
           count(*) AS taps_total
    FROM taps t
    GROUP BY t.source
  ),
  signups AS (
    SELECT u.raw_user_meta_data->'signup_source'->>'source' AS source,
           (u.created_at AT TIME ZONE 'Asia/Bangkok')::date AS signup_day
    FROM auth.users u
    WHERE u.raw_user_meta_data->'signup_source'->>'source' IN (SELECT source FROM sources)
  ),
  per_page AS (
    SELECT
      s.source,
      s.label,
      (SELECT count(*) FROM taps t, d WHERE t.source = s.source AND t.tap_day = d.day) AS taps,
      (SELECT count(DISTINCT coalesce(t.visitor, t.id::text)) FROM taps t, d
        WHERE t.source = s.source AND t.tap_day = d.day) AS people,
      (SELECT count(*) FROM taps t, d WHERE t.source = s.source AND t.tap_day = d.day - 1) AS taps_prev,
      (SELECT coalesce(jsonb_object_agg(x.device, x.n), '{}'::jsonb)
         FROM (SELECT t.device, count(*) AS n FROM taps t, d
               WHERE t.source = s.source AND t.tap_day = d.day GROUP BY t.device) x) AS devices,
      (SELECT count(*) FROM signups g, d WHERE g.source = s.source AND g.signup_day = d.day) AS signups,
      s.taps_total,
      (SELECT count(*) FROM signups g WHERE g.source = s.source) AS signups_total
    FROM sources s
  )
  SELECT jsonb_build_object(
    'day', to_char((SELECT day FROM d), 'YYYY-MM-DD'),
    'pages', coalesce(
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.taps DESC, p.taps_total DESC, p.source) FROM per_page p),
      '[]'::jsonb)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.admin_line_page_stats(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_page_stats(date) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_line_enqueue_page_stats()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.admin_line_outbox (kind) VALUES ('page_stats');
  PERFORM public.admin_line_wake();
EXCEPTION WHEN OTHERS THEN
  NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_line_enqueue_page_stats() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('line-admin-page-stats', '0 2 * * *', $$select public.admin_line_enqueue_page_stats()$$);
