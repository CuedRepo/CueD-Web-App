-- Fix for 0041: the server (service role) had no access to site_settings on this project, where new tables don't get
-- the default grants, so the admin page kept saying "Run migration 0041" and the switch couldn't save.
-- 0041 now includes this line too. Safe to run more than once.

grant all on public.site_settings to service_role;
grant select on public.site_settings to anon, authenticated;
