drop policy "Shares: read own or received" on public.shares;
create policy "Shares: read own or received" on public.shares for select to authenticated
  using (owner_id = (select auth.uid()) or shared_with_email = (select lower(auth.jwt() ->> 'email')));

create function public.my_trash() returns setof public.items
language sql stable set search_path = public as $$
  select * from public.items
  where owner_id = auth.uid() and trash_root_id = id
  order by trashed_at desc, id
$$;
revoke execute on function public.my_trash() from public, anon;
grant execute on function public.my_trash() to authenticated, service_role;