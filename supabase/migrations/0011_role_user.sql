-- Rename the 'dancer' role to 'user'. New sign-ups get 'user'.
-- Safe to run more than once. The app accepts both names, so it can run before or after the deploy.

alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'user' where role = 'dancer';
alter table public.profiles add constraint profiles_role_check check (role in ('user', 'studio', 'admin'));
alter table public.profiles alter column role set default 'user';
