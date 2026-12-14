-- Imported posters kept on cueD. The daily imports (lib/import-runner.ts) used to point a listing's poster at the
-- studio's own site (Wix, YoActiv...), where it could change or vanish, and the Edit form refused it because it wasn't
-- one of the studio's uploads. Now the import saves a copy in the studio's own folder of the workshop-media bucket
-- ({studio_id}/{uuid}.webp, the same place as the studio's uploads) and uses that.
--
--   studio_posters                 one row per saved copy: where it came from, so the same poster is saved only once
--   workshops.imported_poster_url  the poster the import last put on a listing. While the listing still shows it, the
--                                  import keeps it in step with the studio's site; once someone picks or uploads a
--                                  different poster, the import leaves it alone.
--
-- Studios and the admin pick from saved posters in the workshop form ("Choose from saved posters", which also lists
-- every poster the studio's workshops have used). Written only by server code (service role). Safe to run more than once.

alter table public.workshops add column if not exists imported_poster_url text;

create table if not exists public.studio_posters (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  url text not null unique,             -- the copy in workshop-media/{studio_id}/
  source_url text,                      -- the poster on the studio's site it was copied from
  label text,                           -- e.g. "Artist · Song", shown in the picker
  created_at timestamptz not null default now(),
  unique (studio_id, source_url)
);
alter table public.studio_posters drop constraint if exists studio_posters_checks;
alter table public.studio_posters add constraint studio_posters_checks check (
  url ~ ('^https://[^/]+/storage/v1/object/public/workshop-media/' || studio_id::text ||
         '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
  and (source_url is null or length(source_url) <= 2000)
  and (label is null or length(label) <= 160));
create index if not exists studio_posters_studio_idx on public.studio_posters (studio_id, created_at desc);

alter table public.studio_posters enable row level security;
drop policy if exists "studios see their saved posters" on public.studio_posters;
create policy "studios see their saved posters" on public.studio_posters for select to authenticated
  using (public.is_admin() or studio_id = public.my_studio_id());
revoke all on public.studio_posters from anon, authenticated;
grant select on public.studio_posters to authenticated;
grant all on public.studio_posters to service_role;

-- Check: the table (with row level security on) and the new column.
select relname, relrowsecurity from pg_class where relname = 'studio_posters';
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'workshops' and column_name = 'imported_poster_url';
