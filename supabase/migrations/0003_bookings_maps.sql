-- In-site bookings with payment, studio payout accounts, and studio locations.

alter table public.studios
  add column address text,
  add column lat double precision,
  add column lng double precision,
  add column notify_email text,          -- where new-booking emails go
  add column payout_account_id text;     -- Razorpay Route linked account (acc_…), set by an admin

create type public.booking_status as enum ('pending', 'paid', 'test', 'failed');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops(id) on delete cascade,
  studio_id uuid not null references public.studios(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  phone text not null check (length(phone) between 6 and 20),
  email text not null check (position('@' in email) > 1),
  amount_inr int not null check (amount_inr >= 0),
  status public.booking_status not null default 'pending',
  provider_order_id text unique,
  provider_payment_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index bookings_studio_idx on public.bookings (studio_id, created_at desc);

alter table public.bookings enable row level security;
-- Bookings are written only by the server (service role). Studios read their own; admins read all.
create policy "studio members read their bookings" on public.bookings for select
  using (
    public.is_admin()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = bookings.studio_id)
  );

-- Marks a booking paid (or test-paid) once, and takes a seat. Returns the booking id, or null if it was already settled.
create function public.settle_booking(p_booking uuid, p_status public.booking_status, p_payment text)
returns uuid language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  update bookings set status = p_status, provider_payment_id = p_payment, paid_at = now()
  where id = p_booking and status = 'pending'
  returning * into b;
  if b.id is null then return null; end if;
  update workshops set seats_filled = seats_filled + 1 where id = b.workshop_id;
  return b.id;
end $$;
revoke execute on function public.settle_booking(uuid, public.booking_status, text) from public, anon, authenticated;

-- Studios edit their own public details (not the payout account, which an admin sets).
create function public.update_my_studio(p_area text, p_address text, p_lat double precision, p_lng double precision, p_notify_email text, p_instagram text)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select studio_id into sid from profiles where id = auth.uid() and role = 'studio';
  if sid is null then raise exception 'not a studio account'; end if;
  update studios set area = p_area, address = p_address, lat = p_lat, lng = p_lng, notify_email = p_notify_email, instagram = p_instagram where id = sid;
end $$;
grant execute on function public.update_my_studio(text, text, double precision, double precision, text, text) to authenticated;

-- Keep the booking email and payout account private: public roles may read only the public columns.
revoke select on public.studios from anon, authenticated;
grant select (id, slug, name, city_id, area, instagram, website, description, created_at, address, lat, lng) on public.studios to anon, authenticated;

create function public.my_studio_private() returns table (notify_email text, payout_account_id text)
language sql stable security definer set search_path = public as $$
  select s.notify_email, s.payout_account_id from studios s
  join profiles p on p.studio_id = s.id
  where p.id = auth.uid() and p.role = 'studio';
$$;
grant execute on function public.my_studio_private() to authenticated;

-- Dancer's age, and which payment provider handled the booking.
alter table public.bookings
  add column age int check (age between 5 and 100),
  add column provider text check (provider in ('razorpay', 'cashfree'));
comment on column public.studios.payout_account_id is 'Razorpay Route linked account (acc_…) or Cashfree Easy Split vendor id, matching PAYMENT_PROVIDER';
