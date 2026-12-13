-- Regulars (pilot): weekly classes a studio runs, shown on cueD under "Regulars". Dancers join with a name and a
-- phone number and pay the studio directly (UPI QR or bank transfer); the studio confirms the payment by hand.
-- Numbered 0038 because 0036 (workshop alerts) and 0037 (alert grants) are taken. Safe to run more than once.
--
--   regular_classes      one class (title, style, level, prices, batch dates, status)
--   regular_slots        its weekly times: weekday 0 = Monday ... 6 = Sunday, Bengaluru time (as hall_hours, 0024)
--   studio_payment_info  the studio's UPI ID / QR / bank account; private, shown by the server only to a dancer who taps Join
--   regular_enrollments  join requests: requested -> confirmed | rejected (by the studio) or cancelled
--
-- Also: hall_busy() (0024, 0026) now counts regular class times, so artists can't request a hall during a class.

-- ---------------------------------------------------------------------------------------------------------------
-- Classes
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.regular_classes (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  title text not null,
  style text not null,
  level text not null default 'Open level',      -- own text column: workshops dropped levels (0007), batches need them
  age_group text not null default 'adults',
  teacher_id uuid references public.studio_teachers(id) on delete set null,
  teacher_name text,                         -- shown when no teacher_id, or a guest teacher
  hall_id uuid references public.studio_halls(id) on delete set null,
  description text,
  capacity int,                              -- spots per batch; null = not limited
  price_monthly_inr int not null,
  price_dropin_inr int,                      -- null = no drop-ins
  trial_price_inr int,                       -- null = no trial, 0 = free trial
  pack_classes int,                          -- class pack: both set or both null
  pack_price_inr int,
  starts_on date,                            -- batch dates (optional)
  ends_on date,
  status text not null default 'active',     -- active | full (shown, can't join) | paused (hidden)
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.regular_classes drop constraint if exists regular_classes_checks;
alter table public.regular_classes add constraint regular_classes_checks check (
  length(trim(title)) between 1 and 80
  and length(trim(style)) between 1 and 40
  and level in ('Beginner', 'Intermediate', 'Advanced', 'Open level')
  and age_group in ('adults', 'teens', 'kids', 'all')
  and (teacher_name is null or length(teacher_name) <= 80)
  and (description is null or length(description) <= 600)
  and (capacity is null or capacity between 1 and 500)
  and price_monthly_inr between 0 and 100000
  and (price_dropin_inr is null or price_dropin_inr between 0 and 100000)
  and (trial_price_inr is null or trial_price_inr between 0 and 100000)
  and ((pack_classes is null) = (pack_price_inr is null))
  and (pack_classes is null or pack_classes between 2 and 100)
  and (pack_price_inr is null or pack_price_inr between 0 and 500000)
  and (ends_on is null or starts_on is null or ends_on >= starts_on)
  and status in ('active', 'full', 'paused'));
create index if not exists regular_classes_studio_idx on public.regular_classes (studio_id, sort);

-- At most 40 classes per studio; the teacher and the hall must be this studio's own.
create or replace function public.regular_classes_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  new.title := trim(new.title);
  new.style := trim(new.style);
  new.updated_at := now();
  if new.teacher_id is not null and not exists (select 1 from studio_teachers t where t.id = new.teacher_id and t.studio_id = new.studio_id) then
    raise exception 'regular_teacher: pick one of your own teachers';
  end if;
  if new.hall_id is not null and not exists (select 1 from studio_halls h where h.id = new.hall_id and h.studio_id = new.studio_id) then
    raise exception 'regular_hall: pick one of your own halls';
  end if;
  if tg_op = 'INSERT' or new.studio_id is distinct from old.studio_id then
    perform 1 from studios where id = new.studio_id for update;   -- two adds at once can't both be class 41
    select count(*) into n from regular_classes where studio_id = new.studio_id;
    if n >= 40 then raise exception 'regular_limit: a studio can have up to 40 regular classes'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.regular_classes_rules() from public, anon, authenticated;
drop trigger if exists regular_classes_rules on public.regular_classes;
create trigger regular_classes_rules before insert or update on public.regular_classes
  for each row execute function public.regular_classes_rules();

-- True when the signed-in user is the admin or the login of the studio that owns this class.
create or replace function public.owns_regular(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from regular_classes c where c.id = p_class and c.studio_id = public.my_studio_id());
$$;
revoke execute on function public.owns_regular(uuid) from public, anon;
grant execute on function public.owns_regular(uuid) to authenticated, service_role;

alter table public.regular_classes enable row level security;
-- Visitors get a plain rule; the owner checks are for signed-in users only (my_studio_id() isn't open to anon, 0023).
drop policy if exists "regular classes are public unless paused" on public.regular_classes;
create policy "regular classes are public unless paused" on public.regular_classes for select to anon
  using (status <> 'paused');
drop policy if exists "signed-in users see classes, owners also paused ones" on public.regular_classes;
create policy "signed-in users see classes, owners also paused ones" on public.regular_classes for select to authenticated
  using (status <> 'paused' or public.is_admin() or studio_id = public.my_studio_id());
drop policy if exists "studios manage their regular classes" on public.regular_classes;
create policy "studios manage their regular classes" on public.regular_classes for all to authenticated
  using (public.is_admin() or studio_id = public.my_studio_id())
  with check (public.is_admin() or studio_id = public.my_studio_id());
grant select on public.regular_classes to anon, authenticated;
grant insert, update, delete on public.regular_classes to authenticated;
grant all on public.regular_classes to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Weekly time slots. 15-minute steps, 30 minutes to 4 hours, at most 14 per class, no overlaps within a class.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.regular_slots (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.regular_classes(id) on delete cascade,
  weekday smallint not null,
  starts time not null,
  duration_minutes int not null
);
alter table public.regular_slots drop constraint if exists regular_slots_checks;
alter table public.regular_slots add constraint regular_slots_checks check (
  weekday between 0 and 6
  and extract(minute from starts) in (0, 15, 30, 45) and extract(second from starts) = 0
  and duration_minutes between 30 and 240 and duration_minutes % 15 = 0
  and starts + make_interval(mins => duration_minutes) > starts);   -- ends the same day (time wraps at midnight)
create index if not exists regular_slots_class_idx on public.regular_slots (class_id, weekday, starts);

alter table public.regular_slots enable row level security;
drop policy if exists "regular slots follow their class" on public.regular_slots;
create policy "regular slots follow their class" on public.regular_slots for select
  using (exists (select 1 from regular_classes c where c.id = class_id));   -- the class's own row security applies
drop policy if exists "studios manage their regular slots" on public.regular_slots;
create policy "studios manage their regular slots" on public.regular_slots for all to authenticated
  using (public.owns_regular(class_id)) with check (public.owns_regular(class_id));
grant select on public.regular_slots to anon, authenticated;
grant insert, update, delete on public.regular_slots to authenticated;
grant all on public.regular_slots to service_role;

-- Replace a class's whole week in one go (the dashboard form). p_slots: [{ "weekday": 0, "starts": "19:00", "duration_minutes": 60 }, ...]
create or replace function public.set_regular_slots(p_class uuid, p_slots jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.owns_regular(p_class) then raise exception 'not your class' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_slots, '[]'::jsonb)) <> 'array' then raise exception 'slots must be a list'; end if;
  if jsonb_array_length(coalesce(p_slots, '[]'::jsonb)) > 14 then raise exception 'regular_slot_limit: up to 14 time slots a class'; end if;
  perform 1 from regular_classes where id = p_class for update;
  delete from regular_slots where class_id = p_class;
  insert into regular_slots (class_id, weekday, starts, duration_minutes)
  select p_class, (r ->> 'weekday')::smallint, (r ->> 'starts')::time, (r ->> 'duration_minutes')::int
  from jsonb_array_elements(coalesce(p_slots, '[]'::jsonb)) r;
  if exists (select 1 from regular_slots a join regular_slots b on a.class_id = b.class_id and a.id < b.id and a.weekday = b.weekday
             where a.class_id = p_class
               and a.starts < b.starts + make_interval(mins => b.duration_minutes)
               and b.starts < a.starts + make_interval(mins => a.duration_minutes)) then
    raise exception 'regular_slot_overlap: two time slots of this class overlap';
  end if;
end $$;
revoke execute on function public.set_regular_slots(uuid, jsonb) from public, anon;
grant execute on function public.set_regular_slots(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Payment details. Private: only the studio and the admin read them; the server hands them to a dancer on Join.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.studio_payment_info (
  studio_id uuid primary key references public.studios(id) on delete cascade,
  payee_name text,
  upi_id text,
  qr_url text,
  bank_account_name text,
  bank_account_no text,
  bank_ifsc text,
  updated_at timestamptz not null default now()
);
alter table public.studio_payment_info drop constraint if exists studio_payment_info_checks;
alter table public.studio_payment_info add constraint studio_payment_info_checks check (
  (payee_name is null or length(payee_name) <= 80)
  and (upi_id is null or (length(upi_id) <= 100 and upi_id ~ '^[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9]{1,}$'))
  and (qr_url is null or length(qr_url) <= 500)
  and (bank_account_name is null or length(bank_account_name) <= 100)
  and (bank_account_no is null or bank_account_no ~ '^[0-9]{6,20}$')
  and (bank_ifsc is null or bank_ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'));

-- The QR must be one of this studio's own uploads (same rule as gallery and hall photos).
create or replace function public.studio_payment_info_rules()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.qr_url is not null and new.qr_url !~ ('^https://[^/]+/storage/v1/object/public/workshop-media/' || new.studio_id::text ||
       '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$') then
    raise exception 'payment_qr_url: the QR must be an upload in this studio''s folder';
  end if;
  return new;
end $$;
revoke execute on function public.studio_payment_info_rules() from public, anon, authenticated;
drop trigger if exists studio_payment_info_rules on public.studio_payment_info;
create trigger studio_payment_info_rules before insert or update on public.studio_payment_info
  for each row execute function public.studio_payment_info_rules();

alter table public.studio_payment_info enable row level security;
drop policy if exists "studios manage their payment info" on public.studio_payment_info;
create policy "studios manage their payment info" on public.studio_payment_info for all to authenticated
  using (public.is_admin() or studio_id = public.my_studio_id())
  with check (public.is_admin() or studio_id = public.my_studio_id());
revoke all on public.studio_payment_info from anon, authenticated;
grant select, insert, update, delete on public.studio_payment_info to authenticated;
grant all on public.studio_payment_info to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Join requests. Created only by server code (service role) from the Join form, so anon gets no grants.
-- A class with requests can't be deleted (pause it instead), so the studio keeps its records.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.regular_enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.regular_classes(id) on delete restrict,
  studio_id uuid not null references public.studios(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,   -- when the dancer happened to be signed in
  name text not null,
  phone text not null,                                         -- 10 digits, no +91
  email text,
  plan text not null,                                          -- trial | monthly | dropin | pack
  amount_inr int not null,
  ref_code text not null unique,                               -- CUED-XXXX: the note the dancer adds to the payment
  utr text,
  proof_url text,                                              -- payment screenshot (private storage, part C)
  starts_on date,                                              -- first class the dancer picked / was shown
  status text not null default 'requested',                    -- requested | confirmed | rejected | cancelled
  studio_note text,                                            -- the reason on a rejection, shown to the dancer
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.regular_enrollments drop constraint if exists regular_enrollments_checks;
alter table public.regular_enrollments add constraint regular_enrollments_checks check (
  length(trim(name)) between 1 and 80
  and phone ~ '^[6-9][0-9]{9}$'
  and (email is null or (length(email) <= 254 and email = lower(email)))
  and plan in ('trial', 'monthly', 'dropin', 'pack')
  and amount_inr between 0 and 500000
  and ref_code ~ '^CUED-[A-Z0-9]{4,6}$'
  and (utr is null or utr ~ '^[A-Za-z0-9]{6,40}$')
  and (proof_url is null or length(proof_url) <= 500)
  and status in ('requested', 'confirmed', 'rejected', 'cancelled')
  and (studio_note is null or length(studio_note) <= 300));
create index if not exists regular_enrollments_studio_idx on public.regular_enrollments (studio_id, status, created_at desc);
create index if not exists regular_enrollments_class_idx on public.regular_enrollments (class_id, status);
create index if not exists regular_enrollments_phone_idx on public.regular_enrollments (phone, created_at desc);

-- New requests: studio_id comes from the class; a ref code is made when none is given; the class must be open and
-- its studio must have payment details (free trials excepted); at most 5 requests per phone number per hour.
create or replace function public.regular_enrollments_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c regular_classes;
  n int;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   -- no 0/O, 1/I/L: easy to read off a bank app
  code text;
begin
  select * into c from regular_classes where id = new.class_id;
  if not found then raise exception 'regular_class_missing: that class no longer exists'; end if;
  new.studio_id := c.studio_id;
  new.name := trim(new.name);
  if c.status <> 'active' then raise exception 'regular_closed: this class isn''t taking new dancers right now'; end if;
  if new.amount_inr > 0 and not exists (select 1 from studio_payment_info p where p.studio_id = c.studio_id
                                         and (p.upi_id is not null or p.qr_url is not null or p.bank_account_no is not null)) then
    raise exception 'regular_no_payment_info: this studio hasn''t added payment details yet';
  end if;
  select count(*) into n from regular_enrollments where phone = new.phone and created_at > now() - interval '1 hour';
  if n >= 5 then raise exception 'regular_rate_limit: too many requests from this number, try again in an hour'; end if;
  if new.ref_code is null then
    loop
      code := 'CUED-';
      for i in 1..4 loop code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
      exit when not exists (select 1 from regular_enrollments where ref_code = code);
    end loop;
    new.ref_code := code;
  end if;
  new.status := 'requested';
  new.decided_at := null; new.decided_by := null; new.studio_note := null;
  return new;
end $$;
revoke execute on function public.regular_enrollments_rules() from public, anon, authenticated;
drop trigger if exists regular_enrollments_rules on public.regular_enrollments;
create trigger regular_enrollments_rules before insert on public.regular_enrollments
  for each row execute function public.regular_enrollments_rules();

alter table public.regular_enrollments enable row level security;
drop policy if exists "studios see their join requests" on public.regular_enrollments;
create policy "studios see their join requests" on public.regular_enrollments for select to authenticated
  using (public.is_admin() or studio_id = public.my_studio_id());
revoke all on public.regular_enrollments from anon, authenticated;
grant select on public.regular_enrollments to authenticated;
grant all on public.regular_enrollments to service_role;

-- The studio's only way to change a request: confirm or reject one that is still waiting. A rejection needs a reason.
create or replace function public.decide_regular_enrollment(p_enrollment uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare e regular_enrollments;
begin
  select * into e from regular_enrollments where id = p_enrollment for update;
  if not found or not (public.is_admin() or e.studio_id = public.my_studio_id()) then
    raise exception 'not your request' using errcode = '42501';
  end if;
  if p_status not in ('confirmed', 'rejected') then raise exception 'regular_bad_status: confirm or reject'; end if;
  if e.status <> 'requested' then raise exception 'regular_already_decided: this request was already %', e.status; end if;
  if p_status = 'rejected' and coalesce(trim(p_note), '') = '' then raise exception 'regular_reason_needed: say why you are rejecting'; end if;
  update regular_enrollments
     set status = p_status, studio_note = nullif(left(trim(coalesce(p_note, '')), 300), ''), decided_at = now(), decided_by = auth.uid()
   where id = p_enrollment;
end $$;
revoke execute on function public.decide_regular_enrollment(uuid, text, text) from public, anon;
grant execute on function public.decide_regular_enrollment(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Busy times (0024, 0026) now include regular class times that aren't paused, inside their batch dates. A class
-- with no hall blocks every hall of its studio, the same as a workshop with no hall.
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
      and r.starts_at < to_ts and r.starts_at + make_interval(mins => r.duration_minutes) > from_ts
  union all
    select x.hid, x.s, x.e from (
      select h.id as hid,
             ((d.day + s.starts) at time zone 'Asia/Kolkata') as s,
             ((d.day + s.starts) at time zone 'Asia/Kolkata') + make_interval(mins => s.duration_minutes) as e
      from studio_halls h
      join regular_classes c on c.studio_id = h.studio_id and (c.hall_id = h.id or c.hall_id is null)
      join regular_slots s on s.class_id = c.id
      cross join lateral (
        select g::date as day
        from generate_series((from_ts at time zone 'Asia/Kolkata')::date, (to_ts at time zone 'Asia/Kolkata')::date, interval '1 day') g
      ) d
      where h.id = any (hall_ids) and c.status <> 'paused'
        and extract(isodow from d.day)::int - 1 = s.weekday
        and (c.starts_on is null or d.day >= c.starts_on)
        and (c.ends_on is null or d.day <= c.ends_on)
    ) x
    where x.s < to_ts and x.e > from_ts;
end $$;
revoke execute on function public.hall_busy(uuid[], timestamptz, timestamptz) from public, anon;
grant execute on function public.hall_busy(uuid[], timestamptz, timestamptz) to authenticated, service_role;

-- Check: the four tables exist with row level security on.
select relname, relrowsecurity from pg_class
where relname in ('regular_classes', 'regular_slots', 'studio_payment_info', 'regular_enrollments') order by 1;
