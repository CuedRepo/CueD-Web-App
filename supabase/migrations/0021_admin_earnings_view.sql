-- admin_earnings: one row per workshop with its artist/studio earnings split, the same sums the studio dashboard
-- works out on the fly (lib/earnings.ts). For the site admin in the Supabase dashboard (Table Editor / SQL editor).
-- Read-only; nothing is stored, so it is always up to date. Safe to run more than once.
--
-- Money: the workshop price after coupons (bookings.amount_inr), never the dancer's convenience fee.
--   paid_online_inr            confirmed bookings paid online (status paid)
--   pay_at_studio_inr          confirmed test bookings: no money taken online, the studio collects at the door
--   outside_cued_estimate_inr  spots the studio filled by hand (seats_filled minus cueD bookings) x price,
--                              on paid, non-sample workshops
-- Split: the workshop's own artist share, else the studio default, else 70%. The artist's share is rounded per
-- workshop and the studio gets the rest, so artist_inr + studio_inr = total_inr (same as the dashboard).
--
-- Admin only: not readable by anon or authenticated (site visitors, dancers, studios). The Supabase dashboard
-- reads it as the database owner, and server code can read it with the service role.

drop view if exists public.admin_earnings;

create view public.admin_earnings with (security_invoker = true) as
with per_workshop as (
  select
    w.id as workshop_id,
    w.studio_id,
    st.name as studio,
    w.choreographer_name as artist,
    w.title,
    w.starts_at,
    w.status as workshop_status,
    w.is_sample,
    w.price_inr,
    w.capacity,
    w.seats_filled,
    coalesce(ws.artist_share_percent, ss.artist_share_percent, 70) as artist_share_percent,
    (ws.artist_share_percent is not null) as own_split,
    coalesce(sum(b.amount_inr) filter (where b.status = 'paid'), 0)::bigint as paid_online_inr,
    coalesce(sum(b.amount_inr) filter (where b.status = 'test'), 0)::bigint as pay_at_studio_inr,
    count(b.id) filter (where b.status = 'paid')::int as paid_bookings,
    count(b.id) filter (where b.status = 'test')::int as pay_at_studio_bookings,
    count(b.id)::int as cued_bookings
  from public.workshops w
  join public.studios st on st.id = w.studio_id
  left join public.studio_settings ss on ss.studio_id = w.studio_id
  left join public.workshop_splits ws on ws.workshop_id = w.id
  left join public.bookings b on b.workshop_id = w.id and b.status in ('paid', 'test')
  group by w.id, st.name, ss.artist_share_percent, ws.artist_share_percent
),
with_outside as (
  select
    p.*,
    case when not p.is_sample and coalesce(p.price_inr, 0) > 0
         then greatest(p.seats_filled - p.cued_bookings, 0) else 0 end as outside_cued_spots,
    case when not p.is_sample and coalesce(p.price_inr, 0) > 0
         then (greatest(p.seats_filled - p.cued_bookings, 0) * p.price_inr)::bigint else 0 end as outside_cued_estimate_inr
  from per_workshop p
),
totals as (
  select
    o.*,
    (o.paid_online_inr + o.pay_at_studio_inr + o.outside_cued_estimate_inr) as total_inr
  from with_outside o
)
select
  t.studio,
  t.artist,
  t.title,
  t.starts_at,
  t.workshop_status,
  t.is_sample,
  t.price_inr,
  t.seats_filled,
  t.capacity,
  t.artist_share_percent,
  100 - t.artist_share_percent as studio_share_percent,
  t.own_split,
  t.paid_bookings,
  t.pay_at_studio_bookings,
  t.outside_cued_spots,
  t.paid_online_inr,
  t.pay_at_studio_inr,
  t.outside_cued_estimate_inr,
  t.total_inr,
  round(t.total_inr * t.artist_share_percent / 100.0)::bigint as artist_inr,
  (t.total_inr - round(t.total_inr * t.artist_share_percent / 100.0))::bigint as studio_inr,
  t.workshop_id,
  t.studio_id
from totals t
order by t.studio, t.starts_at;

comment on view public.admin_earnings is
  'Per-workshop artist/studio earnings split (admin only). Same sums as the studio dashboard; see migration 0021.';

-- Admin only. Supabase grants new objects in public to anon/authenticated by default, so take that back.
revoke all on public.admin_earnings from public, anon, authenticated;
grant select on public.admin_earnings to service_role;

-- Totals per studio, handy for a quick look:
--   select studio, sum(total_inr) as total_inr, sum(artist_inr) as artist_inr, sum(studio_inr) as studio_inr
--   from public.admin_earnings group by studio order by total_inr desc;
