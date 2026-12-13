-- Where workshop cards centre their poster: on the faces in it (lib/poster-focus.ts). Cards crop tall posters to a
-- wide frame, which often cut off the dancer's head. The daily imports and /admin now look for faces on upcoming
-- posters and save the spot here as a CSS object-position, e.g. '48% 30%' (null: no faces, keep it centred).
-- poster_focus_for is the poster it was worked out for, so a new poster is looked at again. Safe to run more than once.

alter table public.workshops
  add column if not exists poster_focus text check (poster_focus ~ '^(100|[0-9]{1,2})% (100|[0-9]{1,2})%$'),
  add column if not exists poster_focus_for text;

-- Check: both columns listed.
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'workshops' and column_name in ('poster_focus', 'poster_focus_for');
