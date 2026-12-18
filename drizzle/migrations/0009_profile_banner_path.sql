ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS banner_path text;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_banner_path_own_folder
  CHECK (
    banner_path IS NULL
    OR (starts_with(banner_path, id::text || '/profile-banner/') AND char_length(banner_path) <= 200)
  );

COMMENT ON COLUMN public.profiles.banner_path IS 'Storage path (bucket files) of the profile cover; single source of truth, always inside {id}/profile-banner/.';