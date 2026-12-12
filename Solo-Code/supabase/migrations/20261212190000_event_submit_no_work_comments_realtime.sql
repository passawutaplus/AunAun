-- QA run 12 Dec 2026 (owner approved in the project thread):
-- 1) Anyone signed in can send an event for review without a published work first.
--    The team still reviews every event, and at most 5 can wait for review per person.
-- 2) Work comments reach other open tabs and people live: add anthem.project_comments to Realtime.
--    The web app already listens (hooks/useProjectComments.ts); comments are public, and RLS still applies.

CREATE OR REPLACE FUNCTION public.event_submit(_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'anthem', 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  ev anthem.events;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'ต้องเข้าสู่ระบบก่อน'; END IF;
  SELECT * INTO ev FROM anthem.events WHERE id = _id AND owner_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบงานนี้'; END IF;
  IF ev.status NOT IN ('draft', 'needs_revision', 'rejected') THEN
    RAISE EXCEPTION 'ส่งงานนี้ซ้ำไม่ได้';
  END IF;

  IF (SELECT count(*) FROM anthem.events WHERE owner_id = uid AND status = 'pending') >= 5 THEN
    RAISE EXCEPTION 'มีงานรอตรวจได้ไม่เกิน 5 งาน';
  END IF;

  IF char_length(ev.title) = 0 OR ev.starts_on IS NULL OR ev.location_name IS NULL THEN
    RAISE EXCEPTION 'กรอกชื่องาน วันที่ และสถานที่ให้ครบก่อนส่ง';
  END IF;
  IF coalesce(ev.ends_on, ev.starts_on) < current_date THEN
    RAISE EXCEPTION 'งานนี้จบไปแล้ว';
  END IF;

  UPDATE anthem.events
     SET status = 'pending', submitted_at = now(), review_note = NULL,
         ends_on = coalesce(ends_on, starts_on), updated_at = now()
   WHERE id = _id;
END;
$function$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'anthem' AND tablename = 'project_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE anthem.project_comments;
  END IF;
END $$;
