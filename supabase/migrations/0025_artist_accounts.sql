-- Artist accounts (Phase 1, part C): artists sign in like dancers, apply, and the site admin approves them.
-- No new profiles.role: a person is an approved artist when a choreographers row has user_id = them and
-- status = 'approved', so a dancer who becomes an artist keeps their bookings and tickets on the same login.
-- Also: workshops.artist_notified_at, so the "your workshop is on cueD" email goes out once per workshop.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Who is an approved artist
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.my_artist_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from choreographers where user_id = auth.uid() and auth.uid() is not null and status = 'approved';
$$;
create or replace function public.is_artist() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_artist_id() is not null;
$$;
revoke execute on function public.my_artist_id() from public, anon;
revoke execute on function public.is_artist() from public, anon;
grant execute on function public.my_artist_id(), public.is_artist() to authenticated, service_role;

-- Halls (0024) are visible to approved artists: same rule, now through is_artist().
create or replace function public.can_see_halls() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_studio() or public.is_artist();
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Applications. Private: the applicant reads their own, the admin reads all. One pending application per person.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.artist_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_choreographer_id uuid references public.choreographers(id) on delete set null,   -- "I'm already on cueD"
  name text not null,
  instagram text not null,
  phone text not null,
  whatsapp text,
  bio text,
  showreel_url text,
  experience text,
  photo_url text,
  status text not null default 'pending',
  admin_note text,                                     -- shown to the artist on rejection
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null
);
alter table public.artist_applications drop constraint if exists artist_applications_status_check;
alter table public.artist_applications add constraint artist_applications_status_check check (status in ('pending', 'approved', 'rejected'));
alter table public.artist_applications drop constraint if exists artist_applications_fields;
alter table public.artist_applications add constraint artist_applications_fields check (
  length(trim(name)) between 1 and 80
  and instagram ~ '^[A-Za-z0-9._]{1,30}$'
  and phone ~ '^\+?[0-9]{8,15}$'
  and (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$')
  and (bio is null or length(bio) <= 1000)
  and (experience is null or length(experience) <= 500)
  and (showreel_url is null or (showreel_url ~ '^https://' and length(showreel_url) <= 500))
  and (photo_url is null or (photo_url ~ '^https://' and length(photo_url) <= 500))
  and (admin_note is null or length(admin_note) <= 500));
create unique index if not exists artist_applications_one_pending on public.artist_applications (user_id) where status = 'pending';
create index if not exists artist_applications_status_idx on public.artist_applications (status, created_at);

alter table public.artist_applications enable row level security;
drop policy if exists "applicants read their applications" on public.artist_applications;
create policy "applicants read their applications" on public.artist_applications for select
  using (user_id = auth.uid() or public.is_admin());
-- Applicants may only add a pending application for themselves (studio logins can't become artists).
drop policy if exists "applicants send an application" on public.artist_applications;
create policy "applicants send an application" on public.artist_applications for insert
  with check (user_id = auth.uid() and status = 'pending' and admin_note is null and decided_at is null and decided_by is null
              and not public.is_studio() and not public.is_admin());
-- Decisions go through approve/reject below (or the admin).
drop policy if exists "admin manages applications" on public.artist_applications;
create policy "admin manages applications" on public.artist_applications for update
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.artist_applications from anon;
grant select, insert, update on public.artist_applications to authenticated;
grant all on public.artist_applications to service_role;

-- The site admin: signed in on the site, the server's service role, or the SQL editor (no API claims at all).
create or replace function public.is_admin_caller() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    or coalesce(current_setting('request.jwt.claims', true), '') = '';
$$;
revoke execute on function public.is_admin_caller() from public, anon;
grant execute on function public.is_admin_caller() to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Approve: link the claimed (or `link_to`) listed artist, or create a new one only when nobody on cueD has the
--    same handle or phone (otherwise refuse with "artist_match:<code>" so the admin links instead). Copies the
--    application's details to choreographers + artist_contacts. Returns the artist id.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.approve_artist_application(app_id uuid, link_to uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  a artist_applications;
  target uuid;
  t choreographers;
  clash choreographers;
  login_email text;
  key text;
begin
  if not public.is_admin_caller() then raise exception 'Only the site admin can approve artists.' using errcode = '42501'; end if;
  select * into a from artist_applications where id = app_id for update;
  if a.id is null then raise exception 'application_missing: application not found'; end if;
  if a.status <> 'pending' then raise exception 'application_decided: this application was already %', a.status; end if;
  if exists (select 1 from choreographers where user_id = a.user_id) then
    raise exception 'already_artist: this person already has an artist record';
  end if;
  select email into login_email from profiles where id = a.user_id;
  key := nullif(right(regexp_replace(a.phone, '[^0-9]', '', 'g'), 10), '');
  target := coalesce(link_to, a.claim_choreographer_id);

  if target is not null then
    select * into t from choreographers where id = target for update;
    if t.id is null then raise exception 'artist_missing: that artist is no longer on cueD'; end if;
    if t.user_id is not null then raise exception 'artist_taken: that artist already has a login'; end if;
    if t.status <> 'listed' then raise exception 'artist_not_listed: that artist is %', t.status; end if;
    -- The application's handle, unless another artist already has it (then the listed artist keeps its own).
    select * into clash from choreographers where lower(instagram) = lower(a.instagram) and id <> t.id limit 1;
    update choreographers set
      user_id = a.user_id, status = 'approved', name = trim(a.name),
      instagram = case when clash.id is null then a.instagram else instagram end,
      photo_url = coalesce(a.photo_url, photo_url)
    where id = t.id;
  else
    select c.* into clash from choreographers c
      where lower(c.instagram) = lower(a.instagram)
         or (key is not null and exists (select 1 from artist_contacts ac where ac.choreographer_id = c.id and ac.phone_key = key))
      limit 1;
    if clash.id is not null then raise exception 'artist_match:% already on cueD with that Instagram or phone. Link instead.', clash.code; end if;
    insert into choreographers (name, instagram, photo_url, status, user_id)
    values (trim(a.name), a.instagram, a.photo_url, 'approved', a.user_id) returning * into t;
  end if;

  insert into artist_contacts (choreographer_id) values (t.id) on conflict (choreographer_id) do nothing;
  update artist_contacts set
    phone = a.phone, whatsapp = coalesce(a.whatsapp, whatsapp), email = coalesce(email, lower(login_email)),
    bio = coalesce(a.bio, bio), showreel_url = coalesce(a.showreel_url, showreel_url), experience = coalesce(a.experience, experience),
    updated_at = now()
  where choreographer_id = t.id;
  -- Upcoming workshops show the approved name and handle.
  update workshops w set choreographer_name = c.name, artist_instagram = c.instagram
    from choreographers c where c.id = t.id and w.choreographer_id = t.id and w.starts_at > now();
  update artist_applications set status = 'approved', claim_choreographer_id = t.id, decided_at = now(), decided_by = auth.uid() where id = a.id;
  return t.id;
end $$;
revoke execute on function public.approve_artist_application(uuid, uuid) from public, anon;
grant execute on function public.approve_artist_application(uuid, uuid) to authenticated, service_role;

create or replace function public.reject_artist_application(app_id uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin_caller() then raise exception 'Only the site admin can reject artists.' using errcode = '42501'; end if;
  if length(trim(coalesce(note, ''))) not between 1 and 500 then raise exception 'note_required: add a short note for the artist'; end if;
  update artist_applications set status = 'rejected', admin_note = trim(note), decided_at = now(), decided_by = auth.uid()
    where id = app_id and status = 'pending';
  if not found then raise exception 'application_decided: not a pending application'; end if;
end $$;
revoke execute on function public.reject_artist_application(uuid, text) from public, anon;
grant execute on function public.reject_artist_application(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Approved artists edit their own profile: name, photo and Instagram (re-checked for clashes by the unique index).
--    code, status and user_id stay untouched. Replaces the two-argument version from 0023.
-- ---------------------------------------------------------------------------------------------------------------
drop function if exists public.update_my_artist_profile(text, text);
create or replace function public.update_my_artist_profile(p_name text, p_photo_url text, p_instagram text)
returns void language plpgsql security definer set search_path = public as $$
declare aid uuid;
begin
  aid := public.my_artist_id();
  if aid is null then raise exception 'not an approved artist' using errcode = '42501'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'name must be 1 to 80 characters'; end if;
  if coalesce(p_instagram, '') !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'instagram must be a handle'; end if;
  if exists (select 1 from choreographers where lower(instagram) = lower(p_instagram) and id <> aid) then
    raise exception 'instagram_taken: another artist on cueD has that Instagram';
  end if;
  update choreographers set name = trim(p_name), photo_url = nullif(trim(coalesce(p_photo_url, '')), ''), instagram = p_instagram where id = aid;
  update workshops set choreographer_name = trim(p_name), artist_instagram = p_instagram where choreographer_id = aid and starts_at > now();
end $$;
revoke execute on function public.update_my_artist_profile(text, text, text) from public, anon;
grant execute on function public.update_my_artist_profile(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. "Your workshop is on cueD" email: sent once per workshop (reset when the studio switches artist).
-- ---------------------------------------------------------------------------------------------------------------
alter table public.workshops add column if not exists artist_notified_at timestamptz;
