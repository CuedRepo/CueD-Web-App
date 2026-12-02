-- Venues and workshop requests (Phase 1, part D). From a free time on the Venues page, an approved artist asks a
-- studio to run a workshop with them then. The studio accepts (by saving the workshop) or declines with a reason.
-- Nothing is booked or paid for a hall. Private: never readable by anon. Safe to run more than once.
-- "expired" isn't stored by a job: a pending request whose start has passed counts as expired wherever it's read.

create table if not exists public.artist_requests (
  id uuid primary key default gen_random_uuid(),
  choreographer_id uuid not null references public.choreographers(id) on delete cascade,
  studio_id uuid not null references public.studios(id) on delete cascade,
  hall_id uuid not null references public.studio_halls(id) on delete cascade,
  starts_at timestamptz not null,
  duration_minutes int not null,
  song text,
  suggested_price_inr int,
  max_slots int,
  note text,
  status text not null default 'pending',
  studio_reply text,
  workshop_id uuid references public.workshops(id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  responded_by uuid references auth.users(id) on delete set null
);
alter table public.artist_requests drop constraint if exists artist_requests_status_check;
alter table public.artist_requests add constraint artist_requests_status_check check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'expired'));
alter table public.artist_requests drop constraint if exists artist_requests_fields;
alter table public.artist_requests add constraint artist_requests_fields check (
  duration_minutes between 60 and 360 and duration_minutes % 30 = 0
  and (song is null or length(song) <= 160)
  and (suggested_price_inr is null or suggested_price_inr >= 0)
  and (max_slots is null or max_slots between 1 and 500)
  and (note is null or length(note) <= 500)
  and (studio_reply is null or length(studio_reply) <= 300));
create index if not exists artist_requests_artist_idx on public.artist_requests (choreographer_id, status, starts_at);
create index if not exists artist_requests_studio_idx on public.artist_requests (studio_id, status, starts_at);
create index if not exists artist_requests_hall_idx on public.artist_requests (hall_id, starts_at);

-- The hall must belong to the request's studio.
create or replace function public.artist_requests_hall_belongs()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from studio_halls where id = new.hall_id and studio_id = new.studio_id) then
    raise exception 'request_hall: that hall isn''t one of this studio''s halls';
  end if;
  return new;
end $$;
revoke execute on function public.artist_requests_hall_belongs() from public, anon, authenticated;
drop trigger if exists artist_requests_hall_belongs on public.artist_requests;
create trigger artist_requests_hall_belongs before insert or update of hall_id, studio_id on public.artist_requests
  for each row execute function public.artist_requests_hall_belongs();

-- Read: the artist their own, the studio the ones sent to it, the admin all. Every change goes through the
-- functions below (no insert/update/delete grants).
alter table public.artist_requests enable row level security;
drop policy if exists "requests visible to the artist, the studio and admin" on public.artist_requests;
create policy "requests visible to the artist, the studio and admin" on public.artist_requests for select
  using (public.is_admin() or choreographer_id = public.my_artist_id() or studio_id = public.my_studio_id());
