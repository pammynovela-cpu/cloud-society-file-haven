-- Cloud Society: apply migration 0007_follow_people.
-- Run this complete script in the Cloud Society Lovable SQL Editor.
-- It records the exact migration checksum in Drizzle's journal in the same transaction.
BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('drizzle.__drizzle_migrations') IS NULL THEN
    RAISE EXCEPTION 'Drizzle migration journal not found; no changes were made.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797334228413 AND hash = 'f334e0aee4beb8850ffba9af3519512d5d1334d2b067f89991af90d8c97c96f1')
     OR NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797334277010 AND hash = '0c5e9ff241ab82bf0cc1133edf6744b10927b58907c91984775854fdeccfa533')
     OR NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797350000000 AND hash = '1f80ab414bbdd657b5eb53283acc92c89bb3611262b9f285b38f8e2ec3b889d4')
     OR NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797351000000 AND hash = 'e644935e772127e70d8953e32c44a40858a1405ed55b11019caaf9f5dfd322d9')
     OR NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797360000000 AND hash = '2c64184f7f9902e4280cab1c783e27bf2e7ee9aefa9490e0e51e2576f1ae17ff')
     OR NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797361000000 AND hash = 'b429a54eef8ffacc765a7535c6a5e91f534fbb6f5bdb3aa9c2161831e63a8890')
     OR NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797418622907 AND hash = '8880137350b26656fe77cc578442f007649f6f102d2d44dad5686e470e2b306a') THEN
    RAISE EXCEPTION 'Migrations 0000-0006 are not all present; no changes were made.';
  END IF;

  IF EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797422400000)
     OR to_regclass('public.follows') IS NOT NULL THEN
    RAISE EXCEPTION 'Migration 0007 or its table already exists; do not replay this script.';
  END IF;

  IF to_regprocedure('public.find_person_by_username(text)') IS NULL THEN
    RAISE EXCEPTION 'The exact-username lookup from migration 0006 is missing; no changes were made.';
  END IF;
END
$preflight$;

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

INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
VALUES ('d936b75619ad9c346b368adf37d1cade71eeea5fdff2f2d93fa2b7bd7a36e1c2', 1797422400000);

DO $postflight$
BEGIN
  IF to_regclass('public.follows') IS NULL
     OR to_regprocedure('public.follow_person(text)') IS NULL
     OR to_regprocedure('public.unfollow_person(uuid)') IS NULL
     OR to_regprocedure('public.my_following()') IS NULL THEN
    RAISE EXCEPTION 'Post-check failed: migration 0007 objects are missing.';
  END IF;
END
$postflight$;

COMMIT;
