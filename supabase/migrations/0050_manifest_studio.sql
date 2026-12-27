-- Creates the Manifest by TMN studio (Kasavanahalli) for its daily import (lib/import-manifest.ts, from the workshop
-- list manifest.twinmenot.com draws its cards from). Marked unclaimed, so its listings show "Unclaimed" and link to
-- book with Manifest. Safe to run more than once: an existing row keeps its own area, address and Instagram.

insert into public.cities (id, name) values ('bengaluru', 'Bengaluru') on conflict do nothing;

insert into public.studios (slug, name, city_id, area, address, instagram, website, unclaimed)
values ('manifest', 'Manifest by TMN', 'bengaluru', 'Kasavanahalli',
        '5th floor, SMR Annexe, Hosa Road, 1st Cross Rd, Kasavanahalli, Bengaluru 560035', 'manifestbytmn',
        'https://manifest.twinmenot.com/', true)
on conflict (slug) do update set
  unclaimed = true,
  website   = excluded.website,
  instagram = coalesce(public.studios.instagram, excluded.instagram),
  area      = coalesce(public.studios.area, excluded.area),
  address   = coalesce(public.studios.address, excluded.address);

-- Check: one row, unclaimed = true.
select slug, name, unclaimed, area, address, instagram, website from public.studios where slug = 'manifest';
