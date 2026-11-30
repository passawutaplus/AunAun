-- Settings → การแจ้งเตือน (layout A): per-category push switches, "stop all", a temporary pause and
-- the quiet-night toggle, stored per account so every device and send-push follow them.
--
--   push_off           categories switched off, e.g. {"like": true, "follow": true}
--                      (chat, follow, comment, like, tag, hire, event, news; recommendations stay in
--                      the existing `recommendations` column)
--   push_all_off       "ปิดทั้งหมด": no pushes except account / security / money
--   push_paused_until  "พักชั่วคราว" 1 ชม. / 8 ชม. / ถึงเช้า: same rule until that time
--   push_quiet_night   false = don't hold pushes during 22:00–08:00
--
-- Additive only: new columns with defaults, so nothing changes for anyone until they switch something.

ALTER TABLE shared.notification_preferences
  ADD COLUMN IF NOT EXISTS push_off jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS push_all_off boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS push_paused_until timestamptz,
  ADD COLUMN IF NOT EXISTS push_quiet_night boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.get_notification_preferences()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'recommendations', coalesce(p.recommendations, true),
    'push_off', coalesce(p.push_off, '{}'::jsonb),
    'push_all_off', coalesce(p.push_all_off, false),
    'push_paused_until', p.push_paused_until,
    'push_quiet_night', coalesce(p.push_quiet_night, true)
  )
  FROM (SELECT auth.uid() AS uid) me
  LEFT JOIN shared.notification_preferences p ON p.user_id = me.uid;
$$;

-- Each argument is optional: NULL keeps the stored value. _clear_pause = true removes a pause.
CREATE OR REPLACE FUNCTION public.set_push_preferences(
  _push_off jsonb DEFAULT NULL,
  _all_off boolean DEFAULT NULL,
  _paused_until timestamptz DEFAULT NULL,
  _clear_pause boolean DEFAULT false,
  _quiet_night boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  allowed text[] := ARRAY['chat', 'follow', 'comment', 'like', 'tag', 'hire', 'event', 'news'];
  cleaned jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;
  IF _push_off IS NOT NULL THEN
    IF jsonb_typeof(_push_off) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_PUSH_OFF';
    END IF;
    SELECT coalesce(jsonb_object_agg(key, true), '{}'::jsonb) INTO cleaned
    FROM jsonb_each(_push_off)
    WHERE key = ANY (allowed) AND value = 'true'::jsonb;
  END IF;
  IF _paused_until IS NOT NULL AND _paused_until > now() + interval '7 days' THEN
    RAISE EXCEPTION 'PAUSE_TOO_LONG';
  END IF;

  INSERT INTO shared.notification_preferences (user_id, push_off, push_all_off, push_paused_until, push_quiet_night, updated_at)
  VALUES (
    auth.uid(),
    coalesce(cleaned, '{}'::jsonb),
    coalesce(_all_off, false),
    CASE WHEN _clear_pause THEN NULL ELSE _paused_until END,
    coalesce(_quiet_night, true),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    push_off = coalesce(cleaned, shared.notification_preferences.push_off),
    push_all_off = coalesce(_all_off, shared.notification_preferences.push_all_off),
    push_paused_until = CASE
      WHEN _clear_pause THEN NULL
      ELSE coalesce(_paused_until, shared.notification_preferences.push_paused_until)
    END,
    push_quiet_night = coalesce(_quiet_night, shared.notification_preferences.push_quiet_night),
    updated_at = now();

  RETURN public.get_notification_preferences();
END $$;

REVOKE EXECUTE ON FUNCTION public.set_push_preferences(jsonb, boolean, timestamptz, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_push_preferences(jsonb, boolean, timestamptz, boolean, boolean) TO authenticated;
