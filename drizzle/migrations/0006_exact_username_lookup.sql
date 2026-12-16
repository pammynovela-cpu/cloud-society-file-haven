-- People search no longer enumerates profiles: only an exact, complete username can be confirmed,
-- and nothing but that username is returned (the same fact request_friend already reveals).
drop function if exists public.search_people(text);

create or replace function public.find_person_by_username(_username text)
returns table (username text)
language sql stable security definer set search_path = public as $$
  select p.username
  from public.profiles p
  where auth.uid() is not null
    and btrim(_username) ~ '^[a-zA-Z0-9_]{3,24}$'
    and p.id <> auth.uid()
    and lower(p.username) = lower(btrim(_username))
  limit 1
$$;

revoke execute on function public.find_person_by_username(text) from public, anon;
grant execute on function public.find_person_by_username(text) to authenticated, service_role;