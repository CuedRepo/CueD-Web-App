-- Collabs: a workshop taught by two choreographers. The main artist stays in choreographer_id / choreographer_name /
-- artist_instagram (and keeps the earnings split, emails and the artist dashboard). The second one is linked here from
-- the same artist directory, with a copy of their name and handle like the main artist's, so cards show
-- "Artist A × Artist B". Set from the workshop form ("+ Add a collab artist"). Safe to run more than once.

alter table public.workshops
  add column if not exists collab_choreographer_id uuid references public.choreographers(id) on delete set null,
  add column if not exists collab_name text,
  add column if not exists collab_instagram text;

alter table public.workshops drop constraint if exists workshops_collab_checks;
alter table public.workshops add constraint workshops_collab_checks check (
  (collab_name is null or length(trim(collab_name)) between 1 and 80)
  and (collab_instagram is null or collab_instagram ~ '^[A-Za-z0-9._]{1,30}$')
  and (collab_choreographer_id is null or collab_choreographer_id is distinct from choreographer_id)
  and (collab_name is not null or (collab_choreographer_id is null and collab_instagram is null)));

create index if not exists workshops_collab_idx on public.workshops (collab_choreographer_id) where collab_choreographer_id is not null;

-- Workshops have no column grants (0009 grants the whole table; row level security decides the rows), so the new
-- columns are readable by everyone and writable under the existing studio and admin rules.

-- Check: the three columns.
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'workshops' and column_name like 'collab%' order by 1;
