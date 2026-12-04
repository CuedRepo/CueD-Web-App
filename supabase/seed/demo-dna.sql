-- DNA (Dance N' Addiction): map pin + DEMO bookings for the pitch (4 Dec 2026). Run by hand in the Supabase SQL editor,
-- after weekend-2026-12-04.sql. Safe to run more than once (a workshop that already has demo bookings is skipped).
--
-- Demo bookings: status 'test' (no money), email demo.dna.<n>.<random>@example.com (never receives mail), dummy 90000
-- phone numbers. They count in "spots filled", Registrations and the dashboard charts like real bookings.
-- Booking times are spread over the last 10 days, more of them recently, as real bookings come in.
-- Remove them before launch with the cleanup at the bottom.

-- 1. Map pin (Google Maps: "DNA Dance N' Addiction Studio").
update public.studios
set lat = 12.9180179, lng = 77.6491263, google_maps_url = 'https://maps.app.goo.gl/nubqDnk6mJhh22YLA'
where slug = 'dna';

-- 2. Demo bookings. How full each class gets (of its capacity): two sold out, one nearly, one about half.
do $$
declare
  w record;
  n int;
  i int;
  names text[] := array['Aanya Rao', 'Vihaan Shetty', 'Diya Menon', 'Arjun Nair', 'Ishita Reddy', 'Kabir Bhat', 'Meera Iyer',
                        'Rohan Kulkarni', 'Saanvi Gowda', 'Aditya Hegde', 'Tara Pillai', 'Reyansh Jain', 'Myra Kapoor',
                        'Dhruv Sharma', 'Kiara D''Souza', 'Ayaan Khan', 'Anika Joshi', 'Vivaan Das', 'Navya Prasad',
                        'Krish Patel', 'Riya Thomas', 'Atharv Rao', 'Zara Ali', 'Shaurya Singh', 'Pihu Agarwal', 'Yash Murthy',
                        'Avni Naidu', 'Neel Kamath', 'Sara George', 'Om Bhandari', 'Nikita Sen', 'Aarav Mehta', 'Tanvi Shah',
                        'Ishaan Verma', 'Ananya Krishnan', 'Rahul Nayak', 'Sneha Pai', 'Kunal Desai', 'Pooja Bhat', 'Varun Rao'];
  added int := 0;
begin
  for w in
    select wk.id, wk.studio_id, wk.title, wk.price_inr, coalesce(wk.capacity, 40) as cap, wk.seats_filled,
           case wk.title when 'Aa Zara' then 1.0 when 'Maria Maria' then 1.0 when 'Mahiya' then 0.9 else 0.55 end as target
    from public.workshops wk join public.studios s on s.id = wk.studio_id
    where s.slug = 'dna' and not wk.is_sample and wk.status = 'approved'
      and wk.starts_at + make_interval(mins => wk.duration_minutes) > now()
      and not exists (select 1 from public.bookings b where b.workshop_id = wk.id and b.email like 'demo.dna.%@example.com')
  loop
    n := greatest(least(ceil(w.cap * w.target)::int, w.cap - w.seats_filled), 0);
    for i in 1..n loop
      insert into public.bookings (workshop_id, studio_id, name, phone, email, age, amount_inr, list_price_inr, fee_inr, status, source, created_at)
      values (
        w.id, w.studio_id,
        names[1 + ((i - 1) % array_length(names, 1))],
        '90000' || lpad((floor(random() * 100000))::int::text, 5, '0'),
        'demo.dna.' || i || '.' || substr(md5(random()::text), 1, 6) || '@example.com',
        17 + floor(random() * 16)::int,
        coalesce(w.price_inr, 0), w.price_inr, 0, 'test',
        (array['web', 'web', 'android'])[1 + floor(random() * 3)::int],
        now() - interval '10 days' * (1 - sqrt(random()))
      );
    end loop;
    update public.workshops set seats_filled = seats_filled + n where id = w.id;
    added := added + n;
    raise notice 'Added % demo bookings to "%"', n, w.title;
  end loop;
  raise notice 'Done: % demo bookings added.', added;
end $$;

-- What DNA's dashboard will show:
select w.title, (w.starts_at at time zone 'Asia/Kolkata') as starts, w.capacity, w.seats_filled,
       count(b.id) as demo_bookings, sum(b.amount_inr) as demo_revenue_inr
from public.workshops w join public.studios s on s.id = w.studio_id
left join public.bookings b on b.workshop_id = w.id and b.email like 'demo.dna.%@example.com'
where s.slug = 'dna' and not w.is_sample
group by w.id order by w.starts_at;

-- CLEANUP (after the pitch / before launch): takes the spots back off "spots filled", then deletes the demo bookings.
--   update public.workshops w set seats_filled = greatest(w.seats_filled - t.n, 0)
--   from (select workshop_id, count(*)::int as n from public.bookings where email like 'demo.dna.%@example.com' group by workshop_id) t
--   where w.id = t.workshop_id;
--   delete from public.bookings where email like 'demo.dna.%@example.com';
