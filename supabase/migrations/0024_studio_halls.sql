-- Studio halls with weekly open hours and blocked dates (Phase 1, part B). Studios list the halls they rent out,
-- when each is open, and when it isn't (holidays, private classes, maintenance). Approved artists will see the free
-- times on a Venues page (part D); nobody books or pays for a hall in Phase 1.
--
-- Private: none of these tables is readable by anon. Halls and hours: any studio login, approved artist or the admin.
-- Blocks (with their private reason): only the owning studio and the admin; artists only ever see "busy" through
-- hall_busy() below. Writes: only the owning studio or the admin. Safe to run more than once.

-- ---------------------------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------------------------
-- Who may look at halls and their hours: the admin, any studio login, or an approved artist (part C adds the
-- artist sign-in; the rule is here already so nothing changes then).
create or replace function public.can_see_halls() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_studio()
    or (auth.uid() is not null and exists (select 1 from choreographers where user_id = auth.uid() and status = 'approved'));
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Halls
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.studio_halls (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  name text not null,
  capacity_people int,
  size_sqft int,
  floor text,                                   -- short text, e.g. "Wooden sprung floor"
  facilities text[] not null default '{}',      -- keys from lib/facilities.ts
  photo_url text,                               -- an upload in this studio's folder of workshop-media
  notes text,                                   -- e.g. "Mirrors on two walls, speaker provided"
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.studio_halls drop constraint if exists studio_halls_name_len;
alter table public.studio_halls add constraint studio_halls_name_len check (length(trim(name)) between 1 and 60);
alter table public.studio_halls drop constraint if exists studio_halls_capacity_range;
alter table public.studio_halls add constraint studio_halls_capacity_range check (capacity_people is null or capacity_people between 1 and 500);
alter table public.studio_halls drop constraint if exists studio_halls_size_range;
alter table public.studio_halls add constraint studio_halls_size_range check (size_sqft is null or size_sqft between 1 and 100000);
alter table public.studio_halls drop constraint if exists studio_halls_floor_len;
alter table public.studio_halls add constraint studio_halls_floor_len check (floor is null or length(floor) <= 60);
alter table public.studio_halls drop constraint if exists studio_halls_notes_len;
alter table public.studio_halls add constraint studio_halls_notes_len check (notes is null or length(notes) <= 300);
alter table public.studio_halls drop constraint if exists studio_halls_photo_len;
alter table public.studio_halls add constraint studio_halls_photo_len check (photo_url is null or length(photo_url) <= 500);
create unique index if not exists studio_halls_name_key on public.studio_halls (studio_id, lower(trim(name)));
create index if not exists studio_halls_studio_idx on public.studio_halls (studio_id, sort);

-- At most 10 halls per studio, and a photo must be one of this studio's own uploads (same rule as gallery photos, 0022).
create or replace function public.studio_halls_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  new.name := trim(new.name);
  if new.photo_url is not null and new.photo_url !~ ('^https://[^/]+/storage/v1/object/public/workshop-media/' || new.studio_id::text ||
       '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$') then
    raise exception 'hall_photo_url: the photo must be an upload in this studio''s folder';
  end if;
  if tg_op = 'INSERT' or new.studio_id is distinct from old.studio_id then
    perform 1 from studios where id = new.studio_id for update;   -- two adds at once can't both be hall 11
    select count(*) into n from studio_halls where studio_id = new.studio_id;
    if n >= 10 then raise exception 'hall_limit: a studio can have up to 10 halls'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.studio_halls_rules() from public, anon, authenticated;
drop trigger if exists studio_halls_rules on public.studio_halls;
create trigger studio_halls_rules before insert or update on public.studio_halls
  for each row execute function public.studio_halls_rules();

-- True when the signed-in user is the admin or the login of the studio that owns this hall.
create or replace function public.owns_hall(p_hall uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from studio_halls h where h.id = p_hall and h.studio_id = public.my_studio_id());
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Weekly hours: weekday 0 = Monday ... 6 = Sunday (as weekStart in lib/format.ts), local Bengaluru times.
-- Several ranges a day are fine; they must not overlap (touching is fine). 30-minute steps; closes may be 24:00.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.hall_hours (
  id uuid primary key default gen_random_uuid(),
  hall_id uuid not null references public.studio_halls(id) on delete cascade,
  weekday smallint not null,
  opens time not null,
  closes time not null
);
alter table public.hall_hours drop constraint if exists hall_hours_weekday_range;
alter table public.hall_hours add constraint hall_hours_weekday_range check (weekday between 0 and 6);
alter table public.hall_hours drop constraint if exists hall_hours_order;
alter table public.hall_hours add constraint hall_hours_order check (closes > opens);
alter table public.hall_hours drop constraint if exists hall_hours_half_hours;
alter table public.hall_hours add constraint hall_hours_half_hours check (
  extract(minute from opens) in (0, 30) and extract(second from opens) = 0 and
  extract(minute from closes) in (0, 30) and extract(second from closes) = 0);
create index if not exists hall_hours_hall_idx on public.hall_hours (hall_id, weekday, opens);

create or replace function public.hall_hours_no_overlap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from hall_hours h
             where h.hall_id = new.hall_id and h.weekday = new.weekday and h.id <> new.id
               and h.opens < new.closes and h.closes > new.opens) then
    raise exception 'hall_hours_overlap: two open ranges on the same day overlap';
  end if;
  return new;
