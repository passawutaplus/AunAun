-- Event Moments on multi-venue events (owner 2026-12-12): the big event's wall also shows the Moments posted at its
-- venues, each card labelled with the venue name. A venue page has its own wall (its own moments only).
-- Also: a venue with no date of its own can take moments once its event has started.
-- Replaces list_event_moments (two extra columns) and event_moment_stats (counts venues too).

DROP FUNCTION IF EXISTS public.list_event_moments(uuid, text, integer, integer);

CREATE FUNCTION public.list_event_moments(_event_id uuid, _sort text DEFAULT 'latest', _limit integer DEFAULT 24, _offset integer DEFAULT 0)
RETURNS TABLE (
  id uuid, user_id uuid, line text, media jsonb, attended boolean,
  appreciate_count integer, appreciated boolean, created_at timestamptz,
  venue_id uuid, venue_title text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
  SELECT m.id, m.user_id, m.line, m.media, m.attended, m.appreciate_count,
         EXISTS (SELECT 1 FROM anthem.event_moment_appreciations a WHERE a.moment_id = m.id AND a.user_id = auth.uid()),
         m.created_at,
         CASE WHEN m.event_id <> _event_id THEN m.event_id END,
         CASE WHEN m.event_id <> _event_id THEN coalesce(nullif(btrim(v.name_en), ''), v.title) END
  FROM anthem.event_moments m
  JOIN anthem.events v ON v.id = m.event_id
  WHERE (m.event_id = _event_id OR (v.parent_id = _event_id AND v.status = 'published'))
    AND m.status = 'published'
    AND EXISTS (SELECT 1 FROM anthem.events e WHERE e.id = _event_id AND e.status = 'published')
    AND (_sort <> 'videos' OR m.media @> '[{"kind":"video"}]'::jsonb)
  ORDER BY
    CASE WHEN _sort = 'appreciated' THEN m.appreciate_count END DESC NULLS LAST,
    m.created_at DESC
  LIMIT least(greatest(_limit, 1), 48)
  OFFSET greatest(_offset, 0);
$$;

CREATE OR REPLACE FUNCTION public.event_moment_stats(_event_id uuid)
RETURNS TABLE (moments integer, visitors integer, again_yes integer, again_total integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
  WITH pub AS (
    SELECT m.user_id, m.would_go_again, m.created_at
    FROM anthem.event_moments m JOIN anthem.events v ON v.id = m.event_id
    WHERE (m.event_id = _event_id OR (v.parent_id = _event_id AND v.status = 'published'))
      AND m.status = 'published'
      AND EXISTS (SELECT 1 FROM anthem.events e WHERE e.id = _event_id AND e.status = 'published')
  ), ans AS (
    SELECT DISTINCT ON (user_id) user_id, would_go_again
    FROM pub WHERE would_go_again IS NOT NULL ORDER BY user_id, created_at DESC
  )
  SELECT (SELECT count(*)::int FROM pub),
         (SELECT count(DISTINCT user_id)::int FROM pub),
         (SELECT count(*)::int FROM ans WHERE would_go_again),
         (SELECT count(*)::int FROM ans);
$$;

REVOKE ALL ON FUNCTION public.list_event_moments(uuid, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_event_moments(uuid, text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_moment_stats(uuid) TO anon, authenticated;
