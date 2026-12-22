-- "Almost full" emails (22 Dec 2026): who was told about which workshop, so each person hears once per workshop.
-- Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.seat_alerts_sent (
  subscriber_id uuid not null references public.alert_subscribers(id) on delete cascade,
  workshop_id uuid not null references public.workshops(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (subscriber_id, workshop_id)
);
create index if not exists seat_alerts_sent_at_idx on public.seat_alerts_sent (sent_at desc);
alter table public.seat_alerts_sent enable row level security;
-- No public access: only the server (service role) reads and writes it.
grant all on public.seat_alerts_sent to service_role;
