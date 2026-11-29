-- Record every account's email (Google, Apple or email-code sign-in) on its profile, plus how
-- and when they joined, so the site admin can see who has signed up.
-- Profiles stay private: a person reads only their own row; admins read all (policy from 0001).
-- Safe to run more than once.

alter table public.profiles
  add column if not exists email text,
  add column if not exists auth_provider text,
  add column if not exists created_at timestamptz not null default now();

create index if not exists profiles_email_idx on public.profiles (lower(email));

-- New sign-ups: copy email, name, photo and sign-in method from the auth account.
-- Google gives full_name; some providers only give name.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, auth_provider, created_at)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'),
    coalesce(new.raw_app_meta_data->>'provider', case when new.phone is not null then 'phone' else 'email' end),
    coalesce(new.created_at, now())
  )
  on conflict (id) do update set
    email = coalesce(excluded.email, profiles.email),
    full_name = coalesce(profiles.full_name, excluded.full_name),
    avatar_url = coalesce(profiles.avatar_url, excluded.avatar_url),
    auth_provider = coalesce(profiles.auth_provider, excluded.auth_provider);
  return new;
end $$;

-- Keep the email in step when it's added or changed later (e.g. a phone account links Google).
create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id and email is distinct from lower(new.email);
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (new.email is distinct from old.email)
  execute function public.sync_profile_email();

-- Fill in everyone who signed up before this migration.
update public.profiles p set
  email = lower(u.email),
  auth_provider = coalesce(p.auth_provider, u.raw_app_meta_data->>'provider'),
  created_at = coalesce(u.created_at, p.created_at),
  full_name = coalesce(p.full_name, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name')
from auth.users u
where u.id = p.id;
