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
  PERFORM anthem.notify_new_moment(_ev.id, _ev.owner_id, _ev.title, _id, _uid, _media);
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
    PERFORM anthem.notify_moment_like(_moment_id, _uid);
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
    IF EXISTS (SELECT 1 FROM anthem.event_moments m WHERE m.id = _moment_id AND m.status = 'hidden' AND m.report_count = 3) THEN
      PERFORM anthem.notify_moment_status(_moment_id, 'moment.hidden');
    END IF;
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
  IF EXISTS (SELECT 1 FROM anthem.event_moments m JOIN anthem.events e ON e.id = m.event_id
             WHERE m.id = _moment_id AND m.user_id <> _uid AND e.owner_id = _uid) THEN
    PERFORM anthem.notify_moment_status(_moment_id, 'moment.removed');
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

-- ============================================================================================================
-- Notifications (owner 2026-12-06: "ทำแจ้งเตือนของฟีเจอร์นี้ด้วย ดูให้ครบถ้วน"). Bell row + push; no e-mail
-- (e-mail is for account / money / safety only). New switch "Moments" in Settings → Notifications.
--   moment.like          author   "<name> ถูกใจโมเมนต์ของคุณ"   once per person per moment, never for yourself
--   event.moment_new     organizer "<name> และอีก N คนแชร์โมเมนต์"  one row per event, folded for 24 h, push at 20:00
--   event.moment_prompt  people who tapped Interested and posted nothing, the evening after the event ends, once
--   event.recap          organizer, the evening after the event ends, once (moments · % would go again · interested)
--   moment.hidden        author, when 3 reports hide it          (no switch: always sent)
--   moment.removed       author, when the organizer removes it   (no switch: always sent)
-- Switches: moment.like / event.moment_new / event.moment_prompt → "moment"; event.recap → "event".
-- ============================================================================================================

