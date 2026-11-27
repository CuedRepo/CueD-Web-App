-- Dancers WKND: core schema
-- Studios and choreographers are public directory entries.
-- Workshops are submitted by studio members and shown publicly once an admin approves them.

create extension if not exists "pgcrypto";

create table public.cities (
  id text primary key,            -- e.g. 'bengaluru'
  name text not null
);

create table public.studios (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  city_id text not null references public.cities(id),
  area text,
  instagram text,                 -- handle without @
  website text,
  description text,
  created_at timestamptz not null default now()
);

create table public.choreographers (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  instagram text,
  bio text,
  created_at timestamptz not null default now()
);

create type public.workshop_status as enum ('pending', 'approved', 'rejected');
create type public.workshop_level as enum ('Beginner', 'Intermediate', 'Advanced', 'Open level');

create table public.workshops (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  studio_id uuid not null references public.studios(id) on delete cascade,
  choreographer_id uuid references public.choreographers(id) on delete set null,
  choreographer_name text not null,       -- free text so guests without a profile can be listed
  style text not null,
  level public.workshop_level not null default 'Open level',
  starts_at timestamptz not null,
  duration_minutes int not null default 120 check (duration_minutes > 0),
  price_inr int check (price_inr >= 0),
  registration_url text,                  -- official booking / payment page
  source_url text,                        -- where the listing came from (Instagram post etc.)
  status public.workshop_status not null default 'pending',
  is_sample boolean not null default false,
  submitted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index workshops_upcoming_idx on public.workshops (status, starts_at);

-- One row per signed-in user. role 'studio' can submit for their studio; 'admin' approves.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'dancer' check (role in ('dancer', 'studio', 'admin')),
  studio_id uuid references public.studios(id) on delete set null,
  display_name text
);

-- Create a profile automatically when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Row level security
alter table public.cities enable row level security;
alter table public.studios enable row level security;
alter table public.choreographers enable row level security;
alter table public.workshops enable row level security;
alter table public.profiles enable row level security;

create policy "cities are public" on public.cities for select using (true);
create policy "studios are public" on public.studios for select using (true);
create policy "choreographers are public" on public.choreographers for select using (true);
create policy "admins manage studios" on public.studios for all using (public.is_admin()) with check (public.is_admin());
create policy "admins manage choreographers" on public.choreographers for all using (public.is_admin()) with check (public.is_admin());

create policy "approved workshops are public" on public.workshops for select
  using (status = 'approved' or submitted_by = auth.uid() or public.is_admin());

create policy "studio members submit for their studio" on public.workshops for insert
  with check (
    submitted_by = auth.uid()
    and status = 'pending'
    and (
      public.is_admin()
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshops.studio_id)
    )
  );

create policy "admins update workshops" on public.workshops for update using (public.is_admin()) with check (public.is_admin());
create policy "admins delete workshops" on public.workshops for delete using (public.is_admin());

create policy "read own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "admins manage profiles" on public.profiles for update using (public.is_admin()) with check (public.is_admin());
