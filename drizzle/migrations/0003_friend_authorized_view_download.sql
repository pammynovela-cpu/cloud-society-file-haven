-- Friend-based sharing: access is private unless the owner explicitly allows a friend.
alter table public.profiles
  add column if not exists username text;

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username))
  where username is not null;

alter table public.profiles
  add constraint profiles_username_format
  check (username is null or username ~ '^[a-zA-Z0-9_]{3,24}$');

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);
create index if not exists friendships_addressee_status_idx
  on public.friendships (addressee_id, status);
alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;
create policy "Friendships: participants can read"
  on public.friendships for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

create table if not exists public.friend_file_access (
  owner_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  check (owner_id <> friend_id)
);
alter table public.friend_file_access enable row level security;
revoke all on public.friend_file_access from anon, authenticated;
grant select on public.friend_file_access to authenticated;
create policy "Friend file access: owner reads own settings"
  on public.friend_file_access for select to authenticated
  using (owner_id = (select auth.uid()));

create or replace function public.search_people(_term text)
returns table (user_id uuid, username text, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and p.username is not null
    and lower(p.username) like lower(left(btrim(_term), 24)) || '%'
  order by p.username
  limit 20
$$;

create or replace function public.request_friend(_username text)
returns void
language plpgsql security definer set search_path = public as $$
declare _target uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  select id into _target from public.profiles
    where lower(username) = lower(btrim(_username));
  if _target is null or _target = auth.uid() then raise exception 'Usuário não encontrado.'; end if;
  if exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = _target)
        or (requester_id = _target and addressee_id = auth.uid()))
  ) then raise exception 'Vocês já são amigos.'; end if;
  if exists (select 1 from public.friendships where requester_id = _target and addressee_id = auth.uid() and status = 'pending') then
    update public.friendships set status = 'accepted', updated_at = now()
      where requester_id = _target and addressee_id = auth.uid();
    return;
  end if;
  insert into public.friendships (requester_id, addressee_id)
    values (auth.uid(), _target)
    on conflict (requester_id, addressee_id) do nothing;
end $$;

create or replace function public.respond_friend_request(_requester uuid, _accept boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if _accept then
    update public.friendships set status = 'accepted', updated_at = now()
      where requester_id = _requester and addressee_id = auth.uid() and status = 'pending';
    if not found then raise exception 'Solicitação não encontrada.'; end if;
  else
    delete from public.friendships
      where requester_id = _requester and addressee_id = auth.uid() and status = 'pending';
  end if;
end $$;

create or replace function public.my_friendships()
returns table (
  friend_id uuid, username text, display_name text,
  friendship_status text, incoming boolean, file_access_enabled boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, f.status,
         f.addressee_id = auth.uid(),
         coalesce(a.enabled, false)
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  left join public.friend_file_access a on a.owner_id = auth.uid() and a.friend_id = p.id
  where auth.uid() is not null
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  order by f.updated_at desc
$$;

create or replace function public.set_friend_file_access(_friend_id uuid, _enabled boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = _friend_id)
        or (requester_id = _friend_id and addressee_id = auth.uid()))
  ) then raise exception 'A autorização só pode ser dada a uma pessoa amiga.'; end if;
  insert into public.friend_file_access (owner_id, friend_id, enabled, updated_at)
    values (auth.uid(), _friend_id, _enabled, now())
  on conflict (owner_id, friend_id)
    do update set enabled = excluded.enabled, updated_at = now();
end $$;

create or replace function public.shared_access(_item uuid) returns text
language sql stable security definer set search_path = public as $$
  with recursive chain as (
    select id, parent_id, trashed_at, owner_id from public.items where id = _item
    union all
    select i.id, i.parent_id, i.trashed_at, i.owner_id
    from public.items i join chain c on i.id = c.parent_id
  )
  select case when count(s.id) > 0 then 'view' end
  from chain c
  join public.shares s on s.item_id = c.id and s.owner_id = c.owner_id
  join auth.users recipient on lower(recipient.email) = lower(s.shared_with_email)
  join public.friendships f on f.status = 'accepted'
    and ((f.requester_id = c.owner_id and f.addressee_id = recipient.id)
      or (f.requester_id = recipient.id and f.addressee_id = c.owner_id))
  join public.friend_file_access a
    on a.owner_id = c.owner_id and a.friend_id = recipient.id and a.enabled = true
  where recipient.id = auth.uid()
    and not exists (select 1 from chain t where t.trashed_at is not null)
$$;

revoke execute on function public.search_people(text) from public, anon;
revoke execute on function public.request_friend(text) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.my_friendships() from public, anon;
revoke execute on function public.set_friend_file_access(uuid, boolean) from public, anon;
revoke execute on function public.shared_access(uuid) from public, anon;
grant execute on function public.search_people(text), public.request_friend(text),
  public.respond_friend_request(uuid, boolean), public.my_friendships(),
  public.set_friend_file_access(uuid, boolean), public.shared_access(uuid)
  to authenticated, service_role;

-- No editing through a share: the owner's friend can only view/download.
drop policy if exists "Items: update own or shared for edit" on public.items;
create policy "Items: update own only" on public.items for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));


-- Share a specific item with an accepted friend without asking for or displaying an email.
create or replace function public.share_item_with_friend(_item uuid, _friend_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare _friend_email text; _owner_email text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if not exists (select 1 from public.items where id = _item and owner_id = auth.uid() and trashed_at is null) then
    raise exception 'Somente o proprietário pode compartilhar este item.'; end if;
  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = _friend_id)
        or (requester_id = _friend_id and addressee_id = auth.uid()))
  ) then raise exception 'Você só pode compartilhar com uma pessoa amiga.'; end if;
  if not exists (select 1 from public.friend_file_access where owner_id = auth.uid() and friend_id = _friend_id and enabled) then
    raise exception 'Ative a autorização SIM no perfil da pessoa antes de compartilhar.'; end if;
  select lower(email) into _friend_email from auth.users where id = _friend_id;
  select lower(email) into _owner_email from auth.users where id = auth.uid();
  if _friend_email is null or _owner_email is null then raise exception 'Não foi possível localizar as contas envolvidas.'; end if;
  insert into public.shares (item_id, owner_id, owner_email, shared_with_email, permission)
    values (_item, auth.uid(), _owner_email, _friend_email, 'view')
  on conflict (item_id, shared_with_email) do update set permission = 'view';
end $$;

create or replace function public.list_item_friend_shares(_item uuid)
returns table (share_id uuid, friend_id uuid, username text, display_name text)
language sql stable security definer set search_path = public as $$
  select s.id, u.id, p.username, p.display_name
  from public.shares s
  join auth.users u on lower(u.email) = lower(s.shared_with_email)
  join public.profiles p on p.id = u.id
  where s.item_id = _item and s.owner_id = auth.uid()
  order by p.username
$$;
revoke execute on function public.share_item_with_friend(uuid, uuid), public.list_item_friend_shares(uuid) from public, anon;
grant execute on function public.share_item_with_friend(uuid, uuid), public.list_item_friend_shares(uuid) to authenticated, service_role;
