-- Settings → การแจ้งเตือน, email column (owner 2026-11-29: add "ข่าวสาร" + "แชทค้างอ่าน" email, every switch on by
-- default, members turn off what they don't want).
--   1. Weekly summary e-mail (weekly-digest, Mondays 09:00) becomes on by default. Every e-mail keeps its
--      one-click turn-off link. 0 members had chosen anything when this ran, so all rows are set on.
--   2. Chat e-mail changes from "every message" to one reminder when a 1:1 chat message is still unread after
--      24 hours (edge function chat-unread-email, hourly). Switch: notification_preferences.email_chat_unread.
--   3. get_notification_preferences / set_push_preferences carry the two e-mail switches.

-- 1. Weekly e-mail on by default ---------------------------------------------------------------------------
ALTER TABLE shared.notification_preferences ALTER COLUMN weekly SET DEFAULT true;
UPDATE shared.notification_preferences SET weekly = true WHERE weekly = false;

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
    'greet_from', coalesce((SELECT cs.greet_from FROM anthem.chat_settings cs WHERE cs.user_id = auth.uid()), 'everyone')
  )
  FROM (SELECT auth.uid() AS uid) me
  LEFT JOIN shared.notification_preferences p ON p.user_id = me.uid
  WHERE me.uid IS NOT NULL;
$$;

DO $do$
DECLARE
  def text;
BEGIN
  SELECT pg_get_functiondef('public.weekly_digest_members(date, uuid, integer, uuid[])'::regprocedure) INTO def;
  IF position('coalesce(np.weekly, false)' IN def) > 0 THEN
    EXECUTE replace(def, 'coalesce(np.weekly, false)', 'coalesce(np.weekly, true)');
  END IF;
END
$do$;

-- 2. Chat reminder e-mail ----------------------------------------------------------------------------------
ALTER TABLE shared.notification_preferences
  ADD COLUMN IF NOT EXISTS email_chat_unread boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS shared.chat_email_reminders (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL,
  message_id uuid NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, conversation_id)
);
ALTER TABLE shared.chat_email_reminders ENABLE ROW LEVEL SECURITY;

-- 1:1 messages unread for 24 h–7 days, newest per (recipient, conversation), not yet reminded about anything
-- newer than the last reminder, and the recipient's switches allow it.
CREATE OR REPLACE FUNCTION shared.chat_unread_email_due(_limit integer DEFAULT 100)
RETURNS TABLE (user_id uuid, conversation_id uuid, message_id uuid, sender_id uuid, content text, created_at timestamptz, unread integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH pending AS (
    SELECT CASE WHEN m.sender_id = c.client_id THEN c.freelancer_id ELSE c.client_id END AS user_id,
           m.conversation_id, m.id AS message_id, m.sender_id, m.content, m.created_at
      FROM shared.messages m
      JOIN shared.conversations c ON c.id = m.conversation_id
     WHERE m.read_at IS NULL
       AND m.created_at BETWEEN now() - interval '7 days' AND now() - interval '24 hours'
       AND coalesce(m.message_type, 'text') <> 'system'
       AND coalesce(c.conversation_type, 'direct') <> 'group'
       AND coalesce(c.kind, '') NOT IN ('group', 'studio')
       AND m.sender_id IN (c.client_id, c.freelancer_id)
  ),
  ranked AS (
    SELECT p.*, count(*) OVER (PARTITION BY p.user_id, p.conversation_id)::integer AS unread,
           row_number() OVER (PARTITION BY p.user_id, p.conversation_id ORDER BY p.created_at DESC) AS rn
      FROM pending p
     WHERE p.user_id IS NOT NULL AND p.user_id <> p.sender_id
  )
  SELECT r.user_id, r.conversation_id, r.message_id, r.sender_id, r.content, r.created_at, r.unread
    FROM ranked r
    LEFT JOIN shared.chat_email_reminders s ON s.user_id = r.user_id AND s.conversation_id = r.conversation_id
    LEFT JOIN shared.notification_preferences np ON np.user_id = r.user_id
   WHERE r.rn = 1
     AND (s.sent_at IS NULL OR s.sent_at < r.created_at)
     AND coalesce(np.email_chat_unread, true)
   ORDER BY r.created_at
   LIMIT least(greatest(coalesce(_limit, 100), 1), 500);
$$;

REVOKE ALL ON FUNCTION shared.chat_unread_email_due(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION shared.chat_unread_email_due(integer) TO service_role;

-- Messages already in the 24 h–7 day window were e-mailed right away under the old per-message rule, so mark
-- them as reminded: the new reminder only covers messages sent from now on.
INSERT INTO shared.chat_email_reminders (user_id, conversation_id, message_id, sent_at)
SELECT d.user_id, d.conversation_id, d.message_id, now() FROM shared.chat_unread_email_due(500) d
ON CONFLICT (user_id, conversation_id) DO NOTHING;

CREATE OR REPLACE FUNCTION shared.run_chat_unread_email()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret text;
BEGIN
  SELECT s.decrypted_secret INTO v_secret FROM vault.decrypted_secrets s WHERE s.name = 'push_dispatch_secret' LIMIT 1;
  IF v_secret IS NULL THEN
    RAISE WARNING 'chat unread email: no secret in vault — skipped';
    RETURN;
  END IF;
  PERFORM net.http_post(
    url := 'https://zkflkpbmbozrchqncpzi.supabase.co/functions/v1/chat-unread-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$$;
REVOKE ALL ON FUNCTION shared.run_chat_unread_email() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('samecor-chat-unread-email') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'samecor-chat-unread-email');
SELECT cron.schedule('samecor-chat-unread-email', '17 * * * *', 'select shared.run_chat_unread_email()');

-- 3. Settings RPCs ------------------------------------------------------------------------------------------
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
    'push_quiet_night', coalesce(p.push_quiet_night, true),
    'email_weekly', coalesce(p.weekly, true),
    'email_chat_unread', coalesce(p.email_chat_unread, true)
  )
  FROM (SELECT auth.uid() AS uid) me
  LEFT JOIN shared.notification_preferences p ON p.user_id = me.uid;
$$;

CREATE OR REPLACE FUNCTION public.set_email_preferences(_weekly boolean DEFAULT NULL, _chat_unread boolean DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;
  INSERT INTO shared.notification_preferences (user_id, updated_at) VALUES (auth.uid(), now())
  ON CONFLICT (user_id) DO NOTHING;
  UPDATE shared.notification_preferences
     SET weekly = coalesce(_weekly, weekly),
         email_chat_unread = coalesce(_chat_unread, email_chat_unread),
         updated_at = now()
   WHERE user_id = auth.uid();
  RETURN public.get_notification_preferences();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_email_preferences(boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_email_preferences(boolean, boolean) TO authenticated;
