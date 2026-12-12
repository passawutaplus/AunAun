-- Awards on a work (owner 2026-12-11): "+ Award" in the upload form's More, shown on the work page and
-- gathered on the profile. Each item: { "award": "<catalog key or 'other'>", "name": "<own name when other>",
-- "year": 2026, "category": "<field / category>", "result": "<Winner, Gold, …>" }. At most 10 per work.
ALTER TABLE anthem.projects
  ADD COLUMN IF NOT EXISTS awards jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_awards_shape') THEN
    ALTER TABLE anthem.projects
      ADD CONSTRAINT projects_awards_shape
      CHECK (jsonb_typeof(awards) = 'array' AND jsonb_array_length(awards) <= 10 AND pg_column_size(awards) <= 8192);
  END IF;
END $$;
