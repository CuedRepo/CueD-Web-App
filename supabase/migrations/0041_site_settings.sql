-- Site-wide switches the cueD admin can flip from the admin page, without a redeploy.
--
--   site_settings   one row per switch: key, value (jsonb), when and by whom it was last changed.
--   phone_signin    SMS sign-in on the login page. Starts off (false): each text costs money and needs an SMS provider
--                   in Supabase plus India DLT registration. Admin → Sign-in options turns it on.
--
-- Anyone can read the switches (the login page reads them for signed-out visitors; they hold nothing private).
-- Only server code writes them (service role, after its own admin check). Safe to run more than once.

create table if not exists public.site_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.site_settings enable row level security;
drop policy if exists site_settings_read on public.site_settings;
create policy site_settings_read on public.site_settings for select to anon, authenticated using (true);
revoke insert, update, delete on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant all on public.site_settings to service_role;

insert into public.site_settings (key, value) values ('phone_signin', 'false'::jsonb)
on conflict (key) do nothing;
