-- Redesign 2026: two more categories, Architecture and Industrial (owner, 2026-12-06).
-- The list lives in Anthem-Code/src/redesign/lib/categories.ts; keep both in step.
-- Only widens the allowed values, so every existing row stays valid.

ALTER TABLE anthem.projects
  DROP CONSTRAINT IF EXISTS projects_sc_category_check,
  ADD CONSTRAINT projects_sc_category_check CHECK (
    sc_category IS NULL OR sc_category = ANY (ARRAY[
      'Illustration', 'Graphic', 'Branding', 'Typography', 'Painting', 'Drawing',
      'Printmaking', 'Risograph', 'Collage', 'Zine', 'Photography', 'Motion',
      '3D', 'Sculpture', 'Ceramics', 'Textile', 'Fashion', 'Product',
      'Character', 'UX/UI', 'Architecture', 'Industrial', 'Mixed Media', 'Other'
    ]::text[])
  );

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_sc_categories_check,
  ADD CONSTRAINT profiles_sc_categories_check CHECK (
    sc_categories IS NULL OR sc_categories <@ ARRAY[
      'Illustration', 'Graphic', 'Branding', 'Typography', 'Painting', 'Drawing',
      'Printmaking', 'Risograph', 'Collage', 'Zine', 'Photography', 'Motion',
      '3D', 'Sculpture', 'Ceramics', 'Textile', 'Fashion', 'Product',
      'Character', 'UX/UI', 'Architecture', 'Industrial', 'Mixed Media', 'Other'
    ]::text[]
  );
