-- Follow an artist: dancers leave an email on an artist's page (/artists/<slug>, no login) and get an email when that
-- artist has a new workshop on cueD (lib/alerts-server.ts sendFollowAlerts, run by the daily alerts cron).
-- The email identity is the alert list (alert_subscribers, 0036): one row and one unsubscribe link per email.
-- Following alone doesn't sign anyone up for the daily "every new workshop" digest: that's alert_subscribers.digest.
-- Safe to run more than once.

alter table public.alert_subscribers add column if not exists digest boolean not null default true;

create table if not exists public.artist_follows (
  subscriber_id uuid not null references public.alert_subscribers(id) on delete cascade,
  name_key text not null check (name_key = lower(name_key) and length(name_key) between 1 and 160),  -- lib/artist-photos.ts nameKey
  name text not null check (length(trim(name)) between 1 and 160),                                   -- as shown when they followed
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,    -- the follow email covers workshops added after this (or after created_at)
  primary key (subscriber_id, name_key)
);
create index if not exists artist_follows_name_idx on public.artist_follows (name_key);

-- Emails are private: no policies, so only the service role (server code) can read or write.
alter table public.artist_follows enable row level security;
revoke all on public.artist_follows from anon, authenticated;
-- New tables get no API grants by default on this project, so the service role needs them spelled out.
grant all on public.artist_follows to service_role;
grant all on public.alert_subscribers to service_role;

-- Check: the table exists with row level security on, and service_role can write it.
select relname, relrowsecurity from pg_class where relname = 'artist_follows';
select privilege_type from information_schema.role_table_grants where grantee = 'service_role' and table_name = 'artist_follows' and privilege_type = 'INSERT';
