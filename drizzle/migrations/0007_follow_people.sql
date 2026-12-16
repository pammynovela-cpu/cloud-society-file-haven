-- Following is separate from friendship and never grants access to files.
create table if not exists public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create index if not exists follows_following_id_idx
  on public.follows (following_id, created_at desc);

alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;

create policy "Follows: participants can read their own relationships"
  on public.follows for select to authenticated
  using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));

create policy "Follows: user can follow as themselves"
  on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()));

create policy "Follows: user can unfollow as themselves"
  on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create or replace function public.follow_person(_username text)
returns void
language plpgsql
security definer
set search_path = public
as $
declare
  _target uuid;
begin
  -- The function reads only the exact username requested and never returns
  -- profile data; authorization is always bound to the caller's own session.
  if auth.uid() is null then
    raise exception 'Entre na sua conta.';
  end if;
  if btrim(_username) !~ '^[a-zA-Z0-9_]{3,24}$' then
    raise exception 'Informe um nome de usuário válido.';
  end if;
  select id into _target
  from public.profiles
  where lower(username) = lower(btrim(_username));
  if _target is null or _target = auth.uid() then
    raise exception 'Usuário não encontrado.';
  end if;
  insert into public.follows (follower_id, following_id)
  values (auth.uid(), _target)
  on conflict (follower_id, following_id) do nothing;
end;
$$;

create or replace function public.unfollow_person(_following_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta.';
  end if;
  delete from public.follows
  where follower_id = auth.uid()
    and following_id = _following_id;
end;
$$;

-- This narrowly scoped function returns only basic profile fields for accounts
-- the caller already follows; it does not expose a directory of all profiles.
create or replace function public.my_following()
returns table (user_id uuid, username text, display_name text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.display_name
  from public.follows f
  join public.profiles p on p.id = f.following_id
  where auth.uid() is not null
    and f.follower_id = auth.uid()
  order by f.created_at desc, p.username;
$$;

revoke execute on function public.follow_person(text) from public, anon;
revoke execute on function public.unfollow_person(uuid) from public, anon;
revoke execute on function public.my_following() from public, anon;
grant execute on function public.follow_person(text), public.unfollow_person(uuid), public.my_following()
  to authenticated;
