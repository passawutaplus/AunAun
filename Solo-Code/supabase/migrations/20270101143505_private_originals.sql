-- Artwork download protection, layer 3. Owner approved 2027-01-01; already applied and recorded as version 20270101143505.
-- Clean (un-watermarked) pictures of works: private-media/originals/<user id>/<uuid>.<ext>, owner only.
-- Adds one branch to public.private_media_allowed; chat / collab-plans / cv rules are unchanged.
-- Rollback: re-run 20261130140000_private_media_bucket.sql's function body.

begin;

create or replace function public.private_media_allowed(_path text, _write boolean default false)
returns boolean
language sql
stable
security definer
set search_path = shared, public, storage
as $$
  select coalesce(
    case
      when array_length(storage.foldername(_path), 1) is distinct from 2
        or (storage.foldername(_path))[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then false
      when (storage.foldername(_path))[1] in ('chat', 'collab-plans')
        then shared.user_in_conversation(((storage.foldername(_path))[2])::uuid, auth.uid())
          or (not _write and public.has_role(auth.uid(), 'admin'::public.app_role))
      when (storage.foldername(_path))[1] in ('cv', 'originals')
        then (storage.foldername(_path))[2] = auth.uid()::text
      else false
    end,
    false
  );
$$;

revoke all on function public.private_media_allowed(text, boolean) from public, anon;
grant execute on function public.private_media_allowed(text, boolean) to authenticated, service_role;

commit;
