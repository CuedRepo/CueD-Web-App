-- Artist bios: one short line about an artist (style, crew, best-known choreos) on their page (/artists/<slug>),
-- matched by name like artist_photos (0043), so imported listings' artists can have one too. Set in Admin → Artists.
-- Safe to run more than once.

create table if not exists public.artist_bios (
  name_key text primary key check (name_key = lower(name_key) and length(name_key) between 1 and 160),  -- lib/artist-photos.ts nameKey
  name text not null check (length(trim(name)) between 1 and 160),
  bio text not null check (length(trim(bio)) between 1 and 280),
  updated_at timestamptz not null default now()
);

-- Public text: anyone can read; only the service role (admin server code) writes.
alter table public.artist_bios enable row level security;
drop policy if exists "artist bios are public" on public.artist_bios;
create policy "artist bios are public" on public.artist_bios for select using (true);
-- This project doesn't grant new tables to the API roles by itself.
grant select on public.artist_bios to anon, authenticated;
grant all on public.artist_bios to service_role;

-- Check: the table exists and anon can read it.
select relname, relrowsecurity from pg_class where relname = 'artist_bios';
select privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_name = 'artist_bios';
