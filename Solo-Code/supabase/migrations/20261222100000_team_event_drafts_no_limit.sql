-- The team account is no longer held to 20 open event drafts (owner 2026-12-22: scout events go live by themselves).
-- Scout events without a picture stay as drafts, so the team account filled up and public.event_save refused every
-- further event, published ones too ("มีร่างค้างได้ไม่เกิน 20 งาน", batch 2026-12-21). Members keep the limit.
-- Only that one condition changes; everything else in the function stays as it is in production.
begin;

do $mig$
declare
  v_def text := pg_get_functiondef('public.event_save(uuid,jsonb)'::regprocedure);
  v_old constant text := $t$status IN ('draft', 'needs_revision')) >= 20 THEN$t$;
  v_new constant text := $t$status IN ('draft', 'needs_revision')) >= 20
        AND NOT public.has_role(uid, 'admin') THEN$t$;
begin
  if position('AND NOT public.has_role(uid, ''admin'') THEN' in v_def) > 0 then
    return; -- already applied
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'event_save: the draft limit line was not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end
$mig$;

commit;
