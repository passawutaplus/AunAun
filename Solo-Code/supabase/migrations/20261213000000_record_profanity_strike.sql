-- QA 12 Dec 2026: record_profanity_strike was missing in production (the rest of the moderation
-- tables and check_user_can_post exist). Same definition as 20260622120000_anthem_community_production_hardening.sql:
-- 3 strikes = 1 day mute, 5 strikes = 7 day ban.
CREATE OR REPLACE FUNCTION public.record_profanity_strike(p_context text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public
AS $$
DECLARE
  uid uuid := auth.uid();
  state shared.user_moderation_state%ROWTYPE;
  action_name text := 'strike';
  expiry timestamptz;
  ban_days integer := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF char_length(coalesce(p_context, '')) > 80 THEN RAISE EXCEPTION 'INVALID_CONTEXT'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  INSERT INTO shared.user_moderation_state (user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE shared.user_moderation_state
  SET strikes = strikes + 1, updated_at = now()
  WHERE user_id = uid
  RETURNING * INTO state;

  IF state.strikes >= 5 THEN
    action_name := 'ban';
    ban_days := 7;
    expiry := now() + interval '7 days';
    UPDATE shared.user_moderation_state
    SET banned_until = GREATEST(coalesce(banned_until, now()), expiry),
        reason = 'repeated_profanity',
        updated_at = now()
    WHERE user_id = uid;
  ELSIF state.strikes >= 3 THEN
    action_name := 'mute';
    ban_days := 1;
    expiry := now() + interval '1 day';
    UPDATE shared.user_moderation_state
    SET muted_until = GREATEST(coalesce(muted_until, now()), expiry),
        reason = 'repeated_profanity',
        updated_at = now()
    WHERE user_id = uid;
  END IF;

  INSERT INTO shared.moderation_actions (
    user_id, actor_id, action_type, source, reason, expires_at
  ) VALUES (
    uid, uid, action_name, left(coalesce(p_context, 'community'), 80),
    'profanity', expiry
  );

  RETURN jsonb_build_object(
    'strikes', state.strikes,
    'action', action_name,
    'banned_until', expiry,
    'days', ban_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_profanity_strike(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_profanity_strike(text) TO authenticated;
