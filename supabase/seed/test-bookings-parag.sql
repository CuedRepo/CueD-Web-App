-- TEST bookings on Parag's workshops, for trying check-in, Registrations, the studio charts and the artist dashboard.
-- Not a numbered migration: run it by hand in the Supabase SQL editor. Safe to run more than once (a workshop that
-- already has these test bookings is skipped). Remove them before launch with the cleanup at the bottom.
--
-- Every booking is clearly marked: name "Test Dancer · …", email test.parag.<n>.<ticket>@example.com (example.com
-- never receives mail), a dummy 90000 phone number, status 'test' (pay at studio: no money is taken). No emails are
-- sent: inserting rows here doesn't go through the booking flow.
--
-- Which workshops: approved, not yet ended, artist name starting "Parag". How many: up to 60% of the capacity
-- (at least 6), never past the spots left; 8 when the workshop has no capacity. Each booking adds one to
-- "spots filled", as a real booking does. Booking times are spread from when the workshop was published until now.

do $$
declare
  w record;
  n int;
  i int;
  names text[] := array['Aanya', 'Vihaan', 'Diya', 'Arjun', 'Ishita', 'Kabir', 'Meera', 'Rohan', 'Saanvi', 'Aditya',
                        'Tara', 'Reyansh', 'Myra', 'Dhruv', 'Kiara', 'Ayaan', 'Anika', 'Vivaan', 'Navya', 'Krish',
                        'Riya', 'Atharv', 'Zara', 'Shaurya', 'Pihu', 'Yash', 'Avni', 'Neel', 'Sara', 'Om'];
  booked_at timestamptz;
  added int := 0;
begin
  for w in
    select wk.id, wk.studio_id, wk.title, wk.price_inr, wk.capacity, wk.seats_filled, wk.created_at
    from public.workshops wk
    where wk.status = 'approved'
      and wk.choreographer_name ilike 'parag%'
      and wk.starts_at + make_interval(mins => wk.duration_minutes) > now()
      and not exists (select 1 from public.bookings b where b.workshop_id = wk.id and b.email like 'test.parag.%@example.com')
  loop
    n := case when w.capacity is null then 8
              else least(greatest(ceil(w.capacity * 0.6)::int, 6), greatest(w.capacity - w.seats_filled, 0)) end;
    for i in 1..n loop
      -- Somewhere between publishing and now, weighted towards recent days (how bookings usually come in).
      booked_at := least(now(), w.created_at + (now() - w.created_at) * sqrt(random()));
      insert into public.bookings (workshop_id, studio_id, name, phone, email, age, amount_inr, list_price_inr, fee_inr, status, source, created_at)
      values (
        w.id, w.studio_id,
        'Test Dancer · ' || names[1 + floor(random() * array_length(names, 1))::int],
        '90000' || lpad((floor(random() * 100000))::int::text, 5, '0'),
        'test.parag.' || i || '.' || substr(md5(random()::text), 1, 6) || '@example.com',
        18 + floor(random() * 18)::int,
        coalesce(w.price_inr, 0), w.price_inr, 0, 'test',
        (array['web', 'web', 'android'])[1 + floor(random() * 3)::int],
        booked_at
      );
    end loop;
    update public.workshops set seats_filled = seats_filled + n where id = w.id;
    added := added + n;
    raise notice 'Added % test bookings to "%"', n, w.title;
  end loop;
  raise notice 'Done: % test bookings added.', added;
end $$;

-- What was added (run to check):
--   select w.title, w.starts_at, w.capacity, w.seats_filled, count(b.id) as test_bookings
--   from public.workshops w join public.bookings b on b.workshop_id = w.id and b.email like 'test.parag.%@example.com'
--   group by w.id order by w.starts_at;

-- CLEANUP (before launch): takes the spots back off "spots filled", then deletes the test bookings.
--   update public.workshops w set seats_filled = greatest(w.seats_filled - t.n, 0)
--   from (select workshop_id, count(*)::int as n from public.bookings where email like 'test.parag.%@example.com' group by workshop_id) t
--   where w.id = t.workshop_id;
--   delete from public.bookings where email like 'test.parag.%@example.com';
