-- SAMECOR Creative First Step · Open Call 2027 in the admin LINE morning card (owner 2026-12-21).
-- While entries are open (15 Jan – 25 Feb 2027, Bangkok time) the 09:00 card also says how many #Firststep works
-- came in since the card before, how many there are so far, and lists the new ones so the team can look them over
-- for works that break the rules (next to the report button that already exists). The 26 Feb card still covers the
-- last day; from 27 Feb the section is gone again. Everything else on the card stays as it was.
--
-- A work is an entry when it is published and one of its tags is "Firststep" in any case, with or without "#"
-- (Anthem-Code/src/redesign/firststep/firstStep.ts). A tag can be added to an older work later, so "new" means
-- "first seen by this card", not "uploaded in the last 24 hours": admin_line_first_step_seen keeps when the card
-- first saw each entry. Retries of the same card (within a few hours) still show the same works as new.

CREATE TABLE IF NOT EXISTS public.admin_line_first_step_seen (
  project_id uuid PRIMARY KEY,
  first_seen_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_line_first_step_seen ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_line_first_step_seen FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_line_first_step_seen TO service_role;

-- Published #Firststep works at _now, our own test accounts left out.
CREATE OR REPLACE FUNCTION public.admin_line_first_step_entries(_now timestamptz DEFAULT now())
RETURNS TABLE (id uuid, title text, owner_id uuid, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.title, p.owner_id, p.created_at
    FROM anthem.projects p
   WHERE p.status = 'Published'
     AND p.created_at < _now
     AND NOT (p.owner_id = ANY (public.admin_line_test_ids()))
     AND EXISTS (SELECT 1 FROM unnest(p.tags) t WHERE lower(btrim(t, '# ')) = 'firststep');
$$;

-- The First Step part of the morning card, or null outside the entry period.
-- _record = false only looks (for samples and checks): nothing is marked as seen.
CREATE OR REPLACE FUNCTION public.admin_line_first_step(_now timestamptz DEFAULT now(), _record boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  opens timestamptz := timestamptz '2027-01-15 00:00:00+07';
  closes timestamptz := timestamptz '2027-02-26 00:00:00+07';
  new_since timestamptz := _now - interval '20 hours'; -- the card runs once a day; covers retries of the same card
  result jsonb;
BEGIN
  IF _now < opens OR _now >= closes + interval '1 day' THEN
    RETURN NULL;
  END IF;

  IF _record THEN
    INSERT INTO public.admin_line_first_step_seen (project_id, first_seen_at)
    SELECT e.id, _now FROM public.admin_line_first_step_entries(_now) e
    ON CONFLICT (project_id) DO NOTHING;
  END IF;

  WITH e AS (
    SELECT x.id, x.title, x.owner_id, x.created_at, coalesce(s.first_seen_at, _now) AS seen_at
      FROM public.admin_line_first_step_entries(_now) x
      LEFT JOIN public.admin_line_first_step_seen s ON s.project_id = x.id
  ),
  fresh AS (
    SELECT * FROM e WHERE seen_at > new_since
  )
  SELECT jsonb_build_object(
    'opens', to_char(opens AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
    'closes', to_char((closes - interval '1 day') AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
    'day', ((_now AT TIME ZONE 'Asia/Bangkok')::date - (opens AT TIME ZONE 'Asia/Bangkok')::date) + 1,
    'days', ((closes AT TIME ZONE 'Asia/Bangkok')::date - (opens AT TIME ZONE 'Asia/Bangkok')::date),
    'days_left', greatest(0, ((closes AT TIME ZONE 'Asia/Bangkok')::date - (_now AT TIME ZONE 'Asia/Bangkok')::date)),
    'new_works', (SELECT count(*) FROM fresh),
    'new_people', (SELECT count(DISTINCT f.owner_id) FROM fresh f
                    WHERE NOT EXISTS (SELECT 1 FROM e o WHERE o.owner_id = f.owner_id AND o.seen_at <= new_since)),
    'total_works', (SELECT count(*) FROM e),
    'total_people', (SELECT count(DISTINCT owner_id) FROM e),
    'signups', public.admin_line_confirmed_between(opens, _now),
    'works', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', x.id, 'title', left(x.title, 60), 'owner', x.owner,
                                          'older', x.older) ORDER BY x.created_at DESC)
        FROM (SELECT f.id, f.title, f.created_at, pr.username::text AS owner,
                     f.created_at < f.seen_at - interval '1 day' AS older
                FROM fresh f
                LEFT JOIN public.profiles pr ON pr.id = f.owner_id
               ORDER BY f.created_at DESC
               LIMIT 8) x), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

-- Morning card: as before (20261219120000_line_admin_reports.sql), plus 'first_step' while entries are open.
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
                          FROM public.uptime_state us WHERE us.url !~* 'picker'), '[]'::jsonb),
    'first_step', public.admin_line_first_step()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_line_first_step_entries(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_first_step_entries(timestamptz) TO service_role;
REVOKE EXECUTE ON FUNCTION public.admin_line_first_step(timestamptz, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_first_step(timestamptz, boolean) TO service_role;
REVOKE EXECUTE ON FUNCTION public.admin_line_morning() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_morning() TO service_role;
