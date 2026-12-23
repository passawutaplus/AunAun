-- Event scout: more pictures for events already listed, and no second listing of the same exhibition
-- (owner 2026-12-23: "ทำไมงานอีเว้นแต่ละอันภาพน้อยจัง", "2งานนี้มันซ้ำกัน").
--
-- 1. scout_event_gallery(jsonb): a batch file can now fill the EMPTY slider of a listed event:
--      SELECT public.scout_event_gallery($j$ { "slug": "event-18", "title": "…", "gallery_source_urls": ["https://…"] } $j$::jsonb);
--    The apply workflow stores the pictures first (event-scout-covers.mjs), exactly as for a new event. Only our own
--    curated events, only pictures in our storage, never over pictures somebody chose. Returns how many were added.
-- 2. scout_event_publish: same place + same long run + a similar title becomes a draft instead of a second listing.
--
-- Undo: DROP FUNCTION public.scout_event_gallery(jsonb); re-run scout_event_publish from 20261127233000.

CREATE OR REPLACE FUNCTION public.scout_event_gallery(_data jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = anthem, shared, public
AS $$
DECLARE
  v_owner constant uuid := '82039b6d-cdf4-4c46-958a-d770d849382c';
  v_slug text := nullif(btrim(coalesce(_data ->> 'slug', '')), '');
  v_sizes jsonb := CASE WHEN jsonb_typeof(_data -> 'media_sizes') = 'object' THEN _data -> 'media_sizes' ELSE '{}'::jsonb END;
  v_event anthem.events%ROWTYPE;
  v_urls text[];
BEGIN
  IF session_user <> 'event_scout' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'ไม่มีสิทธิ์';
  END IF;
  SELECT * INTO v_event FROM anthem.events
   WHERE slug = v_slug AND owner_id = v_owner AND origin = 'curated' AND parent_id IS NULL
   FOR UPDATE;
  IF NOT FOUND OR cardinality(v_event.gallery_urls) > 0 THEN
    RETURN 0;
  END IF;

  SELECT array_agg(p.url ORDER BY p.n) INTO v_urls
    FROM (
      SELECT t.url, min(t.n) AS n
        FROM jsonb_array_elements_text(
               CASE WHEN jsonb_typeof(_data -> 'gallery_urls') = 'array' THEN _data -> 'gallery_urls' ELSE '[]'::jsonb END
             ) WITH ORDINALITY AS t(url, n)
       WHERE t.url IS NOT NULL AND t.url IS DISTINCT FROM v_event.cover_url AND anthem.event_image_ok(t.url, v_owner)
       GROUP BY t.url
       ORDER BY 2
       LIMIT 8
    ) p;
  IF v_urls IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE anthem.events
     SET gallery_urls = v_urls,
         media_sizes = coalesce(media_sizes, '{}'::jsonb)
                       || (SELECT coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb) FROM jsonb_each(v_sizes) s WHERE s.key = ANY (v_urls))
   WHERE id = v_event.id;
  INSERT INTO shared.admin_audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_owner, 'event_gallery_scout', 'event', v_event.id::text, jsonb_build_object('gallery', cardinality(v_urls)));
  RETURN cardinality(v_urls);
END;
$$;

