-- Artist dashboard charts (after Phase 1). Registrations over time and weekly earnings need booking dates, which
-- artists can't read from bookings. This returns daily totals per workshop instead: no names, no single bookings,
-- and only for workshops linked to the signed-in artist. Safe to run more than once.

-- Per workshop linked to the caller and per Bengaluru day (the payment time, or the booking time when missing):
-- money from bookings paid online, money to collect at the studio (test bookings), and how many confirmed bookings.
create or replace function public.artist_booking_days()
returns table (workshop_id uuid, day date, paid_inr bigint, at_studio_inr bigint, bookings int)
language sql stable security definer set search_path = public as $$
  select b.workshop_id,
         (coalesce(b.paid_at, b.created_at) at time zone 'Asia/Kolkata')::date,
         coalesce(sum(b.amount_inr) filter (where b.status = 'paid'), 0)::bigint,
         coalesce(sum(b.amount_inr) filter (where b.status = 'test'), 0)::bigint,
         count(*)::int
  from bookings b
  join workshops w on w.id = b.workshop_id
  where w.choreographer_id = public.my_artist_id() and public.my_artist_id() is not null
    and b.status in ('paid', 'test')
  group by 1, 2
  order by 2;
$$;
revoke execute on function public.artist_booking_days() from public, anon;
grant execute on function public.artist_booking_days() to authenticated;
