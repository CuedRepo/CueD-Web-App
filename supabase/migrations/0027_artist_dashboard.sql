-- Artist dashboard (Phase 1, part E). Artists never read bookings, splits or dancers' details directly; these two
-- functions give them only what their dashboard needs, and only for workshops linked to them.
-- Safe to run more than once.

-- Per workshop linked to the signed-in artist: the artist share that applies (the workshop's own split, else the
-- studio default, else 70%, as 0020/0021) and the confirmed cueD bookings as totals. No names, no single amounts.
create or replace function public.artist_workshop_money()
returns table (workshop_id uuid, artist_share_percent int, paid_inr bigint, at_studio_inr bigint, paid_bookings int, at_studio_bookings int, cued_bookings int)
language sql stable security definer set search_path = public as $$
  select w.id,
         coalesce(ws.artist_share_percent, ss.artist_share_percent, 70),
         coalesce(sum(b.amount_inr) filter (where b.status = 'paid'), 0)::bigint,
         coalesce(sum(b.amount_inr) filter (where b.status = 'test'), 0)::bigint,
         (count(b.id) filter (where b.status = 'paid'))::int,
         (count(b.id) filter (where b.status = 'test'))::int,
         count(b.id)::int
  from workshops w
  left join workshop_splits ws on ws.workshop_id = w.id
  left join studio_settings ss on ss.studio_id = w.studio_id
  left join bookings b on b.workshop_id = w.id and b.status in ('paid', 'test')
  where w.choreographer_id = public.my_artist_id() and public.my_artist_id() is not null
  group by w.id, ws.artist_share_percent, ss.artist_share_percent;
$$;
revoke execute on function public.artist_workshop_money() from public, anon;
grant execute on function public.artist_workshop_money() to authenticated;

-- Who's coming to one of the artist's workshops: names and checked-in ticks only. No phones, emails, ages, amounts
-- or ticket codes. Refuses workshops that aren't linked to the signed-in artist.
create or replace function public.artist_workshop_attendees(p_workshop uuid)
returns table (name text, checked_in boolean)
language plpgsql stable security definer set search_path = public as $$
declare aid uuid := public.my_artist_id();
begin
  if aid is null or not exists (select 1 from workshops where id = p_workshop and choreographer_id = aid) then
    raise exception 'not_your_workshop: that workshop isn''t linked to you' using errcode = '42501';
  end if;
  return query
    select b.name::text, (b.checked_in_at is not null)
    from bookings b
    where b.workshop_id = p_workshop and b.status in ('paid', 'test')
    order by lower(b.name);
end $$;
revoke execute on function public.artist_workshop_attendees(uuid) from public, anon;
grant execute on function public.artist_workshop_attendees(uuid) to authenticated;