end $$;
revoke execute on function public.hall_hours_no_overlap() from public, anon, authenticated;
drop trigger if exists hall_hours_no_overlap on public.hall_hours;
create trigger hall_hours_no_overlap before insert or update on public.hall_hours
  for each row execute function public.hall_hours_no_overlap();

-- Replace a hall's whole week in one go (the hours editor and PUT /studio/halls/{id}/hours).
-- p_hours: [{ "weekday": 5, "opens": "10:00", "closes": "20:00" }, ...]; an empty array closes every day.
create or replace function public.set_hall_hours(p_hall uuid, p_hours jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.owns_hall(p_hall) then raise exception 'not your hall' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_hours, '[]'::jsonb)) <> 'array' then raise exception 'hours must be a list'; end if;
  perform 1 from studio_halls where id = p_hall for update;
  delete from hall_hours where hall_id = p_hall;
  insert into hall_hours (hall_id, weekday, opens, closes)
  select p_hall, (r ->> 'weekday')::smallint, (r ->> 'opens')::time, (r ->> 'closes')::time
  from jsonb_array_elements(coalesce(p_hours, '[]'::jsonb)) r
  order by 2, 3;
end $$;
revoke execute on function public.set_hall_hours(uuid, jsonb) from public, anon;
grant execute on function public.set_hall_hours(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Blocked times: holidays, private classes, maintenance. A whole-day block is midnight to midnight, Bengaluru time.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.hall_blocks (
  id uuid primary key default gen_random_uuid(),
  hall_id uuid not null references public.studio_halls(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,                                   -- private to the studio and the admin
  created_at timestamptz not null default now()
);
alter table public.hall_blocks drop constraint if exists hall_blocks_order;
alter table public.hall_blocks add constraint hall_blocks_order check (ends_at > starts_at);
alter table public.hall_blocks drop constraint if exists hall_blocks_reason_len;
alter table public.hall_blocks add constraint hall_blocks_reason_len check (reason is null or length(reason) <= 120);
create index if not exists hall_blocks_hall_idx on public.hall_blocks (hall_id, starts_at);

-- ---------------------------------------------------------------------------------------------------------------
-- Workshops can name the hall they're in (optional). The hall must belong to the workshop's studio.
-- ---------------------------------------------------------------------------------------------------------------
alter table public.workshops add column if not exists hall_id uuid references public.studio_halls(id) on delete set null;
create index if not exists workshops_hall_idx on public.workshops (hall_id, starts_at) where hall_id is not null;

create or replace function public.workshops_hall_belongs()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.hall_id is not null and not exists (select 1 from studio_halls where id = new.hall_id and studio_id = new.studio_id) then
    raise exception 'workshop_hall: that hall isn''t one of this studio''s halls';
  end if;
  return new;
end $$;
revoke execute on function public.workshops_hall_belongs() from public, anon, authenticated;
drop trigger if exists workshops_hall_belongs on public.workshops;
create trigger workshops_hall_belongs before insert or update of hall_id, studio_id on public.workshops
  for each row execute function public.workshops_hall_belongs();

-- ---------------------------------------------------------------------------------------------------------------
-- Row security and grants
-- ---------------------------------------------------------------------------------------------------------------
alter table public.studio_halls enable row level security;
alter table public.hall_hours enable row level security;
alter table public.hall_blocks enable row level security;

drop policy if exists "halls visible to studios, artists and admin" on public.studio_halls;
create policy "halls visible to studios, artists and admin" on public.studio_halls for select using (public.can_see_halls());
drop policy if exists "studios manage their halls" on public.studio_halls;
create policy "studios manage their halls" on public.studio_halls for all
  using (public.is_admin() or studio_id = public.my_studio_id())
  with check (public.is_admin() or studio_id = public.my_studio_id());

drop policy if exists "hall hours visible to studios, artists and admin" on public.hall_hours;
create policy "hall hours visible to studios, artists and admin" on public.hall_hours for select using (public.can_see_halls());
drop policy if exists "studios manage their hall hours" on public.hall_hours;
create policy "studios manage their hall hours" on public.hall_hours for all
  using (public.owns_hall(hall_id)) with check (public.owns_hall(hall_id));

drop policy if exists "studios see and manage their hall blocks" on public.hall_blocks;
create policy "studios see and manage their hall blocks" on public.hall_blocks for all
  using (public.owns_hall(hall_id)) with check (public.owns_hall(hall_id));

-- Never public. (0009 granted every table to anon.)
revoke all on public.studio_halls, public.hall_hours, public.hall_blocks from anon;
grant select, insert, update, delete on public.studio_halls, public.hall_hours, public.hall_blocks to authenticated;
grant all on public.studio_halls, public.hall_hours, public.hall_blocks to service_role;

revoke execute on function public.can_see_halls() from public, anon;
revoke execute on function public.owns_hall(uuid) from public, anon;
grant execute on function public.can_see_halls(), public.owns_hall(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Busy times of halls between two instants: only (hall_id, starts_at, ends_at), never workshop titles or block
-- reasons. Busy = blocks, workshops in that hall, and workshops at the studio with no hall (busy for every hall of
-- that studio: the safe default, since we don't know which hall they use). Hidden (rejected) workshops don't count.
-- Part D adds pending and accepted artist requests. Callable by studios, approved artists and the admin.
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
      and w.starts_at < to_ts and w.starts_at + make_interval(mins => w.duration_minutes) > from_ts;
end $$;
revoke execute on function public.hall_busy(uuid[], timestamptz, timestamptz) from public, anon;
grant execute on function public.hall_busy(uuid[], timestamptz, timestamptz) to authenticated, service_role;
