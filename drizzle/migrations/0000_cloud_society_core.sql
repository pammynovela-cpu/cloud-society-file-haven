-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  email text,
  default_view text not null default 'list' check (default_view in ('list','grid')),
  default_sort text not null default 'name' check (default_sort in ('name','date','size')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant update (display_name, default_view, default_sort) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "Profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create function public.profiles_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.display_name := btrim(new.display_name);
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.profiles_touch();

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), 80),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ ITEMS ============
create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  parent_id uuid references public.items(id) on delete cascade,
  kind text not null check (kind in ('folder','file')),
  name text not null check (
    char_length(name) between 1 and 200
    and name = btrim(name)
    and name !~ '[/\\[:cntrl:]]'
    and name not in ('.', '..')
  ),
  mime_type text,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  storage_path text unique,
  is_favorite boolean not null default false,
  trashed_at timestamptz,
  trash_root_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_owner_parent_idx on public.items (owner_id, parent_id);
create index items_parent_idx on public.items (parent_id);
create index items_owner_updated_idx on public.items (owner_id, updated_at desc);
create index items_trash_root_idx on public.items (trash_root_id);
grant select, insert, update, delete on public.items to authenticated;
grant all on public.items to service_role;
alter table public.items enable row level security;

-- ============ SHARES ============
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  owner_email text,
  shared_with_email text not null,
  permission text not null default 'view' check (permission in ('view','edit')),
  created_at timestamptz not null default now(),
  unique (item_id, shared_with_email)
);
create index shares_shared_with_idx on public.shares (shared_with_email);
create index shares_owner_idx on public.shares (owner_id);
grant select, insert, update, delete on public.shares to authenticated;
grant all on public.shares to service_role;
alter table public.shares enable row level security;

-- Access level the signed-in user has through shares (on the item or any ancestor folder)
create function public.shared_access(_item uuid) returns text
language sql stable security definer set search_path = public as $$
  with recursive chain as (
    select id, parent_id, trashed_at from public.items where id = _item
    union all
    select i.id, i.parent_id, i.trashed_at
    from public.items i join chain c on i.id = c.parent_id
  )
  select case
    when bool_or(s.permission = 'edit') then 'edit'
    when count(s.id) > 0 then 'view'
  end
  from chain c
  join public.shares s on s.item_id = c.id
  where s.shared_with_email = lower(auth.jwt() ->> 'email')
    and not exists (select 1 from chain t where t.trashed_at is not null)
$$;
revoke execute on function public.shared_access(uuid) from public, anon;
grant execute on function public.shared_access(uuid) to authenticated, service_role;

create policy "Items: read own or shared" on public.items for select to authenticated
  using (owner_id = (select auth.uid()) or public.shared_access(id) is not null);
create policy "Items: create own" on public.items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Items: update own or shared for edit" on public.items for update to authenticated
  using (owner_id = (select auth.uid()) or public.shared_access(id) = 'edit')
  with check (owner_id = (select auth.uid()) or public.shared_access(id) = 'edit');
create policy "Items: delete own from trash" on public.items for delete to authenticated
  using (owner_id = (select auth.uid()) and trashed_at is not null);

create policy "Shares: read own or received" on public.shares for select to authenticated
  using (owner_id = (select auth.uid()) or shared_with_email = lower((select auth.jwt() ->> 'email')));
create policy "Shares: create for own items" on public.shares for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid()) and i.trashed_at is null)
  );
create policy "Shares: update own" on public.shares for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Shares: delete own" on public.shares for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ============ GUARDS ============
create function public.items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _parent public.items%rowtype;
  _ext text;
  _meta jsonb;
  _cur uuid;
begin
  new.name := btrim(new.name);

  if tg_op = 'INSERT' then
    if _uid is not null then new.owner_id := _uid; end if;
    new.trashed_at := null;
    new.trash_root_id := null;
    new.created_at := now();
    new.updated_at := now();
    if new.kind = 'file' then
      if new.storage_path is null or new.storage_path not like new.owner_id::text || '/%' then
        raise exception 'Caminho de armazenamento inválido.';
      end if;
      select o.metadata into _meta from storage.objects o
        where o.bucket_id = 'files' and o.name = new.storage_path;
      if not found then
        raise exception 'O arquivo não foi encontrado no armazenamento.';
      end if;
      new.size_bytes := coalesce((_meta ->> 'size')::bigint, new.size_bytes, 0);
      new.mime_type := coalesce(nullif(_meta ->> 'mimetype', ''), new.mime_type);
    else
      new.storage_path := null;
      new.size_bytes := 0;
      new.mime_type := null;
    end if;
  else
    if new.owner_id <> old.owner_id or new.kind <> old.kind
       or new.storage_path is distinct from old.storage_path
       or new.size_bytes <> old.size_bytes
       or new.mime_type is distinct from old.mime_type
       or new.created_at <> old.created_at then
      raise exception 'Estes dados do item não podem ser alterados.';
    end if;
    if _uid is not null and _uid <> old.owner_id then
      if new.parent_id is distinct from old.parent_id
         or new.is_favorite <> old.is_favorite
         or new.trashed_at is distinct from old.trashed_at
         or new.trash_root_id is distinct from old.trash_root_id then
        raise exception 'Você só pode renomear itens compartilhados com você.';
      end if;
    end if;
    if new.name <> old.name or new.parent_id is distinct from old.parent_id then
      new.updated_at := now();
    else
      new.updated_at := old.updated_at;
    end if;
  end if;

  if new.kind = 'file' and (tg_op = 'INSERT' or new.name <> old.name) then
    _ext := lower(substring(new.name from '\.([^.]+)$'));
    if _ext = any (array['exe','msi','bat','cmd','com','scr','pif','cpl','dll','vbs','vbe','jse','wsf','wsh','ps1','lnk','hta','reg']) then
      raise exception 'Este tipo de arquivo não é permitido.';
    end if;
  end if;

  if new.parent_id is not null and (tg_op = 'INSERT' or new.parent_id is distinct from old.parent_id) then
    select * into _parent from public.items where id = new.parent_id;
    if not found or _parent.owner_id <> new.owner_id or _parent.kind <> 'folder' or _parent.trashed_at is not null then
      raise exception 'Pasta de destino inválida.';
    end if;
    if tg_op = 'UPDATE' and new.kind = 'folder' then
      _cur := new.parent_id;
      while _cur is not null loop
        if _cur = new.id then
          raise exception 'Não é possível mover uma pasta para dentro dela mesma.';
        end if;
        select parent_id into _cur from public.items where id = _cur;
      end loop;
    end if;
  end if;

  return new;
