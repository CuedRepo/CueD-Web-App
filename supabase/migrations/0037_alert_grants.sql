-- Fix for 0036: lets server code (the service role) read and write the alert tables. Newer Supabase projects don't
-- grant new tables to the API roles automatically, so without this every sign-up failed ("Couldn't sign you up").
-- Safe to run more than once.
grant all on public.alert_subscribers, public.alert_digests to service_role;

-- Check: service_role has INSERT and SELECT on both tables.
select table_name, privilege_type from information_schema.role_table_grants
where grantee = 'service_role' and table_name in ('alert_subscribers', 'alert_digests') and privilege_type in ('INSERT', 'SELECT')
order by 1, 2;
