-- Rollback for 20261130140000_private_media_bucket.sql.
-- Removes the private-media policies and helper. With no policy left, nobody but the service role can read or
-- write the bucket (it stays private, files sent after the migration are kept, nothing is deleted).
-- The bucket itself is not dropped here: Supabase blocks direct deletes on storage tables. To remove it too:
-- Dashboard → Storage → private-media → empty it, then delete the bucket.
-- After this rollback the new app can no longer send or show chat pictures / collab-plan files / CVs:
-- roll the app back too.
begin;

drop policy if exists "private media read" on storage.objects;
drop policy if exists "private media upload" on storage.objects;
drop policy if exists "private media delete" on storage.objects;
drop function if exists public.private_media_allowed(text, boolean);

commit;
