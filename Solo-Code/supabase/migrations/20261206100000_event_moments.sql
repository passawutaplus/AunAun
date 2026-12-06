-- Event Moments (design F, owner 2026-12-06): people who went to an event share photos / short videos with
-- one short line. No star rating. Cards show a name + the line; the wall shows "N moments from M visitors",
-- "Most appreciated" and an optional "Would you go again?" answer (Yes / Not really) as "% would go again".
--
-- Media files are NOT stored here: the client uploads compressed files to the shared `project-media` bucket
-- (anthem/<uid>/event-moments/...) and only the URLs go in `media`. Limits are enforced below:
--   up to 6 items per moment, 1 video at most (the client caps it at 30 s), line 1-60 characters,
--   up to 3 moments per person per event, only once the event has started.
-- "Attended" = the person tapped Interested before the event started (no QR check-in yet).
-- Everything goes through the RPCs below; the tables have no direct grants.

CREATE TABLE IF NOT EXISTS anthem.event_moments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES anthem.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  line text NOT NULL CHECK (char_length(line) BETWEEN 1 AND 60),
  media jsonb NOT NULL CHECK (jsonb_typeof(media) = 'array' AND jsonb_array_length(media) BETWEEN 1 AND 6),
  would_go_again boolean,
  attended boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  appreciate_count integer NOT NULL DEFAULT 0,
  report_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS event_moments_event_idx ON anthem.event_moments (event_id, created_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS event_moments_user_idx ON anthem.event_moments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS anthem.event_moment_appreciations (
  moment_id uuid NOT NULL REFERENCES anthem.event_moments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (moment_id, user_id)
);

CREATE TABLE IF NOT EXISTS anthem.event_moment_reports (
  moment_id uuid NOT NULL REFERENCES anthem.event_moments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (moment_id, user_id)
);

ALTER TABLE anthem.event_moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE anthem.event_moment_appreciations ENABLE ROW LEVEL SECURITY;
ALTER TABLE anthem.event_moment_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON anthem.event_moments, anthem.event_moment_appreciations, anthem.event_moment_reports FROM anon, authenticated;

-- Post a moment. Returns its id.
CREATE OR REPLACE FUNCTION public.create_event_moment(_event_id uuid, _line text, _media jsonb, _would_go_again boolean DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _ev anthem.events%ROWTYPE;
  _id uuid;
  _line_clean text := btrim(coalesce(_line, ''));
  _attended boolean;
  _videos integer;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _ev FROM anthem.events e WHERE e.id = _event_id AND e.status = 'published';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF _ev.starts_on IS NULL OR _ev.starts_on > (now() AT TIME ZONE 'Asia/Bangkok')::date THEN
    RAISE EXCEPTION 'event_not_started' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(_line_clean) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'bad_line' USING ERRCODE = '22023';
  END IF;
  IF _media IS NULL OR jsonb_typeof(_media) <> 'array' OR jsonb_array_length(_media) NOT BETWEEN 1 AND 6 THEN
    RAISE EXCEPTION 'bad_media' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(_media) m
    WHERE coalesce(m->>'kind', '') NOT IN ('image', 'video') OR coalesce(m->>'url', '') !~ '^https://'
  ) THEN
    RAISE EXCEPTION 'bad_media' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO _videos FROM jsonb_array_elements(_media) m WHERE m->>'kind' = 'video';
  IF _videos > 1 THEN
    RAISE EXCEPTION 'too_many_videos' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_event_id::text || _uid::text, 0));
  IF (SELECT count(*) FROM anthem.event_moments x WHERE x.event_id = _event_id AND x.user_id = _uid) >= 3 THEN
    RAISE EXCEPTION 'moment_limit' USING ERRCODE = 'P0001';
  END IF;

  _attended := EXISTS (
    SELECT 1 FROM anthem.event_interests i
    WHERE i.event_id = _event_id AND i.user_id = _uid
      AND i.created_at < (_ev.starts_on::timestamp AT TIME ZONE 'Asia/Bangkok')
  );

  INSERT INTO anthem.event_moments (event_id, user_id, line, media, would_go_again, attended)
  VALUES (_event_id, _uid, _line_clean, _media, _would_go_again, _attended)
  RETURNING id INTO _id;
  RETURN _id;
END;
$$;

