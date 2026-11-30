-- QA fixes (30 Nov 2026). Safe to run more than once.
--
-- 1. Check-in opens 4 hours before the workshop starts (was: any time, even weeks early).
--    Undo still works any time. New status: too_early. Keep CHECK_IN_OPENS_HOURS in lib/tickets.ts in step.
-- 2. "Interested" taps go through the website/API only (the server key), and each network (a hashed IP,
--    never the IP itself) can add at most 10 hearts per workshop per hour, so a script can't pump the count.

-- 1. Check-in window ------------------------------------------------------------------------------------
drop function if exists public.check_in_ticket(text, boolean);
create function public.check_in_ticket(p_code text, p_undo boolean default false)
returns table (status text, booking_id uuid, name text, workshop_id uuid, checked_in_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  b public.bookings;
  me public.profiles;
  starts timestamptz;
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
  select w.starts_at into starts from workshops w where w.id = b.workshop_id;
  if starts is not null and now() < starts - interval '4 hours' then
    return query select 'too_early'::text, b.id, b.name, b.workshop_id, null::timestamptz; return;
  end if;
  update bookings set checked_in_at = now(), checked_in_by = auth.uid() where id = b.id returning * into b;
  return query select 'ok'::text, b.id, b.name, b.workshop_id, b.checked_in_at;
end $$;
revoke execute on function public.check_in_ticket(text, boolean) from public, anon;
grant execute on function public.check_in_ticket(text, boolean) to authenticated;

-- 2. Interest limit -------------------------------------------------------------------------------------
alter table public.interests add column if not exists ip_hash text;
create index if not exists interests_ip_idx on public.interests (workshop_id, ip_hash, created_at);

-- The old two-argument version was open to anyone with the public key, which skipped any limit.
drop function if exists public.toggle_interest(uuid, text);
drop function if exists public.toggle_interest(uuid, text, text);
-- Returns true (now interested), false (heart removed), or null (this network hit the hourly limit).
create function public.toggle_interest(p_workshop uuid, p_client text, p_ip text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from workshops where id = p_workshop and status = 'approved') then
    raise exception 'workshop not found';
  end if;
  delete from interests where workshop_id = p_workshop and client_id = p_client;
  if found then return false; end if;
  if p_ip is not null and (
    select count(*) from interests
    where workshop_id = p_workshop and ip_hash = p_ip and created_at > now() - interval '1 hour'
  ) >= 10 then
    return null;
  end if;
  insert into interests (workshop_id, client_id, ip_hash) values (p_workshop, p_client, p_ip);
  return true;
end $$;
-- Server key only (the API route); browsers and apps call POST /api/v1/workshops/{id}/interest.
revoke execute on function public.toggle_interest(uuid, text, text) from public, anon, authenticated;
grant execute on function public.toggle_interest(uuid, text, text) to service_role;
