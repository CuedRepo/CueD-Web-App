-- Creates the Good Move Studios studio for its daily import (lib/import-goodmove.ts, from the workshop list
-- goodmovestudios.in draws its cards from). Marked unclaimed, so its listings show "Unclaimed" and link to book on
-- goodmovestudios.in. Safe to run more than once: an existing row keeps its own area, address and Instagram.

insert into public.cities (id, name) values ('bengaluru', 'Bengaluru') on conflict do nothing;

insert into public.studios (slug, name, city_id, area, address, instagram, website, unclaimed)
values ('good-move', 'Good Move Studios', 'bengaluru', 'Koramangala',
        '3rd floor (RBL Bank building), 80 Feet Road, opposite Pasta Street, Koramangala, Bengaluru', 'goodmove_studios',
        'https://goodmovestudios.in/', true)
on conflict (slug) do update set
  unclaimed = true,
  website   = excluded.website,
  instagram = coalesce(public.studios.instagram, excluded.instagram),
  area      = coalesce(public.studios.area, excluded.area),
  address   = coalesce(public.studios.address, excluded.address);

-- Check: one row, unclaimed = true.
select slug, name, unclaimed, area, address, instagram, website from public.studios where slug = 'good-move';
