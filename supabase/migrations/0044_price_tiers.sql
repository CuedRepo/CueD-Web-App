-- Price tiers: early bird, phase 1, phase 2… (lib/price-tiers.ts).
-- price_inr stays the regular price (after every tier has run out). price_tiers lists the cheaper phases before it,
-- in order: [{ "label": "Early bird", "price_inr": 900, "seats": 10, "until": "2027-01-05" }, …]
--   seats = the first N spots in total, until = the tier's last day (Bengaluru). Either, both, or neither (imports).
-- Bookings charge the first tier that still holds (lib/bookings.ts); the DNA and Rtribe imports fill tiers in.
alter table workshops add column if not exists price_tiers jsonb;

alter table workshops drop constraint if exists workshops_price_tiers_array;
alter table workshops add constraint workshops_price_tiers_array
  check (price_tiers is null or (jsonb_typeof(price_tiers) = 'array' and jsonb_array_length(price_tiers) <= 4));
