-- Link counts (28 Dec 2026): which Instagram post or story link brought people to cueD, and how many of them then
-- tapped Book. First-party and anonymous: no cookies, no IP address, no device id. The link's source and campaign
-- (utm_source / utm_campaign, e.g. ?utm_source=instagram&utm_campaign=riya-reel) are kept for the browser tab's
-- session only, in sessionStorage, and sent with each event. Admin → Links shows the totals.
create table if not exists public.link_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('visit', 'book_click', 'booking_started', 'booking_done')),
  source text not null check (length(source) between 1 and 60),
  campaign text check (length(campaign) <= 80),
  workshop_id uuid,
  studio_slug text check (length(studio_slug) <= 80)
);
create index if not exists link_events_at on public.link_events (at desc);
alter table public.link_events enable row level security;
grant all on public.link_events to service_role;
