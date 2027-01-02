-- A work's cover can be a video (owner 2027-01-01): the home card plays it muted and looping, like Pinterest.
--   cover_video_url — the video the owner starred as cover (the full one, played on the work page)
--   cover_clip_url  — a small silent copy made in the browser for the home card (about 640 px, 1–2 MB)
-- cover_url stays a picture (the video's first frame), for share previews, chat cards and old pages.
-- Both only point into our own storage, so a card never autoplays a file from elsewhere.
--
-- Undo: ALTER TABLE anthem.projects DROP COLUMN cover_video_url, DROP COLUMN cover_clip_url;

ALTER TABLE anthem.projects
  ADD COLUMN IF NOT EXISTS cover_video_url text,
  ADD COLUMN IF NOT EXISTS cover_clip_url text;

ALTER TABLE anthem.projects DROP CONSTRAINT IF EXISTS projects_cover_video_in_storage;
ALTER TABLE anthem.projects ADD CONSTRAINT projects_cover_video_in_storage CHECK (
  (cover_video_url IS NULL OR cover_video_url LIKE 'https://zkflkpbmbozrchqncpzi.supabase.co/storage/v1/object/public/project-media/%')
  AND (cover_clip_url IS NULL OR cover_clip_url LIKE 'https://zkflkpbmbozrchqncpzi.supabase.co/storage/v1/object/public/project-media/%')
);

COMMENT ON COLUMN anthem.projects.cover_video_url IS 'Video chosen as the cover (owner 2027-01-01). cover_url keeps its first frame.';
COMMENT ON COLUMN anthem.projects.cover_clip_url IS 'Small silent looping copy of cover_video_url for the home card.';
