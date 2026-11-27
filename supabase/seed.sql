-- Real studios; SAMPLE workshops (is_sample = true) so the site has something to show.
-- Delete the sample rows once real listings come in:  delete from workshops where is_sample;

insert into public.cities (id, name) values ('bengaluru', 'Bengaluru') on conflict do nothing;

insert into public.studios (slug, name, city_id, area, website, description) values
  ('vins-dance-co', 'Vins Dance Co', 'bengaluru', 'Koramangala', 'https://tribe.best/p/vinsdanceco/regular-dance-classes', 'Regular weekend workshops with local and visiting choreographers.'),
  ('dna', 'DNA', 'bengaluru', null, null, null),
  ('dance-in', 'Dance-In', 'bengaluru', null, null, null),
  ('rtribe', 'Rtribe', 'bengaluru', null, null, null)
on conflict (slug) do nothing;

insert into public.workshops (title, studio_id, choreographer_name, style, level, starts_at, duration_minutes, price_inr, status, is_sample)
select w.title, s.id, w.choreo, w.style, w.level::public.workshop_level, w.starts_at::timestamptz, w.mins, w.price, 'approved', true
from (values
  ('Groove foundations + 32-count combo', 'vins-dance-co', 'Aarav S.', 'Hip-hop', 'Open level', '2026-11-28 11:00+05:30', 120, 700),
  ('Heels choreo to a slow R&B track', 'dna', 'Meera K.', 'Heels', 'Intermediate', '2026-11-28 16:00+05:30', 90, 900),
  ('Floorwork and release basics', 'rtribe', 'Kabir R.', 'Contemporary', 'Beginner', '2026-11-29 10:30+05:30', 120, 800),
  ('Bollywood remix choreography', 'dance-in', 'Ishita P.', 'Bollywood', 'Open level', '2026-11-29 17:00+05:30', 90, 600),
  ('Guest masterclass: commercial choreo', 'vins-dance-co', 'Visiting artist (TBA)', 'Commercial', 'Advanced', '2026-12-05 12:00+05:30', 120, 1500),
  ('Popping drills + musicality', 'dna', 'Rohan D.', 'Popping', 'Intermediate', '2026-12-05 18:00+05:30', 90, 800),
  ('Krump character and stomps', 'rtribe', 'Tara N.', 'Krump', 'Open level', '2026-12-06 11:00+05:30', 120, 700),
  ('Semi-classical piece, 2 sections', 'dance-in', 'Ishita P.', 'Semi-classical', 'Beginner', '2026-12-06 15:00+05:30', 90, 700),
  ('Heels for beginners: walks, turns, floor', 'vins-dance-co', 'Meera K.', 'Heels', 'Beginner', '2026-12-12 16:30+05:30', 120, 900),
  ('Hip-hop choreography, 2 tracks', 'dna', 'Aarav S.', 'Hip-hop', 'Intermediate', '2026-12-13 11:00+05:30', 90, 800),
  ('Partnering and lifts lab', 'rtribe', 'Kabir R.', 'Contemporary', 'Advanced', '2026-12-13 17:30+05:30', 120, 1000),
  ('Year-end Bollywood intensive', 'dance-in', 'Visiting artist (TBA)', 'Bollywood', 'Open level', '2026-12-19 10:00+05:30', 180, 1800),
  ('Dancehall steps and vibes', 'vins-dance-co', 'Tara N.', 'Dancehall', 'Open level', '2026-12-20 16:00+05:30', 120, 700),
  ('Locking fundamentals', 'dna', 'Rohan D.', 'Locking', 'Beginner', '2026-12-27 12:00+05:30', 120, 700)
) as w(title, studio_slug, choreo, style, level, starts_at, mins, price)
join public.studios s on s.slug = w.studio_slug;

-- Sample extras (0002): songs, capacity and spots filled.
update public.workshops set song = v.song, capacity = v.cap, seats_filled = v.filled
from (values
  ('Groove foundations + 32-count combo', 'Sample: old-school hip-hop', 40, 34),
  ('Heels choreo to a slow R&B track', 'Sample: slow R&B', 25, 23),
  ('Floorwork and release basics', 'Sample: ambient piano', 30, 12),
  ('Bollywood remix choreography', 'Sample: Bollywood remix', 50, 18),
  ('Guest masterclass: commercial choreo', 'Sample: pop single', 60, 57),
  ('Popping drills + musicality', 'Sample: funk', 30, 15),
  ('Krump character and stomps', 'Sample: krump beat', 30, 9),
  ('Semi-classical piece, 2 sections', 'Sample: semi-classical film song', 25, 14),
  ('Heels for beginners: walks, turns, floor', 'Sample: pop R&B', 25, 22),
  ('Hip-hop choreography, 2 tracks', 'Sample: two hip-hop songs', 40, 21),
  ('Partnering and lifts lab', 'Sample: contemporary instrumental', 20, 11),
  ('Year-end Bollywood intensive', 'Sample: Bollywood medley', 80, 41),
  ('Dancehall steps and vibes', 'Sample: dancehall', 40, 16),
  ('Locking fundamentals', 'Sample: 70s funk', 30, 8)
) as v(title, song, cap, filled)
where workshops.title = v.title and workshops.is_sample;

-- Approximate locations (0003). Vins Dance Co and Rtribe are listed in Koramangala; pins are area-level, not exact.
update public.studios set address = 'Koramangala, Bengaluru', lat = 12.9352, lng = 77.6245 where slug = 'vins-dance-co';
update public.studios set area = 'Koramangala', address = 'Koramangala, Bengaluru', lat = 12.9279, lng = 77.6271 where slug = 'rtribe';
