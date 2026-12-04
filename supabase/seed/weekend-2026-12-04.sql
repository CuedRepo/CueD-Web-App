-- Real workshops for the weekend of Fri 4 – Sun 6 Dec 2026, from the studios' own Instagram (Vins Dance Co and Dance Inn
-- schedules, DNA's post as sent by Nikhil). Rtribe has nothing listed for this weekend (rtribednw.in, checked 4 Dec).
-- Real listings: is_sample = false, so they're bookable (as test bookings while ALLOW_TEST_BOOKINGS is on).
-- Run by hand in the Supabase SQL editor AFTER cleanup-2026-12-test-data.sql. Safe to run more than once.
--
-- BEFORE RUNNING: fill in each studio's price (₹) and slots in `wk_studio` below. The script stops with an error while
-- any price is blank, so nothing goes live as free by mistake. A single workshop with a different price can be set in its
-- own row (the `price` column of `wk`, null = the studio's price).
--
-- Cards have no poster yet (the schedules are one image per studio, not one per workshop), so each card shows the artist's
-- photo when the artist has one in the artist directory, else the drawn poster. Upload posters later from the dashboard.

-- Leftovers from a run that stopped part-way (the price check) would block this one.
drop table if exists wk; drop table if exists wk_artist; drop table if exists wk_studio;

create temp table wk_studio (slug text primary key, price int, cap int);
insert into wk_studio values
  -- slug            price (₹)  slots
  ('vins-dance-co',  null,      null),
  ('dance-in',       null,      null),
  ('dna',            null,      null);

do $$ begin
  if exists (select 1 from wk_studio where price is null) then
    raise exception 'Fill in the price for every studio in wk_studio first.';
  end if;
end $$;

-- Artists (the shared artist directory). Added only if no artist with that Instagram handle or name exists yet.
create temp table wk_artist (name text, ig text);
insert into wk_artist values
  ('Adib Khan', 'adibkhanofficial'), ('Rudra Barve', 'rudra.barve'), ('Nandini Pillai', 'pillaii.nandinii'),
  ('Poonya', null), ('Kunal Pal', null), ('Simran Jat', null), ('Nachdi Rooh', null), ('Komal Mawani', null),
  ('Anvi Shetty', null), ('Harsh Bhagchandani', null), ('Jeevitha', null), ('Punyakar', null);

insert into public.choreographers (slug, name, instagram, status)
select a.name, a.name, a.ig, 'listed'
from wk_artist a
where not exists (
  select 1 from public.choreographers c
  where lower(c.name) = lower(a.name) or (a.ig is not null and lower(c.instagram) = lower(a.ig)));

-- The workshops. Day is in December 2026, times are Bengaluru time. Title = the song (as the studio form does).
-- `artist` is the name on the card; `link` is the directory artist it links to (null for a duo).
create temp table wk (studio text, day int, at time, mins int, song text, artist text, link text, ig text,
                      price int, reg text, video text);
insert into wk values
  -- Vins Dance Co (vinsdanceco "This weekend" schedule; every class 2 hours)
  ('vins-dance-co', 4, '18:00', 120, 'Bandook Meri Laila', 'Rudra Barve',               'Rudra Barve',    'rudra.barve',      null, null, null),
  ('vins-dance-co', 4, '19:30', 120, 'Alfaaz',             'Poonya',                    'Poonya',         null,               null, null, null),
  ('vins-dance-co', 4, '20:00', 120, 'Do You Know',        'Rudra Barve x Adib Khan',   null,             null,               null, null, null),
  ('vins-dance-co', 5, '13:00', 120, 'Buzz',               'Adib Khan',                 'Adib Khan',      'adibkhanofficial', null, null, null),
  ('vins-dance-co', 5, '15:00', 120, 'Na Ja',              'Rudra Barve',               'Rudra Barve',    'rudra.barve',      null, null, null),
  ('vins-dance-co', 5, '16:00', 120, 'Ghoomar',            'Nandini Pillai',            'Nandini Pillai', 'pillaii.nandinii', null, null, null),
  ('vins-dance-co', 5, '17:00', 120, 'Tu Hi Toh Hain',     'Adib Khan',                 'Adib Khan',      'adibkhanofficial', null, null, null),
  ('vins-dance-co', 5, '18:00', 120, 'Parvati Remix',      'Nandini Pillai',            'Nandini Pillai', 'pillaii.nandinii', null, null, null),
  ('vins-dance-co', 5, '19:30', 120, 'Ik Tera',            'Adib Khan x Rudra Barve',   null,             null,               null, null, null),
  ('vins-dance-co', 5, '20:00', 120, 'Chhan Ke Mohalla',   'Nandini Pillai',            'Nandini Pillai', 'pillaii.nandinii', null, null, null),
  ('vins-dance-co', 6, '11:00', 120, 'Haaye Oye',          'Kunal Pal',                 'Kunal Pal',      null,               null, null, null),
  ('vins-dance-co', 6, '13:00', 120, 'Harr Fun Maula',     'Kunal Pal',                 'Kunal Pal',      null,               null, null, null),
  ('vins-dance-co', 6, '15:00', 120, 'Pokito',             'Simran Jat',                'Simran Jat',     null,               null, null, null),
  ('vins-dance-co', 6, '17:00', 120, 'Mahiya',             'Simran Jat',                'Simran Jat',     null,               null, null, null),
  ('vins-dance-co', 6, '17:00', 120, 'Gaddhi Morh Ke',     'Nachdi Rooh',               'Nachdi Rooh',    null,               null, null, null),
  ('vins-dance-co', 6, '19:00', 120, 'Ranjha',             'Simran Jat',                'Simran Jat',     null,               null, null, null),
  ('vins-dance-co', 6, '19:00', 120, 'Aa Zara',            'Komal Mawani',              'Komal Mawani',   null,               null, null, null),
  -- Dance Inn (dance.inn.bangalore "Weekend schedule", with end times)
  ('dance-in', 4, '19:00', 120, 'Deedar De',               'Komal Mawani',       'Komal Mawani',       null, null, null, null),
  ('dance-in', 5, '11:00', 120, 'Naadan Parindey',         'Anvi Shetty',        'Anvi Shetty',        null, null, null, null),
  ('dance-in', 5, '13:00', 120, 'Ramta Jogi',              'Anvi Shetty',        'Anvi Shetty',        null, null, null, null),
  ('dance-in', 5, '15:00', 120, 'Lucky Boy',               'Anvi Shetty',        'Anvi Shetty',        null, null, null, null),
  ('dance-in', 5, '17:30', 120, 'Buttons',                 'Komal Mawani',       'Komal Mawani',       null, null, null, null),
  ('dance-in', 5, '19:30', 150, 'Nicole Kidman – Adela',   'Komal Mawani',       'Komal Mawani',       null, null, null, null),
  ('dance-in', 6, '11:00', 120, 'Mahiya',                  'Komal Mawani',       'Komal Mawani',       null, null, null, null),
  ('dance-in', 6, '13:00', 120, 'Crazy Kiya Re',           'Anvi Shetty',        'Anvi Shetty',        null, null, null, null),
  ('dance-in', 6, '15:00', 120, 'Jee Karda',               'Anvi Shetty',        'Anvi Shetty',        null, null, null, null),
  ('dance-in', 6, '17:00', 120, 'Ashke',                   'Harsh Bhagchandani', 'Harsh Bhagchandani', null, null, null, null),
  ('dance-in', 6, '19:30', 120, 'Ishq De Faniyar',         'Harsh Bhagchandani', 'Harsh Bhagchandani', null, null, null, null),
  -- DNA (dance_n_addiction post; registrations on YoActiv; choreo reels as the card video)
  ('dna', 5, '16:00', 120, 'Aa Zara',     'Jeevitha', 'Jeevitha', null, null,
     'https://www.yoactiv.com/Event/jeevitha-workshop_-5th-and-6th-dec/1460/0', 'https://www.instagram.com/reel/DgcdVvYTTEV/'),
  ('dna', 6, '15:00', 120, 'Mahiya',      'Jeevitha', 'Jeevitha', null, null,
     'https://www.yoactiv.com/Event/jeevitha-workshop_-5th-and-6th-dec/1460/0', 'https://www.instagram.com/reel/DgP6o5zTU-J/'),
  ('dna', 6, '17:00', 120, 'Maria Maria', 'Punyakar', 'Punyakar', null, null,
     'https://www.yoactiv.com/Event/punyakar_-6th-dec-workshop/1459/0', 'https://www.instagram.com/reel/DgZOp_uzJ0F/'),
  ('dna', 6, '19:00', 120, 'Chal Maar',   'Punyakar', 'Punyakar', null, null,
     'https://www.yoactiv.com/Event/punyakar_-6th-dec-workshop/1459/0', 'https://www.instagram.com/reel/Dgb6nTtxinx/');

insert into public.workshops (title, song, studio_id, choreographer_id, choreographer_name, artist_instagram, starts_at,
                              duration_minutes, price_inr, capacity, seats_filled, status, is_sample, registration_url,
                              video_url, video_kind)
select w.song, w.song, s.id, c.id, w.artist, w.ig,
       (date '2026-12-01' + (w.day - 1) + w.at) at time zone 'Asia/Kolkata',
       w.mins, coalesce(w.price, ws.price), ws.cap, 0, 'approved', false, w.reg,
       w.video, case when w.video is not null then 'instagram' end
from wk w
join wk_studio ws on ws.slug = w.studio
join public.studios s on s.slug = w.studio
left join lateral (select id from public.choreographers c where lower(c.name) = lower(w.link) order by created_at limit 1) c on true
where not exists (
  select 1 from public.workshops x
  where x.studio_id = s.id and x.title = w.song
    and x.starts_at = (date '2026-12-01' + (w.day - 1) + w.at) at time zone 'Asia/Kolkata');

-- What was added:
select s.name as studio, (x.starts_at at time zone 'Asia/Kolkata') as starts, x.title, x.choreographer_name, x.price_inr,
       x.capacity, x.choreographer_id is not null as linked_artist
from public.workshops x join public.studios s on s.id = x.studio_id
where not x.is_sample and x.starts_at >= timestamptz '2026-12-04 00:00+05:30' and x.starts_at < timestamptz '2026-12-07 00:00+05:30'
  and s.slug in ('vins-dance-co', 'dance-in', 'dna')
order by s.name, x.starts_at;

drop table wk; drop table wk_artist; drop table wk_studio;

-- To remove this weekend's real listings at these three studios (e.g. to re-run with fixes). Careful: this also removes any
-- workshop a studio itself published for 4–6 Dec, so check the list above first.
-- delete from public.workshops x using public.studios s
-- where x.studio_id = s.id and not x.is_sample and s.slug in ('vins-dance-co', 'dance-in', 'dna')
--   and x.starts_at >= timestamptz '2026-12-04 00:00+05:30' and x.starts_at < timestamptz '2026-12-07 00:00+05:30';
