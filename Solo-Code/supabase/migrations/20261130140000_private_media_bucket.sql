-- Private media out of the public bucket (owner approved 2026-11-30).
-- Rollback: Solo-Code/supabase/manual/rollback-20261130140000_private_media_bucket.sql
--
-- `project-media` is a PUBLIC bucket: /storage/v1/object/public/project-media/<path> serves any object without
-- login, whatever the storage RLS says. Chat pictures (payment slips too), collab-plan files and CV files lived
-- there. They now go to the new PRIVATE bucket `private-media`, read only through short-lived signed URLs.
-- Public works / avatars / covers / events stay in project-media.
--
-- Paths in private-media (the app stores them in the database as "private-media/<path>"):
--   chat/<conversation id>/<uuid>.<ext>          chat pictures + files   → room members (+ admin read)
--   collab-plans/<conversation id>/<uuid>-<name>  collab-plan files       → collab room members (+ admin read)
--   cv/<user id>/<uuid>.<ext>                     CV files                → their owner only
-- Upload: the same people (admins cannot upload into other people's rooms). Delete: the uploader, or an admin.
-- No UPDATE: names are random and the app never overwrites (upload with upsert = false).
-- Same size cap as the app (25 MB) and an allow-list of types (no HTML / SVG / video on the storage host).
--
-- The old project-media policies for anthem/chat/... stay as they are: samecor.com (main) still sends chat
-- pictures there until the redesign goes live, and old messages keep their old paths (the app falls back to the
-- old URL for those). Remove the old upload policy later, once the new app is live (owner SQL file, part B).

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'private-media',
  'private-media',
  false,
  26214400,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
    'application/pdf',
    'application/zip', 'application/x-zip-compressed',
    'application/vnd.rar', 'application/x-rar-compressed', 'application/x-7z-compressed',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/csv',
    'font/ttf', 'font/otf', 'font/woff', 'font/woff2',
    'application/x-font-ttf', 'application/x-font-otf', 'application/font-woff',
    'application/octet-stream'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Who may see / add files under a private-media path. Lives in public: Supabase blocks CREATE FUNCTION in storage.
-- _write = true: upload rule (members / owner only, no admin).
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
      when (storage.foldername(_path))[1] = 'cv'
        then (storage.foldername(_path))[2] = auth.uid()::text
      else false
    end,
    false
  );
$$;

revoke all on function public.private_media_allowed(text, boolean) from public, anon;
grant execute on function public.private_media_allowed(text, boolean) to authenticated, service_role;

drop policy if exists "private media read" on storage.objects;
create policy "private media read" on storage.objects
  for select to authenticated
  using (bucket_id = 'private-media' and public.private_media_allowed(name, false));

drop policy if exists "private media upload" on storage.objects;
create policy "private media upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'private-media' and public.private_media_allowed(name, true));

drop policy if exists "private media delete" on storage.objects;
create policy "private media delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'private-media'
    and (
      (owner_id = (select auth.uid())::text and public.private_media_allowed(name, true))
      or public.has_role((select auth.uid()), 'admin'::public.app_role)
    )
  );

commit;
