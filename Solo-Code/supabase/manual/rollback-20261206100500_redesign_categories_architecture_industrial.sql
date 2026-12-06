-- Rollback: move works / profiles back first, or this fails on rows that use the two new categories.
UPDATE anthem.projects SET sc_category = 'Other' WHERE sc_category IN ('Architecture', 'Industrial');
UPDATE public.profiles SET sc_categories = array_remove(array_remove(sc_categories, 'Architecture'), 'Industrial') WHERE sc_categories && ARRAY['Architecture', 'Industrial'];
ALTER TABLE anthem.projects
  DROP CONSTRAINT IF EXISTS projects_sc_category_check,
  ADD CONSTRAINT projects_sc_category_check CHECK (
    sc_category IS NULL OR sc_category = ANY (ARRAY[
      'Illustration', 'Graphic', 'Branding', 'Typography', 'Painting', 'Drawing',
      'Printmaking', 'Risograph', 'Collage', 'Zine', 'Photography', 'Motion',
      '3D', 'Sculpture', 'Ceramics', 'Textile', 'Fashion', 'Product',
      'Character', 'UX/UI', 'Mixed Media', 'Other'
    ]::text[])
  );
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_sc_categories_check,
  ADD CONSTRAINT profiles_sc_categories_check CHECK (
    sc_categories IS NULL OR sc_categories <@ ARRAY[
      'Illustration', 'Graphic', 'Branding', 'Typography', 'Painting', 'Drawing',
      'Printmaking', 'Risograph', 'Collage', 'Zine', 'Photography', 'Motion',
      '3D', 'Sculpture', 'Ceramics', 'Textile', 'Fashion', 'Product',
      'Character', 'UX/UI', 'Mixed Media', 'Other'
    ]::text[]
  );
