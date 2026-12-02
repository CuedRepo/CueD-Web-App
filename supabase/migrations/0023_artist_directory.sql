-- One shared artist directory (Phase 1, part A). The unused `choreographers` table from 0001 becomes the single list of
-- artists: every real person is one row with a cueD artist ID (`code`, e.g. A7K2Q9), and every workshop links to one row
-- through workshops.choreographer_id. Workshops keep their own choreographer_name / artist_instagram copies so cards,
-- emails, the admin earnings view (0021) and older Android builds work unchanged.
--
-- Public: id, slug, name, instagram, photo_url, code, status. Private: the login (user_id), who added the artist
-- (created_by_studio), and everything in artist_contacts (phone, WhatsApp, email, bio...).
-- Safe to run more than once.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. New columns on choreographers
-- ---------------------------------------------------------------------------------------------------------------
alter table public.choreographers
  add column if not exists code text,
  add column if not exists photo_url text,
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists status text not null default 'listed',
  add column if not exists created_by_studio uuid references public.studios(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

-- Instagram is stored as the bare handle (no @, no link), like workshops.artist_instagram. Tidy any old values.
update public.choreographers set instagram = nullif(regexp_replace(trim(coalesce(instagram, '')), '^@', ''), '')
  where instagram is distinct from nullif(regexp_replace(trim(coalesce(instagram, '')), '^@', ''), '');
update public.choreographers set instagram = null where instagram is not null and instagram !~ '^[A-Za-z0-9._]{1,30}$';
-- If two old rows share a handle (any case), the oldest keeps it, so the unique index below can be built.
update public.choreographers c set instagram = null
  where c.instagram is not null and exists (
    select 1 from public.choreographers o
    where lower(o.instagram) = lower(c.instagram) and (o.created_at, o.id) < (c.created_at, c.id));

alter table public.choreographers drop constraint if exists choreographers_status_check;
alter table public.choreographers add constraint choreographers_status_check check (status in ('listed', 'approved', 'suspended'));
alter table public.choreographers drop constraint if exists choreographers_instagram_format;
alter table public.choreographers add constraint choreographers_instagram_format check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');
alter table public.choreographers drop constraint if exists choreographers_name_len;
alter table public.choreographers add constraint choreographers_name_len check (length(trim(name)) between 1 and 160);
alter table public.choreographers drop constraint if exists choreographers_photo_url_format;
alter table public.choreographers add constraint choreographers_photo_url_format check (photo_url is null or (photo_url ~ '^https://' and length(photo_url) <= 500));

create unique index if not exists choreographers_instagram_lower_key on public.choreographers (lower(instagram)) where instagram is not null;
create unique index if not exists choreographers_user_id_key on public.choreographers (user_id) where user_id is not null;
create index if not exists choreographers_status_idx on public.choreographers (status);
create index if not exists workshops_choreographer_idx on public.workshops (choreographer_id);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. cueD artist IDs: 6 characters, no 0/O/1/I, never handed out twice (codes of merged-away artists are retired).
--    The same alphabet is in lib/artist-core.ts (ARTIST_CODE_ALPHABET); a unit test checks they match.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.artist_codes_retired (
  code text primary key,
  retired_at timestamptz not null default now()
);
alter table public.artist_codes_retired enable row level security;
revoke all on public.artist_codes_retired from anon, authenticated;
grant all on public.artist_codes_retired to service_role;

create or replace function public.gen_artist_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from choreographers where code = c)
          and not exists (select 1 from artist_codes_retired where code = c);
  end loop;
  return c;
end $$;
revoke execute on function public.gen_artist_code() from public, anon, authenticated;

-- Old rows get a code now; new rows get one from the trigger below (not a column default: a default would run with the
-- inserting studio's rights, and only this migration's functions may call gen_artist_code).
update public.choreographers set code = public.gen_artist_code() where code is null;
alter table public.choreographers alter column code drop default;
alter table public.choreographers alter column code set not null;
create unique index if not exists choreographers_code_key on public.choreographers (code);
alter table public.choreographers drop constraint if exists choreographers_code_format;
alter table public.choreographers add constraint choreographers_code_format check (code ~ '^[2-9A-HJ-NP-Z]{6}$');

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Slugs from the name (same idea as slugify in lib/admin-studios.ts), -2, -3 on clashes. Codes never change.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.artist_slug_base(p_name text) returns text
language sql immutable as $$
  select coalesce(nullif(left(trim(both '-' from regexp_replace(regexp_replace(lower(coalesce(p_name, '')),
    '[^a-z0-9[:space:]_-]', '', 'g'), '[[:space:]_-]+', '-', 'g')), 60), ''), 'artist');
