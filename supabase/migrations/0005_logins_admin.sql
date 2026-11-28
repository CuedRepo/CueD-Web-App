-- Studio password logins, booking source (web / android / ios) and the site-admin overview.

-- The email of the auth account a studio signs in with. Username on the sign-in page is the studio name;
-- the server looks this up with the service role, so it is never readable by the public.
alter table public.studios add column if not exists login_email text unique;
-- (Public select on studios is column-scoped since 0003, so login_email stays hidden.)

-- Which app a booking came from.
alter table public.bookings add column if not exists source text not null default 'web'
  check (source in ('web', 'android', 'ios'));
create index if not exists bookings_created_idx on public.bookings (created_at desc);

-- Which app a dancer signed up from (set by the API on first sign-in).
alter table public.profiles add column if not exists signup_source text
  check (signup_source in ('web', 'android', 'ios'));
