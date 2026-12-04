-- Test data cleanup, December 2026 (agreed with Nikhil on 4 Dec 2026). Run by hand in the Supabase SQL editor.
-- Not a numbered migration.
--
-- REMOVES
--   1. The 14 made-up sample workshops from supabase/seed.sql (fake artists, on Vins Dance Co, DNA, Rtribe, Dance-In).
--   2. The 8 placeholder studios "Test Studio · Koramangala / Indiranagar / …" (supabase/seed/test-studios.sql), and with
--      them (on delete cascade) their workshops, including the 2 "TEST:" artist-photo workshops placed on two of them.
--   4. "TEST: earnings split check" on Vins Dance Co and its 13 test bookings.
--   6. The QA workshops on Test Studio ("cueD Test", "QA Paid Workshop", "QA Free Small", "QA Admin Workshop") and their
--      bookings (Robot Test, QA Guest, QA Idem, admin test bookings).
--   8. Test sign-in accounts: user-role accounts on @example.com / @resend.dev addresses or named Robot Test / QA Guest /
--      QA Idem / Test Dancer …  Never a studio, admin or artist login, never an account linked to an artist profile.
--   9. Every workshop on Dance-In (all of them are samples). The studio itself stays.
--
-- KEEPS
--   3. The 5 "TEST:" artist-photo sample workshops on Vins Dance Co and DNA (supabase/seed/sample-artists.sql).
--   5. Test Studio, Parag's workshops and their test bookings (test.parag.…@example.com: booking rows, not accounts).
--   7. Test Studio's coupons (TEST20, QAFLAT50, QAADMIN10) and "QA Teacher".
--
-- HOW TO RUN
--   Step 1: run only the PREVIEW block and read the lists. Nothing changes.
--   Step 2: if the lists are right, run the DELETE block. It's one transaction: any error undoes all of it.

-- =====================================================================================================================
-- STEP 1 · PREVIEW (read-only)
-- =====================================================================================================================

-- Workshops that will be deleted (directly, or with their studio), with how many bookings go with each.
with doomed as (
  -- 1. seed.sql samples
  select w.id from public.workshops w join public.studios s on s.id = w.studio_id
  where w.is_sample and s.slug in ('vins-dance-co', 'dna', 'rtribe', 'dance-in')
    and w.title in ('Groove foundations + 32-count combo', 'Heels choreo to a slow R&B track', 'Floorwork and release basics',
                    'Bollywood remix choreography', 'Guest masterclass: commercial choreo', 'Popping drills + musicality',
                    'Krump character and stomps', 'Semi-classical piece, 2 sections', 'Heels basics: walks, turns, floor',
                    'Hip-hop choreography, 2 tracks', 'Partnering and lifts lab', 'Year-end Bollywood intensive',
                    'Dancehall steps and vibes', 'Locking fundamentals')
  union
  -- 2. everything on the 8 placeholder studios
  select w.id from public.workshops w join public.studios s on s.id = w.studio_id
  where s.slug in ('test-koramangala', 'test-indiranagar', 'test-hsr-layout', 'test-whitefield',
                   'test-jayanagar', 'test-jp-nagar', 'test-malleshwaram', 'test-electronic-city')
  union
  -- 4. the earnings split check on Vins
  select w.id from public.workshops w join public.studios s on s.id = w.studio_id
  where s.slug = 'vins-dance-co' and (w.id = '1aa50a6e-87f5-43a1-b3de-cc402e1a26c1' or w.title = 'TEST: earnings split check')
  union
  -- 6. QA workshops on Test Studio
  select w.id from public.workshops w join public.studios s on s.id = w.studio_id
  where s.name = 'Test Studio' and w.title in ('cueD Test', 'QA Paid Workshop', 'QA Free Small', 'QA Admin Workshop')
  union
  -- 9. all of Dance-In's workshops
  select w.id from public.workshops w join public.studios s on s.id = w.studio_id
  where s.slug = 'dance-in'
)
select s.name as studio, w.title, w.choreographer_name as artist, (w.starts_at at time zone 'Asia/Kolkata')::date as day,
       w.is_sample, (select count(*) from public.bookings b where b.workshop_id = w.id) as bookings
from public.workshops w join public.studios s on s.id = w.studio_id
where w.id in (select id from doomed)
order by s.name, w.starts_at;

-- Studios that will be deleted (should be exactly the 8 placeholders).
select slug, name from public.studios
where slug in ('test-koramangala', 'test-indiranagar', 'test-hsr-layout', 'test-whitefield',
               'test-jayanagar', 'test-jp-nagar', 'test-malleshwaram', 'test-electronic-city')
