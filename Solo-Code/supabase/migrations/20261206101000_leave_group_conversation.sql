-- Redesign chat, group MVP: a member can leave a plain group (owner approved 2026-12-06).
-- Removes only the caller's own membership row; 1:1 rooms and other people's rows are untouched.

CREATE OR REPLACE FUNCTION public.leave_group_conversation(p_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM shared.conversations c
    WHERE c.id = p_conversation_id
      AND (c.conversation_type = 'group' OR c.kind = 'group')
  ) THEN
    RAISE EXCEPTION 'NOT_A_GROUP';
  END IF;
  DELETE FROM shared.conversation_members
  WHERE conversation_id = p_conversation_id AND user_id = uid;
END;
$$;

REVOKE ALL ON FUNCTION public.leave_group_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_group_conversation(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
