-- Creates the Dance Inn Bangalore studio for its daily import (lib/import-danceinn.ts). 0031 expected an existing
-- 'dance-in' row from supabase/seed.sql, but the live database has none, so 0031 changed nothing and the import
-- stopped with "No studio with slug …". The studio is now 'dance-inn', named "Dance Inn". Safe to run more than once.

insert into public.cities (id, name) values ('bengaluru', 'Bengaluru') on conflict do nothing;

insert into public.studios (slug, name, city_id, area, address, instagram, website, unclaimed)
values ('dance-inn', 'Dance Inn', 'bengaluru', 'JP Nagar', 'JP Nagar Phase 7, Bengaluru', 'dance.inn.bangalore',
        'https://danceinn.studio/workshops/bangalore/', true)
on conflict (slug) do update set unclaimed = true;

-- Check: one row, unclaimed = true.
select slug, name, unclaimed, area, address, instagram, website from public.studios where slug = 'dance-inn';
