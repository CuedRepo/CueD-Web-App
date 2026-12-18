-- Map pins for the studios that don't have one yet (checked on getcued.in, 18 Dec 2026: Dance Inn and Rtribe).
-- Run by hand in the Supabase SQL editor. Not a numbered migration. Without lat/lng a studio has no pin on /studios,
-- "Near you" can't place it, and Directions falls back to a Google Maps text search. Robot P-01b checks this.
--
-- HOW TO RUN
--   Step 1: run the PREVIEW and see which studios have no pin.
--   Step 2: for each one, open the studio on Google Maps, right-click its pin and copy the two numbers
--           (latitude first, e.g. 12.9081, 77.5856). Put them in the VALUES list below, uncomment, run.

-- STEP 1 · PREVIEW (read-only)
select slug, name, address, google_maps_url from public.studios where lat is null or lng is null order by name;

-- STEP 2 · SET THE PINS (fill in the numbers first; it lists the rows it changed)
/*
update public.studios s set lat = v.lat, lng = v.lng
from (values
  ('dance-inn', 0.0::double precision, 0.0::double precision),  -- Dance Inn, JP Nagar Phase 7
  ('rtribe',    0.0::double precision, 0.0::double precision)   -- Rtribe Dance and Wellness Space, Koramangala
) as v(slug, lat, lng)
where s.slug = v.slug and v.lat between 12.7 and 13.3 and v.lng between 77.3 and 77.9  -- inside Bengaluru, so 0, 0 is skipped
returning s.slug, s.name, s.lat, s.lng;
*/
