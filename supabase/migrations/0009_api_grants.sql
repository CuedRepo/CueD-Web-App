-- Newer Supabase projects can be created without exposing new tables and functions to the
-- Data API automatically. The site then fails with "permission denied" for anonymous visitors.
-- These grants restore Supabase's standard access. Row-level security still decides which
-- rows each person can read or change, exactly as before. Safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- Keep the private parts private again (same rules as 0003).
revoke select on public.studios from anon, authenticated;
grant select (id, slug, name, city_id, area, instagram, website, description, created_at, address, lat, lng)
  on public.studios to anon, authenticated;
revoke execute on function public.settle_booking(uuid, public.booking_status, text) from public, anon, authenticated;