order by slug;

-- Sign-in accounts that will be deleted. Check every row: these are removed for good.
select u.email, p.full_name, p.display_name, p.role, u.created_at
from auth.users u
left join public.profiles p on p.id = u.id
where coalesce(p.role, 'user') = 'user'
  and not exists (select 1 from public.choreographers c where c.user_id = u.id)
  and (u.email ilike '%@example.com' or u.email ilike '%@resend.dev'
       or p.full_name in ('Robot Test', 'QA Guest', 'QA Idem') or p.full_name like 'Test Dancer%'
       or p.display_name in ('Robot Test', 'QA Guest', 'QA Idem') or p.display_name like 'Test Dancer%')
order by u.email;

-- What stays on Test Studio (should be Parag's workshops and anything else you're keeping).
select w.title, w.choreographer_name as artist, (w.starts_at at time zone 'Asia/Kolkata')::date as day,
       (select count(*) from public.bookings b where b.workshop_id = w.id) as bookings
from public.workshops w join public.studios s on s.id = w.studio_id
where s.name = 'Test Studio' and w.title not in ('cueD Test', 'QA Paid Workshop', 'QA Free Small', 'QA Admin Workshop')
order by w.starts_at;

-- =====================================================================================================================
-- STEP 2 · DELETE (run after checking the preview)
-- =====================================================================================================================
/*
begin;

-- 1. seed.sql samples
delete from public.workshops w using public.studios s
where w.studio_id = s.id and w.is_sample and s.slug in ('vins-dance-co', 'dna', 'rtribe', 'dance-in')
  and w.title in ('Groove foundations + 32-count combo', 'Heels choreo to a slow R&B track', 'Floorwork and release basics',
                  'Bollywood remix choreography', 'Guest masterclass: commercial choreo', 'Popping drills + musicality',
                  'Krump character and stomps', 'Semi-classical piece, 2 sections', 'Heels basics: walks, turns, floor',
                  'Hip-hop choreography, 2 tracks', 'Partnering and lifts lab', 'Year-end Bollywood intensive',
                  'Dancehall steps and vibes', 'Locking fundamentals');

-- 2. the 8 placeholder studios (their workshops, bookings, photos, halls… go with them)
delete from public.studios
where slug in ('test-koramangala', 'test-indiranagar', 'test-hsr-layout', 'test-whitefield',
               'test-jayanagar', 'test-jp-nagar', 'test-malleshwaram', 'test-electronic-city');

-- 4. the earnings split check on Vins (its bookings and split go with it)
delete from public.workshops w using public.studios s
where w.studio_id = s.id and s.slug = 'vins-dance-co'
  and (w.id = '1aa50a6e-87f5-43a1-b3de-cc402e1a26c1' or w.title = 'TEST: earnings split check');

-- 6. QA workshops on Test Studio (their bookings go with them; coupons and QA Teacher stay)
delete from public.workshops w using public.studios s
where w.studio_id = s.id and s.name = 'Test Studio'
  and w.title in ('cueD Test', 'QA Paid Workshop', 'QA Free Small', 'QA Admin Workshop');

-- 9. all of Dance-In's workshops (the studio stays)
delete from public.workshops w using public.studios s
where w.studio_id = s.id and s.slug = 'dance-in';

-- 8. test sign-in accounts (profiles go with them; any remaining bookings keep their row with no account)
delete from auth.users u
using public.profiles p
where p.id = u.id and p.role = 'user'
  and not exists (select 1 from public.choreographers c where c.user_id = u.id)
  and (u.email ilike '%@example.com' or u.email ilike '%@resend.dev'
       or p.full_name in ('Robot Test', 'QA Guest', 'QA Idem') or p.full_name like 'Test Dancer%'
       or p.display_name in ('Robot Test', 'QA Guest', 'QA Idem') or p.display_name like 'Test Dancer%');

-- Studio Instagram handles (bare handle, no @).
update public.studios set instagram = 'dance_n_addiction' where slug = 'dna';
update public.studios set instagram = 'vinsdanceco'       where slug = 'vins-dance-co';
update public.studios set instagram = 'rtribednw'         where slug = 'rtribe';
update public.studios set instagram = 'dance.inn.bangalore' where slug = 'dance-in';
-- If the studio's real name is "Dance Inn", uncomment:
-- update public.studios set name = 'Dance Inn' where slug = 'dance-in';

commit;
*/
