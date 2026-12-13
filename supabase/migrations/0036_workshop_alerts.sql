-- Workshop alerts: dancers leave an email (no login) and get one digest a day of newly added workshops, only on
-- days with something new (lib/alerts-server.ts, cron /api/cron/alerts-digest). Every email carries a one-tap
-- unsubscribe link with the subscriber's own token. Safe to run more than once.

create table if not exists public.alert_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) <= 254),
  token uuid not null unique default gen_random_uuid(),  -- secret in the unsubscribe link
  source text,                                           -- where they signed up: 'home', 'studio:vins-dance-co'
  created_at timestamptz not null default now(),
  unsubscribed_at timestamptz,                           -- null = subscribed; signing up again clears it
  last_sent_at timestamptz
);
create index if not exists alert_subscribers_active_idx on public.alert_subscribers (created_at) where unsubscribed_at is null;

-- One row per digest run, for the admin page and to know where the next digest starts.
create table if not exists public.alert_digests (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  since timestamptz not null,       -- workshops added after this were included
  workshops int not null default 0,
  recipients int not null default 0,
  sent int not null default 0,
  failed int not null default 0,
  ok boolean not null default false, -- someone got it, or there was nothing to send; the next digest starts here
  error text
);

-- Emails are private: no policies, so only the service role (server code) can read or write either table.
alter table public.alert_subscribers enable row level security;
alter table public.alert_digests enable row level security;
revoke all on public.alert_subscribers from anon, authenticated;
revoke all on public.alert_digests from anon, authenticated;
-- New tables get no API grants by default on newer Supabase projects, so the server's service role needs them spelled out.
grant all on public.alert_subscribers, public.alert_digests to service_role;

-- Check: both tables exist with row level security on.
select relname, relrowsecurity from pg_class where relname in ('alert_subscribers', 'alert_digests');
