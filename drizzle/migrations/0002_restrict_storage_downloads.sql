-- Restrict private file downloads to the owner or an explicitly authorized recipient.
-- The recipient check uses shared_access(), which validates the signed-in JWT email
-- and supports shares inherited from parent folders.
drop policy if exists "Files: read own or shared" on storage.objects;

create policy "Files: read own or shared"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'files'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.items i
      where i.storage_path = objects.name
        and public.shared_access(i.id) is not null
    )
  )
);