-- The wall: published moments of an event. _sort = 'latest' | 'appreciated' | 'videos'.
CREATE OR REPLACE FUNCTION public.list_event_moments(_event_id uuid, _sort text DEFAULT 'latest', _limit integer DEFAULT 24, _offset integer DEFAULT 0)
RETURNS TABLE (
  id uuid, user_id uuid, line text, media jsonb, attended boolean,
  appreciate_count integer, appreciated boolean, created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
  SELECT m.id, m.user_id, m.line, m.media, m.attended, m.appreciate_count,
         EXISTS (SELECT 1 FROM anthem.event_moment_appreciations a WHERE a.moment_id = m.id AND a.user_id = auth.uid()),
         m.created_at
  FROM anthem.event_moments m
  WHERE m.event_id = _event_id
    AND m.status = 'published'
    AND EXISTS (SELECT 1 FROM anthem.events e WHERE e.id = _event_id AND e.status = 'published')
    AND (_sort <> 'videos' OR m.media @> '[{"kind":"video"}]'::jsonb)
  ORDER BY
    CASE WHEN _sort = 'appreciated' THEN m.appreciate_count END DESC NULLS LAST,
    m.created_at DESC
  LIMIT least(greatest(_limit, 1), 48)
  OFFSET greatest(_offset, 0);
$$;

-- "86 moments from 42 visitors · 92% would go again". again_total = people who answered (latest answer each).
CREATE OR REPLACE FUNCTION public.event_moment_stats(_event_id uuid)
RETURNS TABLE (moments integer, visitors integer, again_yes integer, again_total integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
  WITH pub AS (
    SELECT m.user_id, m.would_go_again, m.created_at
    FROM anthem.event_moments m WHERE m.event_id = _event_id AND m.status = 'published'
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

-- Quiet like. Returns the new state and total.
CREATE OR REPLACE FUNCTION public.toggle_moment_appreciation(_moment_id uuid)
RETURNS TABLE (appreciated boolean, appreciate_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _on boolean;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM anthem.event_moments m WHERE m.id = _moment_id AND m.status = 'published' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'moment_not_found' USING ERRCODE = 'P0002';
  END IF;
  DELETE FROM anthem.event_moment_appreciations a WHERE a.moment_id = _moment_id AND a.user_id = _uid;
  IF FOUND THEN
    _on := false;
    UPDATE anthem.event_moments m SET appreciate_count = GREATEST(0, m.appreciate_count - 1) WHERE m.id = _moment_id;
  ELSE
    INSERT INTO anthem.event_moment_appreciations (moment_id, user_id) VALUES (_moment_id, _uid);
    _on := true;
    UPDATE anthem.event_moments m SET appreciate_count = m.appreciate_count + 1 WHERE m.id = _moment_id;
  END IF;
  RETURN QUERY SELECT _on, m.appreciate_count FROM anthem.event_moments m WHERE m.id = _moment_id;
END;
$$;

-- Report a moment. Three different reporters hide it until the team looks.
CREATE OR REPLACE FUNCTION public.report_event_moment(_moment_id uuid, _reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM anthem.event_moments m WHERE m.id = _moment_id AND m.status = 'published' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'moment_not_found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO anthem.event_moment_reports (moment_id, user_id, reason)
  VALUES (_moment_id, _uid, left(_reason, 200))
  ON CONFLICT DO NOTHING;
  IF FOUND THEN
    UPDATE anthem.event_moments m
    SET report_count = m.report_count + 1,
        status = CASE WHEN m.report_count + 1 >= 3 THEN 'hidden' ELSE m.status END
    WHERE m.id = _moment_id;
  END IF;
END;
$$;

-- The author, or the owner of the event, can remove a moment.
CREATE OR REPLACE FUNCTION public.delete_event_moment(_moment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'anthem', 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  DELETE FROM anthem.event_moments m
  WHERE m.id = _moment_id
    AND (m.user_id = _uid OR EXISTS (SELECT 1 FROM anthem.events e WHERE e.id = m.event_id AND e.owner_id = _uid));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_event_moment(uuid, text, jsonb, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_moment_appreciation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_event_moment(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_event_moment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_event_moment(uuid, text, jsonb, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_moment_appreciation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_event_moment(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_event_moment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_event_moments(uuid, text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_moment_stats(uuid) TO anon, authenticated;
