-- Unclaimed studios and imported listings (daily import from a studio's own public website, lib/import-runner.ts).
-- A studio that hasn't joined cueD is "unclaimed": its workshops are copied (facts only: artist, song, date, time,
-- price) from its site, show "Unclaimed", and send dancers to the studio's own page to book. cueD never takes a
-- booking or a payment for them. Safe to run more than once.

alter table public.studios add column if not exists unclaimed boolean not null default false;
grant select (unclaimed) on public.studios to anon, authenticated;

alter table public.workshops
  add column if not exists external_source text,      -- 'vins' etc.; set only by the importer
  add column if not exists external_key text,         -- the importer's id for the session, e.g. vins:sahil-dec:jiya-jale
  add column if not exists imported_at timestamptz,   -- last time the importer saw it on the studio's site
  add column if not exists import_hidden boolean not null default false; -- hidden by the importer (gone from the site), not by an admin
create unique index if not exists workshops_external_key_idx on public.workshops (external_key);

-- One row per import run, for the admin page. Only the service role reads or writes it.
create table if not exists public.import_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  events int not null default 0,
  created int not null default 0,
  updated int not null default 0,
  hidden int not null default 0,
  notes jsonb not null default '[]'::jsonb,
  error text
);
alter table public.import_runs enable row level security;

-- Vins Dance Co hasn't signed up: its listings come from vinsdanceco.com until it claims its page.
update public.studios set unclaimed = true where slug = 'vins-dance-co';
