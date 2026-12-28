-- Limits on emails strangers can trigger (28 Dec 2026): alert sign-up and Follow welcomes, sign-in codes and reset
-- links. One row per email sent, keyed by the visitor (a hash of their IP, never the IP itself) and by the address;
-- lib/email-limit.ts counts recent rows. Rows older than a day are removed as new ones come in. Run once in the
-- Supabase SQL editor. Safe to run again. Until it's run, the limits are off and everything works as before.
create table if not exists public.email_limits (
  id bigint generated always as identity primary key,
  key text not null check (length(key) between 3 and 300),
  at timestamptz not null default now()
);
create index if not exists email_limits_key_at_idx on public.email_limits (key, at desc);
alter table public.email_limits enable row level security;
-- No public access: only the server (service role) reads and writes it.
grant all on public.email_limits to service_role;

-- Confirm by email (28 Dec 2026): alert sign-ups and follows get digest, follow and "almost full" emails only after
-- the person taps "Confirm" in the first email, so addresses typed in by bots or strangers are never mailed again.
-- Existing rows start unconfirmed. To keep sending to people you know signed up themselves, confirm them by hand,
-- for example everyone who signed up before a date (look at sign-ups by day first; see the PR):
--   update public.alert_subscribers set confirmed_at = now() where confirmed_at is null and created_at < '2026-12-20';
alter table public.alert_subscribers add column if not exists confirmed_at timestamptz;