revoke all on public.artist_requests from anon, authenticated;
grant select on public.artist_requests to authenticated;
grant all on public.artist_requests to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Busy times (0024) now include pending requests that haven't started and accepted ones not yet turned into a
-- workshop (once they are, the workshop itself is busy).
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.hall_busy(hall_ids uuid[], from_ts timestamptz, to_ts timestamptz)
returns table (hall_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_see_halls() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.hall_id, b.starts_at, b.ends_at
    from hall_blocks b
    where b.hall_id = any (hall_ids) and b.starts_at < to_ts and b.ends_at > from_ts
  union all
    select h.id, w.starts_at, w.starts_at + make_interval(mins => w.duration_minutes)
    from studio_halls h
    join workshops w on w.studio_id = h.studio_id and (w.hall_id = h.id or w.hall_id is null)
    where h.id = any (hall_ids) and w.status <> 'rejected'
      and w.starts_at < to_ts and w.starts_at + make_interval(mins => w.duration_minutes) > from_ts
  union all
    select r.hall_id, r.starts_at, r.starts_at + make_interval(mins => r.duration_minutes)
    from artist_requests r
    where r.hall_id = any (hall_ids)
      and ((r.status = 'pending' and r.starts_at > now()) or (r.status = 'accepted' and r.workshop_id is null))
      and r.starts_at < to_ts and r.starts_at + make_interval(mins => r.duration_minutes) > from_ts;
end $$;
revoke execute on function public.hall_busy(uuid[], timestamptz, timestamptz) from public, anon;
grant execute on function public.hall_busy(uuid[], timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Sending a request: the only way in. Same rules as freeWindows (lib/venues.ts) and validateRequest (lib/requests.ts):
-- approved artist; active hall; in the future; 30-minute steps; fully inside one of that day's open ranges; not
-- overlapping anything busy; at most 5 pending requests per artist and 2 per artist per studio; no identical one.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.send_artist_request(
  p_hall uuid, p_starts_at timestamptz, p_duration int, p_song text, p_price int, p_max_slots int, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  aid uuid := public.my_artist_id();
  h studio_halls;
  loc timestamp;
  wd int;
  start_min int;
  end_min int;
  new_id uuid;
begin
  if aid is null then raise exception 'not_an_artist: only approved artists can send requests' using errcode = '42501'; end if;
  -- One request at a time per hall, so two artists can't both take the same free time.
  select * into h from studio_halls where id = p_hall for update;
  if h.id is null or not h.active then raise exception 'hall_unavailable: that hall isn''t taking requests'; end if;
  if p_starts_at <= now() then raise exception 'request_past: pick a time in the future'; end if;
  if p_duration is null or p_duration < 60 or p_duration > 360 or p_duration % 30 <> 0 then
    raise exception 'request_duration: 1 to 6 hours, in 30-minute steps';
  end if;
  loc := p_starts_at at time zone 'Asia/Kolkata';
  if extract(second from loc) <> 0 or extract(minute from loc)::int % 30 <> 0 then
    raise exception 'request_step: start on the hour or half past';
  end if;
  wd := extract(isodow from loc)::int - 1;                     -- Monday = 0, as hall_hours
  start_min := extract(hour from loc)::int * 60 + extract(minute from loc)::int;
  end_min := start_min + p_duration;
  if not exists (select 1 from hall_hours hh where hh.hall_id = h.id and hh.weekday = wd
                 and extract(epoch from hh.opens) / 60 <= start_min and extract(epoch from hh.closes) / 60 >= end_min) then
    raise exception 'request_hours: that time isn''t inside the hall''s open hours';
  end if;
  if exists (select 1 from public.hall_busy(array[h.id], p_starts_at, p_starts_at + make_interval(mins => p_duration))) then
    raise exception 'request_busy: the hall isn''t free then any more';
  end if;
  if (select count(*) from artist_requests where choreographer_id = aid and status = 'pending' and starts_at > now()) >= 5 then
    raise exception 'request_limit: you can have up to 5 requests waiting at a time';
  end if;
  if (select count(*) from artist_requests where choreographer_id = aid and studio_id = h.studio_id and status = 'pending' and starts_at > now()) >= 2 then
    raise exception 'request_studio_limit: you can have up to 2 requests waiting with one studio';
  end if;
  insert into artist_requests (choreographer_id, studio_id, hall_id, starts_at, duration_minutes, song, suggested_price_inr, max_slots, note)
  values (aid, h.studio_id, h.id, p_starts_at, p_duration, nullif(trim(coalesce(p_song, '')), ''), p_price, p_max_slots, nullif(trim(coalesce(p_note, '')), ''))
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.send_artist_request(uuid, timestamptz, int, text, int, int, text) from public, anon;
grant execute on function public.send_artist_request(uuid, timestamptz, int, text, int, int, text) to authenticated;

-- The artist withdraws a pending request.
create or replace function public.withdraw_artist_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update artist_requests set status = 'withdrawn', responded_at = now()
    where id = p_request and choreographer_id = public.my_artist_id() and status = 'pending' and starts_at > now();
  if not found then raise exception 'request_not_pending: that request can''t be withdrawn'; end if;
end $$;
revoke execute on function public.withdraw_artist_request(uuid) from public, anon;
grant execute on function public.withdraw_artist_request(uuid) to authenticated;

-- The studio (or admin) declines a pending request with a short reason the artist sees.
create or replace function public.decline_artist_request(p_request uuid, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_reply, ''))) not between 1 and 300 then raise exception 'reply_required: add a short reason'; end if;
  update artist_requests set status = 'declined', studio_reply = trim(p_reply), responded_at = now(), responded_by = auth.uid()
    where id = p_request and status = 'pending' and starts_at > now()
      and (studio_id = public.my_studio_id() or public.is_admin());
  if not found then raise exception 'request_not_pending: that request isn''t waiting for an answer any more'; end if;
end $$;
revoke execute on function public.decline_artist_request(uuid, text) from public, anon;
grant execute on function public.decline_artist_request(uuid, text) to authenticated;

-- The studio accepts by saving the workshop: links it and marks the request accepted (same studio, still pending).
create or replace function public.accept_artist_request(p_request uuid, p_workshop uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r artist_requests;
begin
  select * into r from artist_requests where id = p_request for update;
  if r.id is null or not (r.studio_id = public.my_studio_id() or public.is_admin()) then
    raise exception 'request_missing: that request isn''t one of yours' using errcode = '42501';
  end if;
  if r.status <> 'pending' or r.starts_at <= now() then raise exception 'request_not_pending: that request isn''t waiting for an answer any more'; end if;
  if not exists (select 1 from workshops where id = p_workshop and studio_id = r.studio_id) then
    raise exception 'request_workshop: that workshop isn''t this studio''s';
  end if;
  update artist_requests set status = 'accepted', workshop_id = p_workshop, responded_at = now(), responded_by = auth.uid() where id = r.id;
end $$;
revoke execute on function public.accept_artist_request(uuid, uuid) from public, anon;
grant execute on function public.accept_artist_request(uuid, uuid) to authenticated;
