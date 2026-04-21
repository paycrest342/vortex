-- ============================================================
-- VORTEX — Final Definitive Schema
-- Safe to run on BOTH new and existing databases.
-- Uses CREATE IF NOT EXISTS + ALTER TABLE ADD COLUMN IF NOT EXISTS.
-- ============================================================

create extension if not exists "uuid-ossp";

-- ─────────────────────────────────────────────────────────────────────────────
-- concerts (event cache — public read, service_role write)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists concerts (
  id          uuid        default uuid_generate_v4() primary key,
  title       text        not null,
  date        timestamptz,
  location    text,
  price       text,
  source      text,
  url         text,
  image       text,
  description text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create unique index if not exists concerts_title_source_idx on concerts (title, source);

-- ─────────────────────────────────────────────────────────────────────────────
-- downloads (server-side download history)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists downloads (
  id           uuid        default uuid_generate_v4() primary key,
  user_id      uuid        references auth.users (id) on delete cascade,
  url          text        not null,
  title        text,
  thumbnail    text,
  format       text,
  ext          text,
  file_size    bigint,
  status       text        not null default 'queued',
  error        text,
  created_at   timestamptz default now(),
  completed_at timestamptz
);

-- ─────────────────────────────────────────────────────────────────────────────
-- saved_songs (user favorites / library)
-- Column: added_at ← used everywhere in frontend code
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists saved_songs (
  id             uuid        default uuid_generate_v4() primary key,
  user_id        uuid        not null references auth.users (id) on delete cascade,
  video_id       text        not null,
  title          text        not null default '',
  channel        text,
  thumbnail      text,
  duration_label text,
  added_at       timestamptz default now(),
  unique (user_id, video_id)
);

-- Safe migrations for existing installations
do $$ begin
  if not exists (select 1 from information_schema.columns where table_name = 'saved_songs' and column_name = 'channel') then
    alter table saved_songs add column channel text;
  end if;
  if not exists (select 1 from information_schema.columns where table_name = 'saved_songs' and column_name = 'duration_label') then
    alter table saved_songs add column duration_label text;
  end if;
  if not exists (select 1 from information_schema.columns where table_name = 'saved_songs' and column_name = 'added_at') then
    alter table saved_songs add column added_at timestamptz default now();
  end if;
  if not exists (select 1 from information_schema.columns where table_name = 'saved_songs' and column_name = 'thumbnail') then
    alter table saved_songs add column thumbnail text;
  end if;
  -- Rename created_at → added_at if old column exists and added_at does not
  if exists (select 1 from information_schema.columns where table_name = 'saved_songs' and column_name = 'created_at')
     and not exists (select 1 from information_schema.columns where table_name = 'saved_songs' and column_name = 'added_at') then
    alter table saved_songs rename column created_at to added_at;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- playlists
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists playlists (
  id          uuid        default uuid_generate_v4() primary key,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  name        text        not null,
  description text,                        -- ← must exist
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- Safe migration
do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'playlists' and column_name = 'description'
  ) then
    alter table playlists add column description text;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- playlist_songs
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists playlist_songs (
  id             uuid        default uuid_generate_v4() primary key,
  playlist_id    uuid        not null references playlists (id) on delete cascade,
  video_id       text        not null,
  title          text        not null default '',
  channel        text,
  thumbnail      text,
  duration_label text,
  added_at       timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- history (plays + downloads)
-- Column: played_at ← used everywhere in frontend code
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists history (
  id             uuid        default uuid_generate_v4() primary key,
  user_id        uuid        not null references auth.users (id) on delete cascade,
  video_id       text        not null default '',
  title          text        not null default '',
  thumbnail      text,
  channel        text,
  duration_label text,
  action         text        not null default 'play' check (action in ('play', 'download')),
  played_at      timestamptz default now()           -- ← MUST be played_at
);

-- Safe migrations for existing installations
do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'history' and column_name = 'played_at'
  ) then
    alter table history add column played_at timestamptz default now();
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'history' and column_name = 'channel'
  ) then
    alter table history add column channel text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'history' and column_name = 'duration_label'
  ) then
    alter table history add column duration_label text;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- ROW LEVEL SECURITY — enable on all user tables
-- ─────────────────────────────────────────────────────────────────────────────

-- concerts (public read, service_role write)
alter table concerts enable row level security;
drop policy if exists "concerts_public_read"   on concerts;
drop policy if exists "concerts_service_write" on concerts;
create policy "concerts_public_read"   on concerts for select using (true);
create policy "concerts_service_write" on concerts for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- downloads
alter table downloads enable row level security;
drop policy if exists "users_own_downloads" on downloads;
create policy "users_own_downloads" on downloads for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- saved_songs
alter table saved_songs enable row level security;
drop policy if exists "users_own_saved_songs"          on saved_songs;
drop policy if exists "users manage own saved songs"   on saved_songs;
create policy "users_own_saved_songs" on saved_songs for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- playlists
alter table playlists enable row level security;
drop policy if exists "users_own_playlists"          on playlists;
drop policy if exists "users manage own playlists"   on playlists;
create policy "users_own_playlists" on playlists for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- playlist_songs
alter table playlist_songs enable row level security;
drop policy if exists "playlist_songs_owner" on playlist_songs;
create policy "playlist_songs_owner" on playlist_songs for all
  using  (auth.uid() = (select user_id from playlists where id = playlist_id))
  with check (auth.uid() = (select user_id from playlists where id = playlist_id));

-- history
alter table history enable row level security;
drop policy if exists "users_own_history"          on history;
drop policy if exists "users manage own history"   on history;
create policy "users_own_history" on history for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- TRIGGERS — auto-update updated_at
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists concerts_updated_at  on concerts;
drop trigger if exists playlists_updated_at on playlists;

create trigger concerts_updated_at
  before update on concerts for each row execute function set_updated_at();
create trigger playlists_updated_at
  before update on playlists for each row execute function set_updated_at();
