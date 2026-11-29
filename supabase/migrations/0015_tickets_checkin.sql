-- QR tickets and door check-in. Every booking gets an unguessable ticket code; studio staff check
-- dancers in by scanning it (which opens /t/{code}) or from the dashboard list. Safe to run more than once.

-- 10 characters from an alphabet without 0/O/1/I (32 symbols, 50 random bits).
-- Randomness comes from gen_random_uuid() (a strong random source built into Postgres 13+), so this
-- doesn't depend on which schema pgcrypto lives in. Bytes 6 and 8 carry the UUID version/variant
-- bits, so they're skipped.
create or replace function public.gen_ticket_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  idx int[] := array[0, 1, 2, 3, 4, 5, 7, 9, 10, 11];
  i int;
  code text;
begin
  loop
    b := uuid_send(gen_random_uuid());
    code := '';
    foreach i in array idx loop
      code := code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from bookings where ticket_code = code);
  end loop;
  return code;
end $$;

alter table public.bookings
  add column if not exists ticket_code text,
  add column if not exists checked_in_at timestamptz,
  add column if not exists checked_in_by uuid references auth.users(id) on delete set null;

-- Backfill existing bookings, then make every new booking get a code automatically.
update public.bookings set ticket_code = public.gen_ticket_code() where ticket_code is null;
alter table public.bookings alter column ticket_code set default public.gen_ticket_code();
alter table public.bookings alter column ticket_code set not null;
create unique index if not exists bookings_ticket_code_key on public.bookings (ticket_code);
create index if not exists bookings_workshop_idx on public.bookings (workshop_id);

-- Check a dancer in (or undo). Only the booking's own studio, or the site admin, can do this.
-- Returns one row; status is ok | already_checked_in | not_your_studio | not_confirmed | not_found.
-- Other studios learn nothing about the booking beyond "not your studio".
drop function if exists public.check_in_ticket(text, boolean);
create function public.check_in_ticket(p_code text, p_undo boolean default false)
returns table (status text, booking_id uuid, name text, workshop_id uuid, checked_in_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  b public.bookings;
  me public.profiles;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or (me.role <> 'admin' and not (me.role = 'studio' and me.studio_id is not null)) then
    return query select 'not_your_studio'::text, null::uuid, null::text, null::uuid, null::timestamptz; return;
  end if;
  select * into b from bookings where ticket_code = upper(trim(p_code)) for update;
  if b.id is null then
    return query select 'not_found'::text, null::uuid, null::text, null::uuid, null::timestamptz; return;
  end if;
  if me.role <> 'admin' and me.studio_id is distinct from b.studio_id then
    return query select 'not_your_studio'::text, null::uuid, null::text, null::uuid, null::timestamptz; return;
  end if;
  if b.status not in ('paid', 'test') then
    return query select 'not_confirmed'::text, b.id, b.name, b.workshop_id, null::timestamptz; return;
  end if;
  if p_undo then
    update bookings set checked_in_at = null, checked_in_by = null where id = b.id;
    return query select 'ok'::text, b.id, b.name, b.workshop_id, null::timestamptz; return;
  end if;
  if b.checked_in_at is not null then
    return query select 'already_checked_in'::text, b.id, b.name, b.workshop_id, b.checked_in_at; return;
  end if;
  update bookings set checked_in_at = now(), checked_in_by = auth.uid() where id = b.id returning * into b;
  return query select 'ok'::text, b.id, b.name, b.workshop_id, b.checked_in_at;
end $$;
revoke execute on function public.check_in_ticket(text, boolean) from public, anon;
grant execute on function public.check_in_ticket(text, boolean) to authenticated;

-- The attendee list (name, phone, age, ticket code, status, check-in time) comes straight from
-- public.bookings: its existing row-level security already limits a studio to its own bookings
-- and lets the admin read all, so no extra view is needed.