REVOKE ALL ON FUNCTION public.scout_event_gallery(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scout_event_gallery(jsonb) TO event_scout;

CREATE OR REPLACE FUNCTION public.scout_event_publish(_data jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = anthem, shared, public
AS $$
DECLARE
  v_owner constant uuid := '82039b6d-cdf4-4c46-958a-d770d849382c';
  v_source_url text := nullif(btrim(coalesce(_data ->> 'source_url', '')), '');
  v_title text := btrim(coalesce(_data ->> 'title', ''));
  v_cover text := nullif(btrim(coalesce(_data ->> 'cover_url', '')), '');
  v_w int := CASE WHEN (_data ->> 'cover_width') ~ '^[0-9]{1,5}$' THEN (_data ->> 'cover_width')::int END;
  v_h int := CASE WHEN (_data ->> 'cover_height') ~ '^[0-9]{1,5}$' THEN (_data ->> 'cover_height')::int END;
  v_gallery jsonb := CASE WHEN jsonb_typeof(_data -> 'gallery_urls') = 'array' THEN _data -> 'gallery_urls' ELSE '[]'::jsonb END;
  v_sizes jsonb := CASE WHEN jsonb_typeof(_data -> 'media_sizes') = 'object' THEN _data -> 'media_sizes' ELSE '{}'::jsonb END;
  v_plain jsonb := _data - 'cover_url' - 'cover_width' - 'cover_height' - 'gallery_urls' - 'media_sizes';
  v_data jsonb;
  v_id uuid;
BEGIN
  IF session_user <> 'event_scout' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'ไม่มีสิทธิ์';
  END IF;
  IF v_source_url IS NULL OR v_title = '' THEN
    RAISE EXCEPTION 'scout events need a title and a source_url';
  END IF;

  -- Not enough to show the public: keep it as a draft for the team (drafts carry no pictures).
  IF nullif(_data ->> 'starts_on', '') IS NULL OR btrim(coalesce(_data ->> 'location_name', '')) = '' THEN
    RETURN public.scout_event_draft(v_plain);
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  IF EXISTS (
    SELECT 1 FROM public.admin_event_similar(v_title, nullif(_data ->> 'starts_on', '')::date, v_source_url) s
    WHERE s.score >= 0.6
  ) THEN
    RETURN NULL;
  END IF;

  -- The same exhibition under another title (owner 2026-12-23: "Giving Life" was listed twice, once in Thai order):
  -- same place, same long run and at least a little of the title in common. The team decides, nothing is lost.
  IF EXISTS (
    SELECT 1 FROM anthem.events e
     WHERE e.status = 'published' AND e.parent_id IS NULL
       AND e.starts_on = (_data ->> 'starts_on')::date
       AND e.ends_on = nullif(_data ->> 'ends_on', '')::date
       AND e.ends_on - e.starts_on >= 14
       AND lower(btrim(e.location_name)) = lower(btrim(_data ->> 'location_name'))
       AND public.similarity(lower(e.title), lower(v_title)) >= 0.1
  ) THEN
    RETURN public.scout_event_draft(v_plain);
  END IF;

  -- No cover_url key unless we have one: event_save treats any value (even "") as an upload to validate.
  v_data := (v_plain - 'insights')
            || jsonb_build_object('origin', 'curated', 'gallery_urls', v_gallery,
                                  'sponsors', coalesce(_data -> 'sponsors', '[]'::jsonb),
                                  'project_ids', '[]'::jsonb);
  IF v_cover IS NOT NULL THEN
    v_data := v_data || jsonb_build_object('cover_url', v_cover);
  END IF;

  v_id := public.admin_event_save(NULL, v_data, true);

  UPDATE anthem.events
     SET insights = anthem.event_insights_clean(_data -> 'insights'),
         media_sizes = v_sizes
   WHERE id = v_id;
  -- Picture size, so the new design can reserve the frame without cropping.
  IF v_cover IS NOT NULL AND v_w BETWEEN 1 AND 32767 AND v_h BETWEEN 1 AND 32767 THEN
    UPDATE anthem.events SET cover_width = v_w, cover_height = v_h WHERE id = v_id;
  END IF;

  INSERT INTO shared.admin_audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_owner, 'event_publish_scout', 'event', v_id::text,
          jsonb_build_object('source_url', v_source_url, 'batch', _data ->> 'scout_batch',
                             'cover', v_cover IS NOT NULL, 'gallery', jsonb_array_length(v_gallery)));
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.scout_event_publish(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scout_event_publish(jsonb) TO event_scout;
