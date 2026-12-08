-- Openly database: full setup for the Supabase project "openly" (org Openly, eu-central-1, ref nmbmziufmifvbrsicqga).
-- Openly core schema. Applied to the "openly" Supabase project (eu-central-1).
-- Rule of thumb: everything is private unless the database says otherwise (RLS on every table).
create extension if not exists citext with schema extensions;

-- profiles (public: handle, name, bio, avatar)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle extensions.citext not null unique check (handle ~ '^[A-Za-z0-9_]{1,30}$'),
  name text not null default '' check (char_length(name) <= 80),
  bio text not null default '' check (char_length(bio) <= 300),
  location text check (char_length(location) <= 80),
  avatar_url text,
  x_id text unique,
  is_dev boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from anon, authenticated;
grant update (name, bio, location) on public.profiles to authenticated;

-- private per-user settings
create table public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  onboarding boolean not null default true,
  confirmed_public boolean not null default false,
  digest_on boolean not null default false,
  digest_day text not null default 'Sunday',
  digest_email text not null default '' check (char_length(digest_email) <= 200)
);
alter table public.user_settings enable row level security;
create policy "own settings select" on public.user_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "own settings update" on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- folders
create table public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  visibility text not null default 'private' check (visibility in ('public','private')),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index folders_owner_idx on public.folders(owner_id);
alter table public.folders enable row level security;
create policy "folders visible to owner or public" on public.folders for select to anon, authenticated
  using (owner_id = (select auth.uid()) or visibility = 'public');
create policy "insert own folders" on public.folders for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "update own folders" on public.folders for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own folders" on public.folders for delete to authenticated using (owner_id = (select auth.uid()));

-- notes
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  folder_id uuid not null references public.folders(id) on delete cascade,
  html text not null default '' check (octet_length(html) <= 1000000),
  visibility text not null default 'private' check (visibility in ('public','private')),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  meaningful_at timestamptz not null default now()
);
create index notes_owner_idx on public.notes(owner_id);
create index notes_folder_idx on public.notes(folder_id);
create index notes_public_recent_idx on public.notes(meaningful_at desc) where visibility = 'public';
alter table public.notes enable row level security;

create schema if not exists private;
grant usage on schema private to anon, authenticated;

create or replace function private.owns_folder(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.folders f where f.id = fid and f.owner_id = (select auth.uid()));
$$;
revoke execute on function private.owns_folder(uuid) from public;
grant execute on function private.owns_folder(uuid) to anon, authenticated;

-- A note is public when its own visibility is 'public'. Folder visibility only decides whether the
-- folder (and its name) is listed, and is the default for new notes.
create policy "notes visible to owner or when public" on public.notes for select to anon, authenticated
  using (owner_id = (select auth.uid()) or visibility = 'public');
create policy "insert own notes in own folders" on public.notes for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.owns_folder(folder_id));
create policy "update own notes" on public.notes for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and private.owns_folder(folder_id));
create policy "delete own notes" on public.notes for delete to authenticated using (owner_id = (select auth.uid()));

