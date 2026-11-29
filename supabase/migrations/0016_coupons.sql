-- Coupon codes that studios create. A studio funds its own coupons (the discount comes out of its share).
-- One coupon per booking. Uses are counted only when a booking is confirmed (inside settle_booking).
-- No cueD-wide coupons yet: TODO, they'd need cueD to fund the discount from its commission.
-- Safe to run more than once.

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  code text not null,
  kind text not null,
  value int not null,
  max_discount_inr int,
  min_order_inr int,
  valid_from timestamptz,
  valid_until timestamptz,
  max_uses int,
  max_uses_per_email int default 1,
  workshop_ids uuid[],                 -- null = all of the studio's workshops
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.coupons drop constraint if exists coupons_code_format;
alter table public.coupons add constraint coupons_code_format check (code ~ '^[A-Z0-9]{3,20}$');
alter table public.coupons drop constraint if exists coupons_kind_check;
alter table public.coupons add constraint coupons_kind_check check (kind in ('percent', 'flat'));
alter table public.coupons drop constraint if exists coupons_value_range;
alter table public.coupons add constraint coupons_value_range check ((kind = 'percent' and value between 1 and 90) or (kind = 'flat' and value > 0));
alter table public.coupons drop constraint if exists coupons_limits_pos;
alter table public.coupons add constraint coupons_limits_pos check (
  (max_discount_inr is null or max_discount_inr > 0) and (min_order_inr is null or min_order_inr >= 0)
  and (max_uses is null or max_uses > 0) and (max_uses_per_email is null or max_uses_per_email > 0)
  and (valid_from is null or valid_until is null or valid_until > valid_from));
create unique index if not exists coupons_studio_code_key on public.coupons (studio_id, code);

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  email text not null,
  discount_inr int not null check (discount_inr >= 0),
  created_at timestamptz not null default now()
);
create index if not exists coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id, lower(email));

-- What each booking was priced at. amount_inr stays the final workshop price (the studio's side).
alter table public.bookings
  add column if not exists list_price_inr int,
  add column if not exists coupon_id uuid references public.coupons(id) on delete set null,
  add column if not exists coupon_discount_inr int not null default 0;

-- Studios manage their own coupons; admins manage all. Dancers never read this table: codes are
-- checked on the server. A coupon that has been used can be paused but not deleted.
alter table public.coupons enable row level security;
drop policy if exists "studios read their coupons" on public.coupons;
create policy "studios read their coupons" on public.coupons for select
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = coupons.studio_id));
drop policy if exists "studios add their coupons" on public.coupons;
create policy "studios add their coupons" on public.coupons for insert
  with check (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = coupons.studio_id));
drop policy if exists "studios change their coupons" on public.coupons;
create policy "studios change their coupons" on public.coupons for update
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = coupons.studio_id))
  with check (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = coupons.studio_id));
drop policy if exists "studios delete unused coupons" on public.coupons;
create policy "studios delete unused coupons" on public.coupons for delete
  using (
    (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = coupons.studio_id))
    and not exists (select 1 from public.coupon_redemptions r where r.coupon_id = coupons.id));

alter table public.coupon_redemptions enable row level security;
drop policy if exists "studios read their redemptions" on public.coupon_redemptions;
create policy "studios read their redemptions" on public.coupon_redemptions for select
  using (public.is_admin() or exists (
    select 1 from public.coupons c join public.profiles p on p.studio_id = c.studio_id
    where c.id = coupon_redemptions.coupon_id and p.id = auth.uid() and p.role = 'studio'));
-- Redemptions are written only by settle_booking (below) or the server.

revoke all on public.coupons, public.coupon_redemptions from anon;
grant select, insert, update, delete on public.coupons to authenticated;
grant select on public.coupon_redemptions to authenticated;
grant all on public.coupons, public.coupon_redemptions to service_role;

-- Settling a booking now also records its coupon use, in the same transaction, so only confirmed
-- bookings count towards a coupon's limits. (Two people racing for a coupon's last use can both
-- get it, because limits are checked when checkout starts; that's accepted.)
create or replace function public.settle_booking(p_booking uuid, p_status public.booking_status, p_payment text)
returns uuid language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  update bookings set status = p_status, provider_payment_id = p_payment, paid_at = now()
  where id = p_booking and status = 'pending'
  returning * into b;
  if b.id is null then return null; end if;
  update workshops set seats_filled = seats_filled + 1 where id = b.workshop_id;
  if b.coupon_id is not null then
    insert into coupon_redemptions (coupon_id, booking_id, email, discount_inr)
    values (b.coupon_id, b.id, lower(b.email), b.coupon_discount_inr)
    on conflict (booking_id) do nothing;
  end if;
  return b.id;
end $$;
revoke execute on function public.settle_booking(uuid, public.booking_status, text) from public, anon, authenticated;
