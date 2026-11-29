-- Fuller studio pages: about, contact, hours, Google rating (typed in, not fetched), facilities,
-- cover image, and display-only teachers. Safe to run more than once.

alter table public.studios
  add column if not exists about text,
  add column if not exists phone text,
  add column if not exists whatsapp text,              -- digits only, Indian numbers as 91XXXXXXXXXX
  add column if not exists hours text,                 -- free text, e.g. "Mon to Sat, 7am to 10pm"
  add column if not exists google_maps_url text,
  add column if not exists google_rating numeric(2,1),
  add column if not exists google_review_count int,
  add column if not exists rating_updated_at date,
  add column if not exists facilities text[] not null default '{}',
  add column if not exists cover_image_url text;

alter table public.studios drop constraint if exists studios_about_len;
alter table public.studios add constraint studios_about_len check (about is null or length(about) <= 600);
alter table public.studios drop constraint if exists studios_whatsapp_digits;
alter table public.studios add constraint studios_whatsapp_digits check (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$');
alter table public.studios drop constraint if exists studios_google_rating_range;
alter table public.studios add constraint studios_google_rating_range check (google_rating is null or google_rating between 1 and 5);
alter table public.studios drop constraint if exists studios_google_review_count_pos;
alter table public.studios add constraint studios_google_review_count_pos check (google_review_count is null or google_review_count >= 0);

-- Public column grant: everything from 0012 plus the new public columns.
-- notify_email, payout_account_id and login_email stay private.
revoke select on public.studios from anon, authenticated;
grant select (id, slug, name, city_id, area, instagram, website, description, created_at, address, lat, lng,
              refund_policy, refund_policy_preset,
              about, phone, whatsapp, hours, google_maps_url, google_rating, google_review_count, rating_updated_at,
              facilities, cover_image_url)
  on public.studios to anon, authenticated;

-- Studios edit their own profile. The studio comes from the caller's profile, never from the client.
-- The rating date moves to today whenever the rating or review count changes.
create or replace function public.update_my_studio_profile(
  p_about text, p_phone text, p_whatsapp text, p_hours text, p_google_maps_url text,
  p_google_rating numeric, p_google_review_count int, p_facilities text[], p_cover_image_url text)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select studio_id into sid from profiles where id = auth.uid() and role = 'studio';
  if sid is null then raise exception 'not a studio account'; end if;
  update studios set
    about = p_about, phone = p_phone, whatsapp = p_whatsapp, hours = p_hours, google_maps_url = p_google_maps_url,
    rating_updated_at = case
      when p_google_rating is null then null
      when google_rating is distinct from p_google_rating or google_review_count is distinct from p_google_review_count then current_date
      else rating_updated_at end,
    google_rating = p_google_rating, google_review_count = p_google_review_count,
    facilities = coalesce(p_facilities, '{}'), cover_image_url = p_cover_image_url
  where id = sid;
end $$;
revoke execute on function public.update_my_studio_profile(text, text, text, text, text, numeric, int, text[], text) from public, anon;
grant execute on function public.update_my_studio_profile(text, text, text, text, text, numeric, int, text[], text) to authenticated;

-- Teachers shown on a studio's page. Display only: no styles, no levels, no logins.
create table if not exists public.studio_teachers (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  instagram text check (instagram is null or length(instagram) <= 60),
  photo_url text check (photo_url is null or length(photo_url) <= 500),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists studio_teachers_studio_idx on public.studio_teachers (studio_id, sort);

alter table public.studio_teachers enable row level security;
drop policy if exists "teachers are public" on public.studio_teachers;
create policy "teachers are public" on public.studio_teachers for select using (true);
drop policy if exists "studios manage their teachers" on public.studio_teachers;
create policy "studios manage their teachers" on public.studio_teachers for all
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_teachers.studio_id))
  with check (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_teachers.studio_id));

grant select on public.studio_teachers to anon, authenticated;
grant insert, update, delete on public.studio_teachers to authenticated;
grant all on public.studio_teachers to service_role;