end $$;
create trigger items_guard before insert or update on public.items
  for each row execute function public.items_guard();

create function public.shares_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
begin
  new.shared_with_email := lower(btrim(new.shared_with_email));
  if tg_op = 'INSERT' then
    if _uid is not null then
      new.owner_id := _uid;
      new.owner_email := lower(auth.jwt() ->> 'email');
    end if;
    new.created_at := now();
  else
    if new.item_id <> old.item_id or new.owner_id <> old.owner_id
       or new.shared_with_email <> old.shared_with_email
       or new.owner_email is distinct from old.owner_email then
      raise exception 'Somente a permissão pode ser alterada.';
    end if;
  end if;
  if char_length(new.shared_with_email) > 255 or new.shared_with_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'E-mail inválido.';
  end if;
  if new.owner_email is not null and new.shared_with_email = new.owner_email then
    raise exception 'Você não pode compartilhar um item com o seu próprio e-mail.';
  end if;
  return new;
end $$;
create trigger shares_guard before insert or update on public.shares
  for each row execute function public.shares_guard();

revoke execute on function public.items_guard() from public, anon, authenticated;
revoke execute on function public.shares_guard() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.profiles_touch() from public, anon, authenticated;

-- ============ ACTIONS (run as the caller, RLS applies) ============
create function public.trash_item(_id uuid) returns void
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.items where id = _id and owner_id = auth.uid() and trashed_at is null) then
    raise exception 'Item não encontrado.';
  end if;
  with recursive sub as (
    select id from public.items where id = _id
    union all
    select i.id from public.items i join sub s on i.parent_id = s.id where i.trashed_at is null
  )
  update public.items set trashed_at = now(), trash_root_id = _id
  where id in (select id from sub) and owner_id = auth.uid();
end $$;

create function public.restore_item(_id uuid) returns void
language plpgsql set search_path = public as $$
declare
  _parent uuid;
  _to_root boolean := false;
begin
  select parent_id into _parent from public.items
    where id = _id and owner_id = auth.uid() and trash_root_id = _id;
  if not found then
    raise exception 'Item não encontrado na lixeira.';
  end if;
  if _parent is not null and exists (select 1 from public.items where id = _parent and trashed_at is not null) then
    _to_root := true;
  end if;
  update public.items set trashed_at = null, trash_root_id = null
    where trash_root_id = _id and owner_id = auth.uid();
  if _to_root then
    update public.items set parent_id = null where id = _id and owner_id = auth.uid();
  end if;
end $$;

create function public.subtree_storage_paths(_id uuid) returns setof text
language sql stable set search_path = public as $$
  with recursive sub as (
    select id, storage_path from public.items where id = _id and owner_id = auth.uid()
    union all
    select i.id, i.storage_path from public.items i join sub s on i.parent_id = s.id
  )
  select storage_path from sub where storage_path is not null
$$;

create function public.item_ancestors(_id uuid)
returns table (id uuid, name text, owner_id uuid, depth int)
language sql stable set search_path = public as $$
  with recursive chain as (
    select i.id, i.name, i.owner_id, i.parent_id, 0 as depth from public.items i where i.id = _id
    union all
    select i.id, i.name, i.owner_id, i.parent_id, c.depth + 1
    from public.items i join chain c on i.id = c.parent_id
  )
  select chain.id, chain.name, chain.owner_id, chain.depth from chain order by chain.depth desc
$$;

create function public.my_storage_usage()
returns table (total_bytes bigint, file_count bigint)
language sql stable set search_path = public as $$
  select coalesce(sum(size_bytes), 0)::bigint, count(*)::bigint
  from public.items where owner_id = auth.uid() and kind = 'file'
$$;

revoke execute on function public.trash_item(uuid), public.restore_item(uuid), public.subtree_storage_paths(uuid), public.item_ancestors(uuid), public.my_storage_usage() from public, anon;
grant execute on function public.trash_item(uuid), public.restore_item(uuid), public.subtree_storage_paths(uuid), public.item_ancestors(uuid), public.my_storage_usage() to authenticated, service_role;

-- ============ STORAGE POLICIES (bucket "files") ============
create policy "Files: upload to own area" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Files: read own or shared" on storage.objects for select to authenticated
  using (
    bucket_id = 'files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.items i where i.storage_path = objects.name)
    )
  );
create policy "Files: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
