-- TEST studios for trying search, the map and "Studios near you" on /studios (round 2, item A).
-- Not a numbered migration: run it by hand in the Supabase SQL editor. Safe to run more than once.
-- Every row is clearly marked: names start "Test Studio ·", slugs start "test-", workshops are is_sample = true
-- (sample listings are never really booked: the booking sheet confirms on screen without saving anything).
-- Remove them before launch with the delete at the bottom (their workshops go with them).

insert into public.cities (id, name) values ('bengaluru', 'Bengaluru') on conflict do nothing;

insert into public.studios (slug, name, city_id, area, address, lat, lng, description, about, google_rating, google_review_count)
values
  ('test-koramangala',     'Test Studio · Koramangala',     'bengaluru', 'Koramangala',     'TEST: 80 Feet Road, 4th Block, Koramangala',          12.9339, 77.6260, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.6, 38),
  ('test-indiranagar',     'Test Studio · Indiranagar',     'bengaluru', 'Indiranagar',     'TEST: 100 Feet Road, HAL 2nd Stage, Indiranagar',     12.9719, 77.6412, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.8, 112),
  ('test-hsr-layout',      'Test Studio · HSR Layout',      'bengaluru', 'HSR Layout',      'TEST: 27th Main Road, Sector 2, HSR Layout',          12.9116, 77.6474, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.5, 21),
  ('test-whitefield',      'Test Studio · Whitefield',      'bengaluru', 'Whitefield',      'TEST: ITPL Main Road, Whitefield',                    12.9698, 77.7500, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.3, 17),
  ('test-jayanagar',       'Test Studio · Jayanagar',       'bengaluru', 'Jayanagar',       'TEST: 11th Main Road, 4th Block, Jayanagar',          12.9250, 77.5938, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.7, 56),
  ('test-jp-nagar',        'Test Studio · JP Nagar',        'bengaluru', 'JP Nagar',        'TEST: 15th Cross Road, 6th Phase, JP Nagar',          12.9063, 77.5857, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.4, 29),
  ('test-malleshwaram',    'Test Studio · Malleshwaram',    'bengaluru', 'Malleshwaram',    'TEST: Sampige Road, 8th Cross, Malleshwaram',         13.0035, 77.5710, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.6, 44),
  ('test-electronic-city', 'Test Studio · Electronic City', 'bengaluru', 'Electronic City', 'TEST: Hosur Road, Phase 1, Electronic City',          12.8452, 77.6602, 'TEST studio, not a real place.', 'TEST: a placeholder studio for trying search and the map.', 4.2, 12)
on conflict (slug) do nothing;

-- A few upcoming SAMPLE workshops so some test studio pages aren't empty. Dates are relative to the day you run
-- this (Bengaluru time), so they're always in the future. Re-running adds nothing if they already exist.
insert into public.workshops (title, studio_id, choreographer_name, song, starts_at, duration_minutes, price_inr, capacity, seats_filled, status, is_sample)
select w.title, s.id, w.artist, w.song, ((current_date + w.days) + w.at) at time zone 'Asia/Kolkata', w.mins, w.price, w.cap, w.filled, 'approved', true
from (values
  ('test-koramangala',  'TEST: Sample groove session',  'Test Artist A', 'Sample: upbeat pop',      4, time '11:00', 120, 600, 30, 12),
  ('test-koramangala',  'TEST: Sample heels basics',    'Test Artist B', 'Sample: slow R&B',        9, time '17:00',  90, 800, 20,  5),
  ('test-indiranagar',  'TEST: Sample commercial combo','Test Artist C', 'Sample: dance pop',       5, time '18:30',  90, 700, 40, 31),
  ('test-hsr-layout',   'TEST: Sample hip-hop drills',  'Test Artist D', 'Sample: old-school beat', 6, time '10:30', 120,   0, 25,  8),
  ('test-hsr-layout',   'TEST: Sample freestyle lab',   'Test Artist A', 'Sample: funk',           12, time '16:00',  90, 500, 20,  2),
  ('test-malleshwaram', 'TEST: Sample film-song choreo','Test Artist E', 'Sample: film-song remix', 7, time '11:00', 120, 650, 35, 20)
) as w(studio_slug, title, artist, song, days, at, mins, price, cap, filled)
join public.studios s on s.slug = w.studio_slug
where not exists (select 1 from public.workshops x where x.studio_id = s.id and x.title = w.title);

-- Before launch, remove these test studios (and, through on delete cascade, their workshops).
-- The slugs are listed one by one on purpose: a plain  slug like 'test-%'  would also match any other studio whose
-- slug starts with "test-" (for example the "Test Studio" login used for QA), which you may want to keep.
-- delete from public.studios where slug in ('test-koramangala', 'test-indiranagar', 'test-hsr-layout', 'test-whitefield',
--   'test-jayanagar', 'test-jp-nagar', 'test-malleshwaram', 'test-electronic-city');
