-- Convenience fee paid by the dancer on top of the workshop price (covers payment-gateway charges).
-- amount_inr stays the workshop price (the studio's side); the dancer is charged amount_inr + fee_inr.
alter table public.bookings add column if not exists fee_inr int not null default 0 check (fee_inr >= 0);