$$;

create or replace function public.choreographers_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  new.instagram := nullif(regexp_replace(trim(coalesce(new.instagram, '')), '^@', ''), '');
  new.name := trim(new.name);
  if tg_op = 'INSERT' then
    if new.code is null then new.code := gen_artist_code(); end if;
    base := artist_slug_base(coalesce(nullif(trim(new.slug), ''), new.name));
    candidate := base;
    while exists (select 1 from choreographers where slug = candidate) loop
      n := n + 1;
      candidate := left(base, 55) || '-' || n;
    end loop;
    new.slug := candidate;
  else
    if new.code is distinct from old.code then raise exception 'A cueD artist ID never changes.' using errcode = '42501'; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists choreographers_before_write on public.choreographers;
create trigger choreographers_before_write before insert or update on public.choreographers
  for each row execute function public.choreographers_before_write();

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Who's who: helpers for row security.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.my_studio_id() returns uuid
language sql stable security definer set search_path = public as $$
  select studio_id from profiles where id = auth.uid() and role = 'studio';
$$;
create or replace function public.is_studio() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'studio' and studio_id is not null);
$$;
-- True when the signed-in user is this artist's login. Security definer, because signed-in users can't read user_id.
create or replace function public.is_my_artist(p_artist uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from choreographers where id = p_artist and user_id = auth.uid());
$$;
-- Who may change an artist's private contacts: the artist, the admin, or the studio that added a still-listed artist.
create or replace function public.can_edit_artist_contacts(p_artist uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_my_artist(p_artist) or exists (
    select 1 from choreographers c where c.id = p_artist and c.status = 'listed' and c.user_id is null
      and c.created_by_studio is not null and c.created_by_studio = public.my_studio_id());
$$;
revoke execute on function public.my_studio_id() from public, anon;
revoke execute on function public.is_studio() from public, anon;
revoke execute on function public.is_my_artist(uuid) from public, anon;
revoke execute on function public.can_edit_artist_contacts(uuid) from public, anon;
grant execute on function public.my_studio_id(), public.is_studio(), public.is_my_artist(uuid), public.can_edit_artist_contacts(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Row security and grants on choreographers.
-- ---------------------------------------------------------------------------------------------------------------
alter table public.choreographers enable row level security;
-- Everyone can read the public columns (0001's "choreographers are public"); pickers and search filter by status.
-- The admin can do anything (0001's "admins manage choreographers").
drop policy if exists "studios add listed artists" on public.choreographers;
create policy "studios add listed artists" on public.choreographers for insert
  with check (status = 'listed' and user_id is null and created_by_studio is not null and created_by_studio = public.my_studio_id());
drop policy if exists "studios edit the listed artists they added" on public.choreographers;
create policy "studios edit the listed artists they added" on public.choreographers for update
  using (status = 'listed' and user_id is null and created_by_studio = public.my_studio_id())
  with check (status = 'listed' and user_id is null and created_by_studio = public.my_studio_id());

-- Column grants: anon and signed-in users read only the public columns. Studios may insert and edit only these few
-- columns (never code, status, user_id); artists change their own row through update_my_artist_profile below.
revoke all on public.choreographers from anon, authenticated;
grant select (id, slug, name, instagram, photo_url, code, status) on public.choreographers to anon, authenticated;
grant insert (slug, name, instagram, photo_url, status, created_by_studio) on public.choreographers to authenticated;
grant update (name, instagram, photo_url) on public.choreographers to authenticated;
grant all on public.choreographers to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Private contact details, one row per artist. Never readable by anon.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.artist_contacts (
  choreographer_id uuid primary key references public.choreographers(id) on delete cascade,
  phone text,
  whatsapp text,                         -- digits only, Indian numbers as 91XXXXXXXXXX (same rule as studios)
  email text,                            -- lower case
  city text not null default 'bengaluru',
  bio text,
  showreel_url text,                     -- YouTube or Instagram link
  experience text,
  updated_at timestamptz not null default now(),
  -- The last 10 digits of the phone, so a number typed with or without +91 finds the same artist.
  phone_key text generated always as (nullif(right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10), '')) stored
);
alter table public.artist_contacts drop constraint if exists artist_contacts_phone_format;
alter table public.artist_contacts add constraint artist_contacts_phone_format check (phone is null or phone ~ '^\+?[0-9]{8,15}$');
alter table public.artist_contacts drop constraint if exists artist_contacts_whatsapp_digits;
alter table public.artist_contacts add constraint artist_contacts_whatsapp_digits check (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$');
alter table public.artist_contacts drop constraint if exists artist_contacts_email_format;
alter table public.artist_contacts add constraint artist_contacts_email_format check (email is null or (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and length(email) <= 200));
alter table public.artist_contacts drop constraint if exists artist_contacts_bio_len;
alter table public.artist_contacts add constraint artist_contacts_bio_len check (bio is null or length(bio) <= 1000);
alter table public.artist_contacts drop constraint if exists artist_contacts_experience_len;
alter table public.artist_contacts add constraint artist_contacts_experience_len check (experience is null or length(experience) <= 500);
alter table public.artist_contacts drop constraint if exists artist_contacts_showreel_format;
alter table public.artist_contacts add constraint artist_contacts_showreel_format check (showreel_url is null or (showreel_url ~ '^https://' and length(showreel_url) <= 500));
create index if not exists artist_contacts_phone_key_idx on public.artist_contacts (phone_key) where phone_key is not null;
create index if not exists artist_contacts_email_idx on public.artist_contacts (email) where email is not null;

alter table public.artist_contacts enable row level security;
-- Read: the site admin, any studio login, and the artist themself.
drop policy if exists "artist contacts readable by studios, admin and the artist" on public.artist_contacts;
create policy "artist contacts readable by studios, admin and the artist" on public.artist_contacts for select
  using (public.is_admin() or public.is_studio() or public.is_my_artist(choreographer_id));
-- Write: the artist themself, the admin, and the studio that added a still-listed artist.
drop policy if exists "artist contacts written by the artist, admin or adding studio" on public.artist_contacts;
create policy "artist contacts written by the artist, admin or adding studio" on public.artist_contacts for all
  using (public.can_edit_artist_contacts(choreographer_id))
  with check (public.can_edit_artist_contacts(choreographer_id));

revoke all on public.artist_contacts from anon;
grant select, insert, update, delete on public.artist_contacts to authenticated;
grant all on public.artist_contacts to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Approved artists edit their own name and photo (part C uses this). code, status and user_id stay untouched.
--    Upcoming workshops pick up the new name so cards stay in step.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.update_my_artist_profile(p_name text, p_photo_url text)
returns void language plpgsql security definer set search_path = public as $$
declare aid uuid;
begin
  select id into aid from choreographers where user_id = auth.uid() and status = 'approved';
  if aid is null then raise exception 'not an approved artist' using errcode = '42501'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'name must be 1 to 80 characters'; end if;
  update choreographers set name = trim(p_name), photo_url = nullif(trim(coalesce(p_photo_url, '')), '') where id = aid;
  update workshops set choreographer_name = trim(p_name) where choreographer_id = aid and starts_at > now();
end $$;
revoke execute on function public.update_my_artist_profile(text, text) from public, anon;
grant execute on function public.update_my_artist_profile(text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 8. Merge two records of the same person (site admin only). Moves workshops, contacts (keep's non-empty values win),
--    requests and applications (once parts C and D exist) and the login to `keep`, retires the duplicate's code and
--    deletes it. Refuses when both have a login. Called as merge_artists(p_keep, p_drop).
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.merge_artists(p_keep uuid, p_drop uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  k choreographers;
  d choreographers;
begin
  -- The admin signed in on the site, the server's service role, or the Supabase SQL editor (a direct database
  -- connection: no API request claims at all; every API request, even anon, carries them).
  if not (public.is_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
          or coalesce(current_setting('request.jwt.claims', true), '') = '') then
    raise exception 'Only the site admin can merge artists.' using errcode = '42501';
  end if;
  if p_keep is null or p_drop is null or p_keep = p_drop then raise exception 'Pick two different artists.'; end if;
  select * into k from choreographers where id = p_keep for update;
  select * into d from choreographers where id = p_drop for update;
  if k.id is null or d.id is null then raise exception 'Artist not found.'; end if;
  if k.user_id is not null and d.user_id is not null then
    raise exception 'Both artists have a cueD login, so they can''t be merged.';
  end if;

  update workshops set choreographer_id = k.id where choreographer_id = d.id;

  if exists (select 1 from artist_contacts where choreographer_id = d.id) then
    insert into artist_contacts (choreographer_id) values (k.id) on conflict (choreographer_id) do nothing;
    update artist_contacts kc set
      phone = coalesce(nullif(kc.phone, ''), dc.phone),
      whatsapp = coalesce(nullif(kc.whatsapp, ''), dc.whatsapp),
      email = coalesce(nullif(kc.email, ''), dc.email),
      bio = coalesce(nullif(kc.bio, ''), dc.bio),
      showreel_url = coalesce(nullif(kc.showreel_url, ''), dc.showreel_url),
      experience = coalesce(nullif(kc.experience, ''), dc.experience),
      updated_at = now()
    from artist_contacts dc
    where kc.choreographer_id = k.id and dc.choreographer_id = d.id;
    delete from artist_contacts where choreographer_id = d.id;
  end if;

  -- Tables from later parts, when they exist.
  if to_regclass('public.artist_requests') is not null then
    execute 'update public.artist_requests set choreographer_id = $1 where choreographer_id = $2' using k.id, d.id;
  end if;
  if to_regclass('public.artist_applications') is not null then
    execute 'update public.artist_applications set claim_choreographer_id = $1 where claim_choreographer_id = $2' using k.id, d.id;
  end if;

  -- Free the duplicate's unique handle and login before `keep` takes them.
  update choreographers set instagram = null, user_id = null where id = d.id;
  update choreographers set
    instagram = coalesce(k.instagram, d.instagram),
    photo_url = coalesce(k.photo_url, d.photo_url),
    user_id = coalesce(k.user_id, d.user_id),
    status = case when k.user_id is null and d.user_id is not null then d.status else k.status end,
    created_by_studio = coalesce(k.created_by_studio, d.created_by_studio)
  where id = k.id;

  -- Workshops show the kept record's name and handle.
  update workshops w set choreographer_name = c.name, artist_instagram = c.instagram
  from choreographers c where c.id = k.id and w.choreographer_id = k.id;

  insert into artist_codes_retired (code) values (d.code) on conflict (code) do nothing;
  delete from choreographers where id = d.id;
end $$;
revoke execute on function public.merge_artists(uuid, uuid) from public, anon;
grant execute on function public.merge_artists(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 9. Backfill: link every existing workshop to one artist. Only touches workshops with no artist yet.
--    a) By Instagram handle (any case): one artist per handle, named as on the handle's latest workshop.
--    b) Workshops with no handle: by the exact name (any case), to an artist with no handle, else a new one.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare
  r record;
  aid uuid;
begin
  for r in
    select lower(w.artist_instagram) as h,
           (array_agg(w.artist_instagram order by w.created_at desc))[1] as handle,
           (array_agg(trim(w.choreographer_name) order by w.created_at desc))[1] as name,
           (array_agg(w.studio_id order by w.created_at))[1] as studio
    from public.workshops w
    where w.choreographer_id is null and coalesce(w.artist_instagram, '') <> '' and trim(w.choreographer_name) <> ''
    group by lower(w.artist_instagram)
  loop
    aid := null;
    select id into aid from public.choreographers where lower(instagram) = r.h;
    if aid is null then
      insert into public.choreographers (name, instagram, status, created_by_studio)
      values (left(r.name, 160), r.handle, 'listed', r.studio) returning id into aid;
    end if;
    update public.workshops set choreographer_id = aid
      where choreographer_id is null and lower(artist_instagram) = r.h;
  end loop;

  for r in
    select lower(trim(w.choreographer_name)) as n,
           (array_agg(trim(w.choreographer_name) order by w.created_at desc))[1] as name,
           (array_agg(w.studio_id order by w.created_at))[1] as studio
    from public.workshops w
    where w.choreographer_id is null and coalesce(w.artist_instagram, '') = '' and trim(w.choreographer_name) <> ''
    group by lower(trim(w.choreographer_name))
  loop
    aid := null;
    select id into aid from public.choreographers
      where lower(trim(name)) = r.n and instagram is null and status <> 'suspended'
      order by created_at limit 1;
    if aid is null then
      insert into public.choreographers (name, status, created_by_studio)
      values (left(r.name, 160), 'listed', r.studio) returning id into aid;
    end if;
    update public.workshops set choreographer_id = aid
      where choreographer_id is null and coalesce(artist_instagram, '') = '' and lower(trim(choreographer_name)) = r.n;
  end loop;
end $$;

-- To review the result (run by hand):
--   select c.code, c.name, c.instagram, count(w.id) as workshops
--   from public.choreographers c left join public.workshops w on w.choreographer_id = c.id
--   group by c.id order by lower(c.name);
-- Likely duplicates (same name once spaces and dots are ignored) also show under /admin → Artists.
