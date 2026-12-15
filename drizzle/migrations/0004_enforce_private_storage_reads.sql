-- Add a restrictive guard so an older permissive SELECT policy cannot expose
-- objects in the private "files" bucket to every authenticated account.
-- PostgreSQL combines permissive policies with OR, then restrictive policies with AND.
create policy "Files: enforce owner or authorized recipient"
on storage.objects
as restrictive
for select
to public
using (
  case
    when bucket_id <> 'files' then true
    when auth.uid() is null then false
    else
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.items i
        where i.storage_path = objects.name
          and public.shared_access(i.id) = 'view'
      )
  end
);
