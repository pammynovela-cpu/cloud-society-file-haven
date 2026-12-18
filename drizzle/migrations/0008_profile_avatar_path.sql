ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_path text;

UPDATE public.profiles p
SET avatar_path = u.raw_user_meta_data ->> 'avatar_path'
FROM auth.users u
WHERE u.id = p.id
  AND p.avatar_path IS NULL
  AND starts_with(u.raw_user_meta_data ->> 'avatar_path', p.id::text || '/profile-avatar/')
  AND char_length(u.raw_user_meta_data ->> 'avatar_path') <= 200
  AND EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'files' AND o.name = u.raw_user_meta_data ->> 'avatar_path'
  );

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_avatar_path_own_folder
  CHECK (
    avatar_path IS NULL
    OR (starts_with(avatar_path, id::text || '/profile-avatar/') AND char_length(avatar_path) <= 200)
  );

COMMENT ON COLUMN public.profiles.avatar_path IS 'Storage path (bucket files) of the profile photo; single source of truth, always inside {id}/profile-avatar/.';