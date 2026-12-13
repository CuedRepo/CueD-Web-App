-- Dance Inn Bangalore hasn't joined cueD: its workshops are copied daily from danceinn.studio/workshops/bangalore/
-- (lib/import-danceinn.ts, lib/import-runner.ts) and show "Unclaimed" with a link to book on its own payment page.
-- Same rules as Vins Dance Co (0030). Safe to run more than once.
--
-- Its studio row is slug 'dance-in' (from supabase/seed.sql). The address is filled in only where it's still empty.

update public.studios
set unclaimed = true,
    instagram = coalesce(instagram, 'dance.inn.bangalore'),
    area      = coalesce(area, 'JP Nagar'),
    address   = coalesce(address, 'JP Nagar Phase 7, Bengaluru'),
    website   = coalesce(website, 'https://danceinn.studio/workshops/bangalore/')
where slug = 'dance-in';

-- Check: should show one row with unclaimed = true.
select slug, name, unclaimed, area, address, instagram, website from public.studios where slug = 'dance-in';
