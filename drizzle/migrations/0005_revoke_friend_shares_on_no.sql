-- Revoking a friend's authorization also removes every share granted to that friend.
-- This prevents old shares from silently becoming active again if authorization is re-enabled.
create or replace function public.set_friend_file_access(_friend_id uuid, _enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _friend_email text;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta.';
  end if;

  if not exists (
    select 1
    from public.friendships
    where status = 'accepted'
      and (
        (requester_id = auth.uid() and addressee_id = _friend_id)
        or (requester_id = _friend_id and addressee_id = auth.uid())
      )
  ) then
    raise exception 'A autorização só pode ser dada a uma pessoa amiga.';
  end if;

  select lower(email)
    into _friend_email
  from auth.users
  where id = _friend_id;

  if _friend_email is null then
    raise exception 'Não foi possível localizar a conta da pessoa amiga.';
  end if;

  insert into public.friend_file_access (owner_id, friend_id, enabled, updated_at)
  values (auth.uid(), _friend_id, _enabled, now())
  on conflict (owner_id, friend_id)
  do update set enabled = excluded.enabled, updated_at = now();

  if not _enabled then
    delete from public.shares
    where owner_id = auth.uid()
      and lower(shared_with_email) = _friend_email;
  end if;
end;
$$;

revoke execute on function public.set_friend_file_access(uuid, boolean) from public, anon;
grant execute on function public.set_friend_file_access(uuid, boolean) to authenticated, service_role;
