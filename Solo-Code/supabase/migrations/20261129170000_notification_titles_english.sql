-- Notification titles in English, details in Thai (owner 2026-11-29: "เป็นสากล หัวข้อภาษาอังกฤษ คำอธิบายไทย").
-- One BEFORE INSERT trigger rewrites every samecor (app='anthem') notification, whichever function wrote it:
--   title  -> short English heading by kind
--   body   -> the original Thai title, then the original body on the next line
--   metadata.title_th keeps the original Thai title.
-- Chat keeps the sender in the heading ("Message from <name>") and the message as the body.
-- Rows whose title has no Thai letters are left alone, so the trigger is safe to re-run.

CREATE OR REPLACE FUNCTION shared.notification_title_en(_kind text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN _kind = 'chat.message' THEN 'New message'
    WHEN _kind LIKE '%follow%' AND _kind <> 'explore_follow' THEN 'New follower'
    WHEN _kind = 'explore_follow' THEN 'New work'
    WHEN _kind = 'project.comment' THEN 'New comment'
    WHEN _kind = 'project.comment_reply' THEN 'New reply'
    WHEN _kind = 'system.milestone' THEN 'Like milestone'
    WHEN _kind = 'system.announcement' THEN 'Announcement'
    WHEN _kind LIKE 'system.%' THEN 'SAMECOR'
    WHEN _kind = 'rec.following' THEN 'New from people you follow'
    WHEN _kind = 'rec.weekly' THEN 'Picked for you'
    WHEN _kind = 'event_reminder' THEN 'Event reminder'
    WHEN _kind = 'event_review' THEN 'Event review'
    WHEN _kind = 'open_call' THEN 'Open call'
    WHEN _kind = 'project_collab_invite' THEN 'Collab invite'
    WHEN _kind = 'project_collab_response' THEN 'Collab update'
    WHEN _kind LIKE 'collab%' THEN 'Collab update'
    WHEN _kind = 'hire_application' THEN 'Job application'
    WHEN _kind = 'hire_cancel' THEN 'Cancellation request'
    WHEN _kind = 'hire_forward' THEN 'Hire forwarded'
    WHEN _kind LIKE 'hire%' OR _kind LIKE 'job%' THEN 'Hire update'
    WHEN _kind = 'object_order' THEN 'New order'
    WHEN _kind = 'package_update' THEN 'Package update'
    WHEN _kind = 'admin_feedback' THEN 'New feedback'
    WHEN _kind = 'feedback_status' THEN 'Feedback update'
    WHEN _kind = 'kyc_approved' THEN 'Identity verified'
    WHEN _kind = 'kyc_rejected' THEN 'Verification not approved'
    WHEN _kind LIKE 'kyc%' THEN 'Identity verification'
    WHEN _kind = 'asset_scan_clean' THEN 'File approved'
    WHEN _kind LIKE 'asset_scan%' THEN 'File check'
    WHEN _kind ~ '^(wallet|cashout|topup|deposit|payout)' THEN 'Wallet update'
    WHEN _kind ~ '^(payment|receipt|escrow)' THEN 'Payment update'
    WHEN _kind ~ '^(security|account)' THEN 'Account security'
    ELSE 'SAMECOR'
  END;
$$;

CREATE OR REPLACE FUNCTION shared.trg_notification_title_en()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_th text := btrim(coalesce(NEW.title, ''));
  v_body text := btrim(coalesce(NEW.body, ''));
  v_name text;
BEGIN
  IF NEW.app IS DISTINCT FROM 'anthem' OR v_th !~ '[ก-๙]' THEN
    RETURN NEW;
  END IF;
  NEW.metadata := coalesce(NEW.metadata, '{}'::jsonb) || jsonb_build_object('title_th', v_th);
  IF NEW.kind = 'chat.message' THEN
    v_name := btrim(regexp_replace(v_th, '\s*ส่งข้อความ.*$', ''));
    NEW.title := CASE WHEN v_name <> '' AND v_name <> v_th THEN 'Message from ' || v_name ELSE 'New message' END;
    NEW.body := CASE WHEN v_body <> '' THEN v_body ELSE v_th END;
  ELSE
    NEW.title := shared.notification_title_en(NEW.kind);
    NEW.body := CASE WHEN v_body <> '' THEN v_th || E'\n' || v_body ELSE v_th END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notification_title_en ON shared.notifications;
CREATE TRIGGER notification_title_en
  BEFORE INSERT ON shared.notifications
  FOR EACH ROW EXECUTE FUNCTION shared.trg_notification_title_en();

-- Same for what is already in people's inboxes (last 90 days), so old and new rows read the same.
UPDATE shared.notifications n
   SET metadata = coalesce(n.metadata, '{}'::jsonb) || jsonb_build_object('title_th', btrim(n.title)),
       title = CASE WHEN n.kind = 'chat.message'
                    THEN CASE WHEN btrim(regexp_replace(n.title, '\s*ส่งข้อความ.*$', '')) NOT IN ('', btrim(n.title))
                              THEN 'Message from ' || btrim(regexp_replace(n.title, '\s*ส่งข้อความ.*$', ''))
                              ELSE 'New message' END
                    ELSE shared.notification_title_en(n.kind) END,
       body = CASE WHEN n.kind = 'chat.message'
                   THEN CASE WHEN btrim(coalesce(n.body, '')) <> '' THEN n.body ELSE btrim(n.title) END
                   ELSE CASE WHEN btrim(coalesce(n.body, '')) <> '' THEN btrim(n.title) || E'\n' || n.body ELSE btrim(n.title) END END
 WHERE n.app = 'anthem' AND n.title ~ '[ก-๙]' AND n.created_at > now() - interval '90 days';
