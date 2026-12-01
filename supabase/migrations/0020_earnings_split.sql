-- Earnings split between the artist (or influencer) and the studio. Private: only the studio itself and the site
-- admin can read or change it. Default 70% artist / 30% studio, changeable per studio, and per workshop if needed.
-- Safe to run more than once.

-- The studio's default split for its workshops. No row means the cueD default of 70% to the artist.
create table if not exists public.studio_settings (
  studio_id uuid primary key references public.studios(id) on delete cascade,
  artist_share_percent int not null default 70,
  updated_at timestamptz not null default now()
);
alter table public.studio_settings drop constraint if exists studio_settings_artist_share_range;
alter table public.studio_settings add constraint studio_settings_artist_share_range check (artist_share_percent between 0 and 100);

-- A different split for one workshop (e.g. a guest artist on other terms). No row means the studio default.
create table if not exists public.workshop_splits (
  workshop_id uuid primary key references public.workshops(id) on delete cascade,
  studio_id uuid not null references public.studios(id) on delete cascade,
  artist_share_percent int not null,
  updated_at timestamptz not null default now()
);
alter table public.workshop_splits drop constraint if exists workshop_splits_artist_share_range;
alter table public.workshop_splits add constraint workshop_splits_artist_share_range check (artist_share_percent between 0 and 100);
create index if not exists workshop_splits_studio_idx on public.workshop_splits (studio_id);

alter table public.studio_settings enable row level security;
alter table public.workshop_splits enable row level security;

-- Studio logins see and change only their own studio's rows (same check as coupons, 0016); the admin sees all.
drop policy if exists "studios read their settings" on public.studio_settings;
create policy "studios read their settings" on public.studio_settings for select
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_settings.studio_id));
drop policy if exists "studios add their settings" on public.studio_settings;
create policy "studios add their settings" on public.studio_settings for insert
  with check (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_settings.studio_id));
drop policy if exists "studios change their settings" on public.studio_settings;
create policy "studios change their settings" on public.studio_settings for update
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_settings.studio_id))
  with check (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = studio_settings.studio_id));

-- For workshop splits, the workshop must also belong to that studio.
drop policy if exists "studios read their splits" on public.workshop_splits;
create policy "studios read their splits" on public.workshop_splits for select
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshop_splits.studio_id));
drop policy if exists "studios add their splits" on public.workshop_splits;
create policy "studios add their splits" on public.workshop_splits for insert
  with check (public.is_admin() or (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshop_splits.studio_id)
    and exists (select 1 from public.workshops w where w.id = workshop_splits.workshop_id and w.studio_id = workshop_splits.studio_id)));
drop policy if exists "studios change their splits" on public.workshop_splits;
create policy "studios change their splits" on public.workshop_splits for update
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshop_splits.studio_id))
  with check (public.is_admin() or (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshop_splits.studio_id)
    and exists (select 1 from public.workshops w where w.id = workshop_splits.workshop_id and w.studio_id = workshop_splits.studio_id)));
drop policy if exists "studios remove their splits" on public.workshop_splits;
create policy "studios remove their splits" on public.workshop_splits for delete
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshop_splits.studio_id));

-- Never public. (0009 granted every table to anon; these grants keep these two private.)
revoke all on public.studio_settings, public.workshop_splits from anon;
grant select, insert, update, delete on public.studio_settings, public.workshop_splits to authenticated;
grant all on public.studio_settings, public.workshop_splits to service_role;
