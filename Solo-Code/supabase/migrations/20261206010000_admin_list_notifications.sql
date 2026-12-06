-- Admin > Notifications page called rpc("admin_list_notifications") but the function never existed in production
-- (the old definition was in a legacy, never-applied migration). Recreated here, admin-only, newest first.

CREATE OR REPLACE FUNCTION public.admin_list_notifications(_limit integer DEFAULT 100)
RETURNS TABLE (
  id uuid, user_id uuid, app text, kind text, title text, body text, link text,
  metadata jsonb, is_read boolean, is_dismissed boolean, created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT n.id, n.user_id, n.app, n.kind, n.title, n.body, n.link, n.metadata, n.is_read, n.is_dismissed, n.created_at
  FROM shared.notifications n
  ORDER BY n.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(_limit, 100), 500));
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_list_notifications(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_notifications(integer) TO authenticated;
