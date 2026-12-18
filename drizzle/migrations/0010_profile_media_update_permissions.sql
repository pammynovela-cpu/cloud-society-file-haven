-- Allow signed-in users to update only their own profile media paths.
-- Row-level security on public.profiles continues to enforce id = auth.uid().
GRANT UPDATE (avatar_path, banner_path) ON public.profiles TO authenticated;
