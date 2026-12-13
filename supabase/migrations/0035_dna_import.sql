-- Turns on the daily import of DNA's workshops from its YoActiv event list (lib/import-dna.ts). The import only runs
-- for unclaimed studios, so this marks DNA unclaimed: its imported listings show "Unclaimed" and "Book on studio
-- site" (YoActiv). Workshops already on DNA's page (added by hand, with their bookings) are not changed.
-- When DNA joins cueD, set unclaimed = false for it and the import stops. Safe to run more than once.

update public.studios
set unclaimed = true,
    website = coalesce(website, 'https://www.yoactiv.com/eventplugin.aspx?Apikey=ZL0C5CwgOJzo38yELwSW%2Fg%3D%3D')
where slug = 'dna';

-- Check: one row, unclaimed = true.
select slug, name, unclaimed, website from public.studios where slug = 'dna';
