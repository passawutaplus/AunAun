-- SAMECOR Creative First Step · Open Call 2027: Popular Vote tally (owner 2026-12-21).
-- Popular Vote = the most likes on SAMECOR. Likes already need a signed-in account and one account can like a
-- work once (project_likes primary key + RLS). This function adds the rest of the anti-cheat for the vote:
--   * only likes made while entries were open count (default 15 Jan 00:00 to 26 Feb 00:00, Bangkok time);
--   * a like from the work's owner, a collaborator or a credited person does not count;
--   * a like from a deleted or banned account, or from our own test accounts, does not count;
--   * two warning columns, counted inside valid_likes, so the team can look closer before deciding:
--       from_new_accounts  likes from accounts made less than 24 hours before the like,
--       only_like_ever     likes from accounts that have liked nothing else on SAMECOR.
-- Disqualified works (FIRST_STEP_DISQUALIFIED in the app) are passed in p_exclude.
-- Read-only, SECURITY DEFINER, callable by service_role only (run by the team, never by the app).

CREATE OR REPLACE FUNCTION public.first_step_vote_tally(
  p_from timestamptz DEFAULT '2027-01-15 00:00:00+07',
  p_to timestamptz DEFAULT '2027-02-26 00:00:00+07',
  p_exclude uuid[] DEFAULT '{}'
)
RETURNS TABLE (
  project_id uuid,
  title text,
  owner_id uuid,
  valid_likes integer,
  raw_likes integer,
  self_likes integer,
  outside_window integer,
  bad_accounts integer,
  from_new_accounts integer,
  only_like_ever integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH entries AS (
    SELECT p.id, p.title, p.owner_id,
           array_remove(array[p.owner_id] || coalesce(p.collab_user_ids, '{}') || coalesce(p.credited_user_ids, '{}'), NULL) AS team
      FROM anthem.projects p
     WHERE p.status = 'Published'
       AND EXISTS (SELECT 1 FROM unnest(p.tags) t WHERE lower(ltrim(trim(t), '#')) = 'firststep')
       AND NOT (p.id = ANY (coalesce(p_exclude, '{}')))
  ),
  likes AS (
    SELECT l.project_id, l.user_id, l.created_at,
           NOT (l.user_id = ANY (e.team)) AS not_team,
           (l.created_at >= p_from AND l.created_at < p_to) AS in_window,
           coalesce(u.id IS NULL OR u.deleted_at IS NOT NULL OR u.banned_until > now() OR m.banned_until > now()
                    OR l.user_id = ANY (public.admin_line_test_ids()), false) AS bad_account,
           (l.created_at - u.created_at < interval '24 hours') AS new_account,
           (SELECT count(*) FROM anthem.project_likes o WHERE o.user_id = l.user_id) = 1 AS only_like
      FROM anthem.project_likes l
      JOIN entries e ON e.id = l.project_id
      LEFT JOIN auth.users u ON u.id = l.user_id
      LEFT JOIN shared.user_moderation_state m ON m.user_id = l.user_id
  ),
  scored AS (
    SELECT l.*, (l.not_team AND l.in_window AND NOT l.bad_account) AS valid FROM likes l
  )
  SELECT e.id, e.title, e.owner_id,
         count(s.*) FILTER (WHERE s.valid)::integer,
         count(s.*)::integer,
         count(s.*) FILTER (WHERE NOT s.not_team)::integer,
         count(s.*) FILTER (WHERE NOT s.in_window)::integer,
         count(s.*) FILTER (WHERE s.bad_account)::integer,
         count(s.*) FILTER (WHERE s.valid AND coalesce(s.new_account, false))::integer,
         count(s.*) FILTER (WHERE s.valid AND s.only_like)::integer
    FROM entries e
    LEFT JOIN scored s ON s.project_id = e.id
   GROUP BY e.id, e.title, e.owner_id
   ORDER BY 4 DESC, 5 DESC;
$$;

REVOKE ALL ON FUNCTION public.first_step_vote_tally(timestamptz, timestamptz, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.first_step_vote_tally(timestamptz, timestamptz, uuid[]) TO service_role;