-- private version history (author only)
create table public.note_versions (
  id bigint generated always as identity primary key,
  note_id uuid not null references public.notes(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  html text not null,
  created_at timestamptz not null default now()
);
create index note_versions_note_idx on public.note_versions(note_id, created_at desc);
create index note_versions_owner_idx on public.note_versions(owner_id);
alter table public.note_versions enable row level security;
create policy "own versions select" on public.note_versions for select to authenticated using (owner_id = (select auth.uid()));

create or replace function public.notes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := least(coalesce(new.created_at, now()), now());
    new.updated_at := least(coalesce(new.updated_at, now()), now());
    new.meaningful_at := new.updated_at;
    return new;
  end if;
  new.created_at := old.created_at;
  new.owner_id := old.owner_id;
  if new.html is distinct from old.html then
    new.updated_at := now();
    -- bursts of edits count as one update for followers
    if old.meaningful_at < now() - interval '30 minutes' then
      new.meaningful_at := now();
    else
      new.meaningful_at := old.meaningful_at;
    end if;
    -- snapshot the previous text at most every 10 minutes
    if old.html <> '' and not exists (
      select 1 from public.note_versions v where v.note_id = old.id and v.created_at > now() - interval '10 minutes'
    ) then
      insert into public.note_versions(note_id, owner_id, html) values (old.id, old.owner_id, old.html);
    end if;
  else
    new.updated_at := old.updated_at;
    new.meaningful_at := old.meaningful_at;
  end if;
  return new;
end $$;
create trigger notes_before_write before insert or update on public.notes
  for each row execute function public.notes_before_write();

-- restoring keeps the current text as a version first, so nothing is lost
create or replace function public.restore_note_version(version_id bigint) returns public.notes
language plpgsql security definer set search_path = '' as $$
declare v public.note_versions; n public.notes;
begin
  select * into v from public.note_versions where id = version_id and owner_id = (select auth.uid());
  if not found then raise exception 'Version not found'; end if;
  select * into n from public.notes where id = v.note_id and owner_id = (select auth.uid());
  if not found then raise exception 'Note not found'; end if;
  if n.html <> '' and n.html <> v.html then
    insert into public.note_versions(note_id, owner_id, html) values (n.id, n.owner_id, n.html);
  end if;
  update public.notes set html = v.html where id = n.id returning * into n;
  return n;
end $$;
revoke execute on function public.restore_note_version(bigint) from public, anon;
grant execute on function public.restore_note_version(bigint) to authenticated;

-- follows, bookmarks, blocks, reports (private to the user)
create table public.follows (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('users','folders','notes')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);
alter table public.follows enable row level security;
create policy "own follows" on public.follows for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.bookmarks (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
create index bookmarks_note_idx on public.bookmarks(note_id);
alter table public.bookmarks enable row level security;
create policy "own bookmarks" on public.bookmarks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.blocks (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);
create index blocks_blocked_idx on public.blocks(blocked_id);
alter table public.blocks enable row level security;
create policy "own blocks" on public.blocks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete cascade,
  note_id uuid references public.notes(id) on delete set null,
  reason text not null default '' check (char_length(reason) <= 1000),
  created_at timestamptz not null default now()
);
create index reports_reporter_idx on public.reports(reporter_id);
create index reports_reported_idx on public.reports(reported_user_id);
create index reports_note_idx on public.reports(note_id);
alter table public.reports enable row level security;
create policy "file reports" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));

-- new account -> profile (handle from X username) + settings + first folder
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  is_x boolean := coalesce(new.raw_app_meta_data->>'provider', '') in ('x','twitter');
  base text;
  h text;
  i int := 0;
begin
  base := coalesce(nullif(meta->>'preferred_username',''), nullif(meta->>'user_name',''), split_part(coalesce(new.email,''), '@', 1));
  base := left(regexp_replace(coalesce(base,''), '[^A-Za-z0-9_]', '', 'g'), 26);
  if base = '' then base := 'user'; end if;
  if lower(base) in ('explore','following','bookmarks','signin','auth','api','settings','about','privacy','terms','new','admin','help') then
    base := base || '_';
  end if;
  h := base;
  while exists (select 1 from public.profiles p where p.handle = h) loop
    i := i + 1; h := left(base, 26) || i::text;
  end loop;
  insert into public.profiles(id, handle, name, avatar_url, x_id, is_dev)
  values (
    new.id, h,
    left(coalesce(nullif(meta->>'full_name',''), nullif(meta->>'name',''), h), 80),
    coalesce(meta->>'avatar_url', meta->>'picture'),
    case when is_x then coalesce(meta->>'provider_id', meta->>'sub') end,
    not is_x
  );
  insert into public.user_settings(user_id) values (new.id);
  insert into public.folders(owner_id, name, visibility, sort_order) values (new.id, 'Notes', 'private', 0);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- keep the X profile picture fresh on each sign-in
create or replace function public.handle_user_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if coalesce(new.raw_app_meta_data->>'provider','') in ('x','twitter') then
    update public.profiles set avatar_url = coalesce(meta->>'avatar_url', meta->>'picture', avatar_url) where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_updated after update of raw_user_meta_data on auth.users
  for each row execute function public.handle_user_updated();

revoke execute on function public.handle_new_user(), public.handle_user_updated(), public.notes_before_write() from public, anon, authenticated;

-- images: public bucket, unguessable paths, upload only into your own folder, no listing
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-images', 'note-images', true, 5242880, array['image/png','image/jpeg','image/gif','image/webp'])
on conflict (id) do nothing;
create policy "upload own images" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
