-- Check-in closes when the workshop ends (start + length): a ticket for a workshop that's over can't be checked in or
-- undone any more ('too_late'). Opening is unchanged (4 hours before the start, 0018). Same function and return shape
-- as 0018, so the dashboard, the scanner, ticket pages and the API all follow it. Safe to run more than once.

create or replace function public.check_in_ticket(p_code text, p_undo boolean default false)
returns table (status text, booking_id uuid, name text, workshop_id uuid, checked_in_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  b public.bookings;
  me public.profiles;
  starts timestamptz;
  mins int;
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
  select w.starts_at, w.duration_minutes into starts, mins from workshops w where w.id = b.workshop_id;
  -- Over: no check-in or undo after the workshop ends.
  if starts is not null and now() >= starts + make_interval(mins => coalesce(mins, 0)) then
    return query select 'too_late'::text, b.id, b.name, b.workshop_id, b.checked_in_at; return;
  end if;
  if p_undo then
    update bookings set checked_in_at = null, checked_in_by = null where id = b.id;
    return query select 'ok'::text, b.id, b.name, b.workshop_id, null::timestamptz; return;
  end if;
  if b.checked_in_at is not null then
    return query select 'already_checked_in'::text, b.id, b.name, b.workshop_id, b.checked_in_at; return;
  end if;
  if starts is not null and now() < starts - interval '4 hours' then
    return query select 'too_early'::text, b.id, b.name, b.workshop_id, null::timestamptz; return;
  end if;
  update bookings set checked_in_at = now(), checked_in_by = auth.uid() where id = b.id returning * into b;
  return query select 'ok'::text, b.id, b.name, b.workshop_id, b.checked_in_at;
end $$;
revoke execute on function public.check_in_ticket(text, boolean) from public, anon;
grant execute on function public.check_in_ticket(text, boolean) to authenticated;
