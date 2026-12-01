-- Studio photo gallery (round 3, item A): up to 12 photos of a studio's space, shown on its public page.
-- Numbered 0022 because 0021 is taken by 0021_admin_earnings_view.sql (branch feature-admin-earnings-view).
-- The two don't depend on each other and can run in either order. Safe to run more than once.

create table if not exists public.studio_photos (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  url text not null check (length(url) <= 500),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists studio_photos_studio_idx on public.studio_photos (studio_id, sort);

-- Same access as studio_teachers (0013): anyone can see them; only the admin or that studio's own login can change them.
alter table public.studio_photos enable row level security;
drop policy if exists "studio photos are public" on public.studio_photos;
create policy "studio photos are public" on public.studio_photos for select using (true);
drop policy if exists "studios manage their photos" on public.studio_photos;
create policy "studios manage their photos" on public.studio_photos for all
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_photos.studio_id))
  with check (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_photos.studio_id));

grant select on public.studio_photos to anon, authenticated;
grant insert, update, delete on public.studio_photos to authenticated;
grant all on public.studio_photos to service_role;

-- Rules the database keeps even if someone skips the app:
--   * at most 12 photos per studio;
--   * a photo must be one of our own uploads in that studio's folder of the workshop-media bucket
--     ({supabase}/storage/v1/object/public/workshop-media/{studio_id}/{uuid}.jpg|png|webp), the same rule as
--     mediaStudio() in lib/media.ts.
create or replace function public.studio_photos_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.url !~ ('^https://[^/]+/storage/v1/object/public/workshop-media/' || new.studio_id::text ||
                 '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$') then
    raise exception 'studio_photo_url: the photo must be an upload in this studio''s folder';
  end if;
  if tg_op = 'INSERT' or new.studio_id is distinct from old.studio_id then
    -- Lock the studio row so two uploads at the same moment can't both squeeze in as photo 12.
    perform 1 from studios where id = new.studio_id for update;
    select count(*) into n from studio_photos where studio_id = new.studio_id;
    if n >= 12 then
      raise exception 'studio_photo_limit: a studio can have up to 12 photos';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.studio_photos_rules() from public, anon, authenticated;

drop trigger if exists studio_photos_rules on public.studio_photos;
create trigger studio_photos_rules before insert or update of url, studio_id on public.studio_photos
  for each row execute function public.studio_photos_rules();

-- Storage: the workshop-media bucket from 0019 already allows image/jpeg, image/png and image/webp up to 50 MB,
-- so photos need no bucket change (the API keeps photos to 5 MB, like posters).
