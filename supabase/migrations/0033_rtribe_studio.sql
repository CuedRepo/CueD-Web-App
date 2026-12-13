-- Creates the Rtribe studio for its daily import (lib/import-rtribe.ts, from the workshop list rtribednw.in draws its
-- cards from). The live database has no 'rtribe' row. Marked unclaimed, so its listings show "Unclaimed" and link to
-- book on rtribednw.in. No map pin yet (send its Google Maps link to add one). Safe to run more than once: an existing
-- row keeps its own area, address and Instagram.

insert into public.cities (id, name) values ('bengaluru', 'Bengaluru') on conflict do nothing;

insert into public.studios (slug, name, city_id, area, address, instagram, website, unclaimed)
values ('rtribe', 'Rtribe', 'bengaluru', 'Koramangala', 'Rtribe Dance and Wellness Space, Koramangala, Bengaluru', 'rtribednw',
        'https://rtribednw.in/', true)
on conflict (slug) do update set
  unclaimed = true,
  website   = excluded.website,
  instagram = coalesce(public.studios.instagram, excluded.instagram),
  area      = coalesce(public.studios.area, excluded.area),
  address   = coalesce(public.studios.address, excluded.address);

-- Check: one row, unclaimed = true.
select slug, name, unclaimed, area, address, instagram, website from public.studios where slug = 'rtribe';
