-- Admin LINE alert when a brand answers the First Step sponsor e-mails (owner 2026-12-21:
-- "ตั้งแจ้งเตือนไลน์ให้หน่อยถ้ามีการตอบกลับของเมลแบรนด์ที่เราส่งไปทั้งหมด ... ทำเป็นtextธรรมดา").
--
-- Flow: an hourly Claude routine reads info@samecor.com, then calls
--   select public.admin_line_mail_replies_add('[{"id":"<gmail message id>","brand":"XPPen",
--          "subject":"Re: ...","kind":"reply|auto|bounce","received_at":"<iso>"}]'::jsonb);
-- New message ids (the table dedupes them) queue one 'mail_reply' outbox row and wake line-admin-notify,
-- which sends one plain-text message listing every reply not sent yet. Only the brand and the subject are
-- stored and sent: never the body or the sender's address.
-- Every function here is SECURITY DEFINER and callable by service_role (and the owner) only.

CREATE TABLE IF NOT EXISTS public.admin_line_mail_replies (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gmail_message_id  text        NOT NULL UNIQUE CHECK (length(gmail_message_id) BETWEEN 1 AND 200),
  brand             text        NOT NULL CHECK (length(brand) BETWEEN 1 AND 80),
  subject           text        NOT NULL CHECK (length(subject) <= 200),
  reply_kind        text        NOT NULL DEFAULT 'reply' CHECK (reply_kind IN ('reply', 'auto', 'bounce')),
  received_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  notified_at       timestamptz
);
CREATE INDEX IF NOT EXISTS admin_line_mail_replies_open_idx
  ON public.admin_line_mail_replies (id) WHERE notified_at IS NULL;

ALTER TABLE public.admin_line_mail_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_line_mail_replies FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.admin_line_mail_replies TO service_role;

ALTER TABLE public.admin_line_outbox DROP CONSTRAINT IF EXISTS admin_line_outbox_kind_check;
ALTER TABLE public.admin_line_outbox ADD CONSTRAINT admin_line_outbox_kind_check
  CHECK (kind = ANY (ARRAY['member', 'feedback', 'report', 'digest', 'event', 'trend', 'creator_invite',
                           'sponsor', 'shop_order', 'donation', 'waitlist', 'page_stats',
                           'morning', 'weekly', 'monthly', 'mail_reply']));

-- A timestamp the routine wrote, or NULL when it is not one (never raises).
CREATE OR REPLACE FUNCTION public.admin_line_try_timestamptz(_v text)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN nullif(btrim(coalesce(_v, '')), '')::timestamptz;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_line_try_timestamptz(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_try_timestamptz(text) TO service_role;

-- Adds replies; returns how many were new. Items with an empty id or brand are ignored.
CREATE OR REPLACE FUNCTION public.admin_line_mail_replies_add(_items jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _new integer := 0;
  _clean text := '[[:cntrl:]]+';
BEGIN
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' THEN
    RETURN 0;
  END IF;

  WITH src AS (
    SELECT left(btrim(regexp_replace(coalesce(i->>'id', ''), _clean, ' ', 'g')), 200)            AS mid,
           left(btrim(regexp_replace(coalesce(i->>'brand', ''), _clean, ' ', 'g')), 80)          AS brand,
           left(btrim(regexp_replace(coalesce(i->>'subject', ''), _clean, ' ', 'g')), 200)        AS subject,
           CASE WHEN i->>'kind' IN ('reply', 'auto', 'bounce') THEN i->>'kind' ELSE 'reply' END   AS kind,
           public.admin_line_try_timestamptz(i->>'received_at')                                     AS received_at
    FROM jsonb_array_elements(_items) AS i
    WHERE jsonb_typeof(i) = 'object'
  ), ins AS (
    INSERT INTO public.admin_line_mail_replies (gmail_message_id, brand, subject, reply_kind, received_at)
    SELECT mid, brand, subject, kind, received_at FROM src
    WHERE mid <> '' AND brand <> ''
    ON CONFLICT (gmail_message_id) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO _new FROM ins;

  IF _new > 0 THEN
    INSERT INTO public.admin_line_outbox (kind) VALUES ('mail_reply');
    PERFORM public.admin_line_wake();
  END IF;
  RETURN _new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_line_mail_replies_add(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_mail_replies_add(jsonb) TO service_role;

-- Takes every reply not sent yet (oldest first, at most 30) and marks it sent, in one step,
-- so two runs of the sender never list the same reply twice.
CREATE OR REPLACE FUNCTION public.admin_line_mail_replies_claim()
RETURNS TABLE (id bigint, brand text, subject text, reply_kind text, received_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH picked AS (
    SELECT r.id FROM public.admin_line_mail_replies r
    WHERE r.notified_at IS NULL
    ORDER BY coalesce(r.received_at, r.created_at), r.id
    LIMIT 30
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.admin_line_mail_replies m
     SET notified_at = now()
    FROM picked
   WHERE m.id = picked.id
  RETURNING m.id, m.brand, m.subject, m.reply_kind, m.received_at;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_line_mail_replies_claim() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_mail_replies_claim() TO service_role;

-- Gives replies back when the LINE push failed, so the next run sends them.
CREATE OR REPLACE FUNCTION public.admin_line_mail_replies_release(_ids bigint[])
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.admin_line_mail_replies SET notified_at = NULL WHERE id = ANY (_ids);
$$;
REVOKE EXECUTE ON FUNCTION public.admin_line_mail_replies_release(bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_line_mail_replies_release(bigint[]) TO service_role;