ALTER TABLE shared.notification_preferences
  ADD COLUMN IF NOT EXISTS moment boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION shared.notification_switch(_kind text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN _kind IN ('chat.message', 'chat', 'anthem_chat') THEN 'chat'
    WHEN _kind IN ('project.comment', 'project.comment_reply', 'comment', 'anthem_comment') THEN 'comment'
    WHEN _kind IN ('social.follow', 'follow', 'anthem_follow') THEN 'follow'
    WHEN _kind IN ('event_reminder', 'anthem_event_reminder', 'event.recap') THEN 'event'
    WHEN _kind IN ('weekly_digest', 'anthem_weekly_digest') THEN 'weekly'
    WHEN _kind IN ('moment.like', 'event.moment_new', 'event.moment_prompt') THEN 'moment'
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION shared.notification_allowed(_user uuid, _kind text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(
    (SELECT CASE shared.notification_switch(_kind)
              WHEN 'chat' THEN p.chat
              WHEN 'comment' THEN p.comment
              WHEN 'follow' THEN p.follow
              WHEN 'event' THEN p.event
              WHEN 'weekly' THEN p.weekly
              WHEN 'moment' THEN p.moment
            END
       FROM shared.notification_preferences p
      WHERE p.user_id = _user),
    true);
$$;

CREATE OR REPLACE FUNCTION public.get_my_settings()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'chat', coalesce(p.chat, true),
    'comment', coalesce(p.comment, true),
    'follow', coalesce(p.follow, true),
    'event', coalesce(p.event, true),
    'weekly', coalesce(p.weekly, true),
    'moment', coalesce(p.moment, true),
    'greet_from', coalesce((SELECT cs.greet_from FROM anthem.chat_settings cs WHERE cs.user_id = auth.uid()), 'everyone')
  )
  FROM (SELECT auth.uid() AS uid) me
  LEFT JOIN shared.notification_preferences p ON p.user_id = me.uid
  WHERE me.uid IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.set_my_setting(_key text, _value text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  on_ boolean;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;
  IF _key = 'greet_from' THEN
    IF _value NOT IN ('everyone', 'following') THEN
      RAISE EXCEPTION 'BAD_VALUE';
    END IF;
    INSERT INTO anthem.chat_settings (user_id, greet_from, updated_at)
    VALUES (me, _value, now())
    ON CONFLICT (user_id) DO UPDATE SET greet_from = EXCLUDED.greet_from, updated_at = now();
    RETURN;
  END IF;
  IF _key NOT IN ('chat', 'comment', 'follow', 'event', 'weekly', 'moment') OR _value NOT IN ('true', 'false') THEN
    RAISE EXCEPTION 'BAD_KEY';
  END IF;
  on_ := _value = 'true';
  INSERT INTO shared.notification_preferences (user_id, updated_at) VALUES (me, now())
  ON CONFLICT (user_id) DO NOTHING;
  UPDATE shared.notification_preferences
     SET chat = CASE WHEN _key = 'chat' THEN on_ ELSE chat END,
         comment = CASE WHEN _key = 'comment' THEN on_ ELSE comment END,
         follow = CASE WHEN _key = 'follow' THEN on_ ELSE follow END,
         event = CASE WHEN _key = 'event' THEN on_ ELSE event END,
         weekly = CASE WHEN _key = 'weekly' THEN on_ ELSE weekly END,
         moment = CASE WHEN _key = 'moment' THEN on_ ELSE moment END,
         updated_at = now()
   WHERE user_id = me;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_settings() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_my_setting(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_settings() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_setting(text, text) TO authenticated;

-- Display name for a bell line ("Mint"), falling back to the handle.
CREATE OR REPLACE FUNCTION anthem.moment_person_name(_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.username), ''), 'มีคน')
  FROM (SELECT 1) one LEFT JOIN public.profiles p ON p.user_id = _user;
$$;

-- First picture of a moment (or the clip's poster) for the bell row and the push.
CREATE OR REPLACE FUNCTION anthem.moment_picture(_media jsonb)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(
    (SELECT x->>'url' FROM jsonb_array_elements(_media) x WHERE x->>'kind' = 'image' LIMIT 1),
    (SELECT x->>'poster' FROM jsonb_array_elements(_media) x WHERE x->>'poster' ~ '^https://' LIMIT 1));
$$;

-- Organizer: one bell row per event, folded while unread for 24 h. send-push holds it until 20:00.
CREATE OR REPLACE FUNCTION anthem.notify_new_moment(_event_id uuid, _owner uuid, _event_title text, _moment_id uuid, _actor uuid, _media jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _row shared.notifications%ROWTYPE;
  _actors jsonb;
  _n integer;
  _name text := anthem.moment_person_name(_actor);
BEGIN
  IF _owner IS NULL OR _owner = _actor THEN
    RETURN;
  END IF;
  SELECT * INTO _row FROM shared.notifications n
   WHERE n.user_id = _owner AND n.kind = 'event.moment_new' AND n.is_read = false AND n.is_dismissed = false
     AND n.metadata->>'event_id' = _event_id::text AND n.created_at > now() - interval '24 hours'
   ORDER BY n.created_at DESC LIMIT 1
   FOR UPDATE;
  IF FOUND THEN
    _actors := CASE WHEN (_row.metadata->'actor_ids') ? _actor::text THEN _row.metadata->'actor_ids'
                    ELSE jsonb_build_array(_actor::text) || coalesce(_row.metadata->'actor_ids', '[]'::jsonb) END;
    _n := jsonb_array_length(_actors);
    UPDATE shared.notifications n
       SET title = _name || CASE WHEN _n > 1 THEN ' และอีก ' || (_n - 1) || ' คนแชร์โมเมนต์' ELSE ' แชร์โมเมนต์' END,
           metadata = n.metadata || jsonb_build_object(
             'actor_id', _actor, 'actor_ids', _actors, 'moment_id', _moment_id,
             'moments', coalesce((n.metadata->>'moments')::int, 1) + 1,
             'image', coalesce(anthem.moment_picture(_media), n.metadata->>'image'))
     WHERE n.id = _row.id;
    RETURN;
  END IF;
  INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
  VALUES (_owner, 'anthem', 'event.moment_new', _name || ' แชร์โมเมนต์', coalesce(_event_title, ''),
          '/exhibition/' || _event_id || '?moment=' || _moment_id,
          jsonb_build_object('event_id', _event_id, 'moment_id', _moment_id, 'actor_id', _actor,
                             'actor_ids', jsonb_build_array(_actor::text), 'moments', 1,
                             'image', anthem.moment_picture(_media)));
END;
$$;

-- Author: someone appreciated your moment (first time per person; un-♡ and ♡ again does not re-notify).
CREATE OR REPLACE FUNCTION anthem.notify_moment_like(_moment_id uuid, _actor uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _m record;
BEGIN
  SELECT m.user_id, m.line, m.media, m.event_id, e.title AS event_title INTO _m
    FROM anthem.event_moments m JOIN anthem.events e ON e.id = m.event_id WHERE m.id = _moment_id;
  IF NOT FOUND OR _m.user_id = _actor THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM shared.notifications n
              WHERE n.user_id = _m.user_id AND n.kind = 'moment.like'
                AND n.metadata->>'moment_id' = _moment_id::text AND n.metadata->>'actor_id' = _actor::text) THEN
    RETURN;
  END IF;
  INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
  VALUES (_m.user_id, 'anthem', 'moment.like', anthem.moment_person_name(_actor) || ' ถูกใจโมเมนต์ของคุณ', _m.line,
          '/exhibition/' || _m.event_id || '?moment=' || _moment_id,
          jsonb_build_object('moment_id', _moment_id, 'event_id', _m.event_id, 'actor_id', _actor,
                             'event_title', _m.event_title, 'image', anthem.moment_picture(_m.media)));
END;
$$;

-- Author: hidden after reports / removed by the organizer. No switch, so it always arrives.
CREATE OR REPLACE FUNCTION anthem.notify_moment_status(_moment_id uuid, _kind text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _m record;
BEGIN
  SELECT m.user_id, m.line, m.media, m.event_id, e.title AS event_title INTO _m
    FROM anthem.event_moments m JOIN anthem.events e ON e.id = m.event_id WHERE m.id = _moment_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
  VALUES (_m.user_id, 'anthem', _kind,
          CASE WHEN _kind = 'moment.hidden' THEN 'โมเมนต์ของคุณถูกซ่อนชั่วคราว' ELSE 'ผู้จัดงานนำโมเมนต์ของคุณออก' END,
          CASE WHEN _kind = 'moment.hidden' THEN 'มีผู้รายงานหลายคน ทีมงานกำลังตรวจสอบ · “' || _m.line || '”'
               ELSE coalesce(_m.event_title, '') || ' · “' || _m.line || '”' END,
          '/exhibition/' || _m.event_id,
          jsonb_build_object('moment_id', _moment_id, 'event_id', _m.event_id, 'event_title', _m.event_title,
                             'image', anthem.moment_picture(_m.media)));
END;
$$;

-- Evening after an event ends (19:00 Bangkok): ask people who were interested to share, and send the organizer a recap.
-- Each one once per event (checked against the bell). Returns how many rows it wrote.
CREATE OR REPLACE FUNCTION anthem.queue_moment_followups()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _yesterday date := (now() AT TIME ZONE 'Asia/Bangkok')::date - 1;
  _ev record;
  _s record;
  _count integer := 0;
  _rows integer;
  _parts text[];
BEGIN
  FOR _ev IN
    SELECT e.id, e.owner_id, e.title, e.cover_url, e.interest_count
      FROM anthem.events e
     WHERE e.status = 'published' AND e.parent_id IS NULL
       AND coalesce(e.ends_on, e.starts_on) = _yesterday
  LOOP
    -- Interested, not the organizer, has not posted, not asked before.
    INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
    SELECT i.user_id, 'anthem', 'event.moment_prompt', 'ไปงานนี้มาแล้ว? แชร์โมเมนต์ของคุณ', coalesce(_ev.title, ''),
           '/exhibition/' || _ev.id || '?moment=share',
           jsonb_build_object('event_id', _ev.id, 'image', _ev.cover_url)
      FROM anthem.event_interests i
     WHERE i.event_id = _ev.id AND i.user_id <> _ev.owner_id
       AND NOT EXISTS (SELECT 1 FROM anthem.event_moments m WHERE m.event_id = _ev.id AND m.user_id = i.user_id)
       AND NOT EXISTS (SELECT 1 FROM shared.notifications n WHERE n.user_id = i.user_id AND n.kind = 'event.moment_prompt'
                         AND n.metadata->>'event_id' = _ev.id::text);
    GET DIAGNOSTICS _rows = ROW_COUNT;
    _count := _count + _rows;

    SELECT * INTO _s FROM public.event_moment_stats(_ev.id);
    _parts := ARRAY[]::text[];
    IF _s.moments > 0 THEN _parts := _parts || (_s.moments || ' โมเมนต์'); END IF;
    IF _s.again_total > 0 THEN _parts := _parts || (round(100.0 * _s.again_yes / _s.again_total) || '% อยากไปอีก'); END IF;
    IF coalesce(_ev.interest_count, 0) > 0 THEN _parts := _parts || (_ev.interest_count || ' คนสนใจ'); END IF;
    IF cardinality(_parts) > 0 AND NOT EXISTS (
         SELECT 1 FROM shared.notifications n WHERE n.user_id = _ev.owner_id AND n.kind = 'event.recap'
            AND n.metadata->>'event_id' = _ev.id::text) THEN
      INSERT INTO shared.notifications (user_id, app, kind, title, body, link, metadata)
      VALUES (_ev.owner_id, 'anthem', 'event.recap', 'สรุปงาน ' || coalesce(_ev.title, ''), array_to_string(_parts, ' · '),
              '/exhibition/' || _ev.id || '#moments',
              jsonb_build_object('event_id', _ev.id, 'image', _ev.cover_url, 'moments', _s.moments,
                                 'again_yes', _s.again_yes, 'again_total', _s.again_total, 'interested', _ev.interest_count));
      _count := _count + 1;
    END IF;
  END LOOP;
  RETURN _count;
END;
$$;

REVOKE ALL ON FUNCTION anthem.notify_new_moment(uuid, uuid, text, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION anthem.notify_moment_like(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION anthem.notify_moment_status(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION anthem.queue_moment_followups() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION anthem.moment_person_name(uuid) FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('samecor-moment-followups') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'samecor-moment-followups');
SELECT cron.schedule('samecor-moment-followups', '0 12 * * *', $$select anthem.queue_moment_followups()$$);
