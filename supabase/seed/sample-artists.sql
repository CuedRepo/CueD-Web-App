-- TEST workshops with real artist photos, for seeing posters on the live site (Dec 2026).
-- Not a numbered migration: run it by hand in the Supabase SQL editor. Safe to run more than once.
-- Three at Vins Dance Co, two at DNA, and two at the "Test Studio · …" studios from supabase/seed/test-studios.sql (run that first).
-- Every row is a SAMPLE listing (is_sample = true, shown with the "Sample" tag, never really booked) and its title
-- starts "TEST:". The posters are served from the site itself: public/sample-artists/*.jpg.
-- Remove them before launch with the delete at the bottom.

insert into public.workshops (title, studio_id, choreographer_name, song, starts_at, duration_minutes, price_inr, capacity, seats_filled, status, is_sample, poster_url)
select w.title, s.id, w.artist, w.song, ((current_date + w.days) + w.at) at time zone 'Asia/Kolkata', w.mins, w.price, w.cap, w.filled, 'approved', true,
       'https://www.getcued.in/sample-artists/' || w.photo || '.jpg'
from (values
  ('vins-dance-co',    'TEST: Commercial masterclass',  'Jordan',           'Sample: pop single',      3, time '12:00', 120, 1500, 60, 44, 'jordan'),
  ('vins-dance-co',    'TEST: Hip-hop choreography',    'Gaurav Thukral',   'Sample: hip-hop track',   9, time '17:00', 120, 1200, 50, 38, 'gaurav-thukral'),
  ('vins-dance-co',    'TEST: Contemporary floorwork',  'Alexander Noel',   'Sample: ambient piano',  14, time '10:30', 120,  900, 25,  6, 'alexander-noel'),
  ('dna',              'TEST: Bollywood heels',         'Sonali Bhadauria', 'Sample: film-song remix', 4, time '16:00',  90, 1100, 40, 33, 'sonali-bhadauria'),
  ('dna',              'TEST: Popping and animation',   'Sagar Bora',       'Sample: funk',           10, time '18:00',  90,  800, 30,  9, 'sagar-bora'),
  ('test-jayanagar',   'TEST: Semi-classical piece',    'Anvi Shetty',      'Sample: semi-classical',  6, time '11:00', 120,  900, 30, 12, 'anvi-shetty'),
  ('test-koramangala', 'TEST: Freestyle and grooves',   'Himanshu Dulani',  'Sample: dancehall',      12, time '16:30', 120,  800, 35, 20, 'himanshu-dulani')
) as w(studio_slug, title, artist, song, days, at, mins, price, cap, filled, photo)
join public.studios s on s.slug = w.studio_slug
where not exists (select 1 from public.workshops x where x.studio_id = s.id and x.title = w.title);

-- Before launch, remove exactly these test workshops (matched by title AND sample flag AND test studio, never by a pattern):
-- delete from public.workshops w using public.studios s
-- where w.studio_id = s.id and w.is_sample
--   and s.slug in ('vins-dance-co', 'dna', 'test-jayanagar', 'test-koramangala')
--   and w.title in ('TEST: Commercial masterclass', 'TEST: Hip-hop choreography', 'TEST: Contemporary floorwork', 'TEST: Bollywood heels',
--                   'TEST: Popping and animation', 'TEST: Semi-classical piece', 'TEST: Freestyle and grooves');
