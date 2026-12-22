-- Removes test and seed data from the live database (AD, 22 Dec 2026). Run once in the Supabase SQL editor.
-- One transaction: if anything fails, nothing is deleted. Safe to run again (the second run finds nothing).
--
-- REMOVES
--   1. Test and placeholder artists in the artist directory: names with test / testing / qa / demo / dummy / sample /
--      placeholder as a word ("Test Artist A", "Test Artist (split check)", "QA Bot", "QA Admin", "cueD Test"), and the
--      seed file's "First I." names ("Aarav S.", "Ishita P.", "Kabir R.", "Meera K.", "Rohan D.", "Tara N.").
--      Workshops that linked to them keep their copy of the name; requests and applications lose the link.
--   2. Every sample workshop (is_sample = true: supabase/seed.sql, seed/sample-artists.sql, seed/test-studios.sql),
--      and workshops titled "TEST: …" or "QA …". Their bookings, interest and splits go with them.
--   3. Placeholder studios ("Test Studio", slugs test-…), with everything on them.
--   4. Test bookings on real workshops: emails on @example.com or @resend.dev.
--   5. Test sign-in accounts: dancer (user-role) accounts on @example.com / @resend.dev or named Robot Test / QA Guest /
--      QA Idem / Test Dancer… Never a studio, admin or artist login.
--
-- KEEPS everything else: real studios, imported listings, real artists, real bookings, admin and studio logins.
-- The NOTICE lines in the output say how many rows each step removed.

begin;

do $$
declare n int;
begin
  -- 1. Test and placeholder artists (same rule as the site's lib/artist-pages.ts isPlaceholderArtist).
  delete from public.choreographers
  where name ~* '(^|[^[:alpha:]])(test|testing|qa|demo|dummy|sample|placeholder)([^[:alpha:]]|$)'
     or name ~ '^[[:alpha:]]+ [[:upper:]]\.$';
  get diagnostics n = row_count; raise notice '1. test artists removed: %', n;

  -- The same names on the photo and bio lists (by name, so imported listings never show them).
  delete from public.artist_photos
  where name ~* '(^|[^[:alpha:]])(test|testing|qa|demo|dummy|sample|placeholder)([^[:alpha:]]|$)' or name ~ '^[[:alpha:]]+ [[:upper:]]\.$';
  get diagnostics n = row_count; raise notice '1. test artist photos removed: %', n;

  -- 2. Sample and test workshops.
  delete from public.workshops
  where is_sample or title ilike 'TEST:%' or title ilike 'QA %' or title = 'cueD Test';
  get diagnostics n = row_count; raise notice '2. sample/test workshops removed: %', n;

  -- 3. Placeholder studios (their workshops, bookings, halls and logins' studio link go with them).
  delete from public.studios
  where name ~* '^test( |$)' or slug like 'test-%' or slug = 'test-studio';
  get diagnostics n = row_count; raise notice '3. test studios removed: %', n;

  -- 4. Test bookings on real workshops.
  delete from public.bookings where email ilike '%@example.com' or email ilike '%@resend.dev';
  get diagnostics n = row_count; raise notice '4. test bookings removed: %', n;

  -- 5. Test sign-in accounts (their profile goes with them). Only dancer accounts, never one linked to an artist.
  delete from auth.users u
  using public.profiles p
  where p.id = u.id and coalesce(p.role, 'user') = 'user'
    and not exists (select 1 from public.choreographers c where c.user_id = u.id)
    and (u.email ilike '%@example.com' or u.email ilike '%@resend.dev'
         or p.full_name in ('Robot Test', 'QA Guest', 'QA Idem') or p.full_name like 'Test Dancer%'
         or p.display_name in ('Robot Test', 'QA Guest', 'QA Idem') or p.display_name like 'Test Dancer%');
  get diagnostics n = row_count; raise notice '5. test accounts removed: %', n;
end $$;

commit;

-- Check: all of these should be 0.
select
  (select count(*) from public.choreographers where name ~* '(^|[^[:alpha:]])(test|testing|qa|demo|dummy|sample|placeholder)([^[:alpha:]]|$)' or name ~ '^[[:alpha:]]+ [[:upper:]]\.$') as test_artists,
  (select count(*) from public.workshops where is_sample or title ilike 'TEST:%') as sample_workshops,
  (select count(*) from public.studios where name ~* '^test( |$)' or slug like 'test-%') as test_studios,
  (select count(*) from public.bookings where email ilike '%@example.com' or email ilike '%@resend.dev') as test_bookings;
