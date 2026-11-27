-- Song, capacity, choreo video, dancer interest and trending.

alter table public.workshops
  add column song text,
  add column video_url text,                -- Instagram post or reel of the artist's choreography
  add column capacity int check (capacity > 0),
  add column seats_filled int not null default 0 check (seats_filled >= 0);

-- Studio accounts are linked by an admin, so their listings go live straight away.
-- Admins can still hide a listing by setting status = 'rejected'.
alter table public.workshops alter column status set default 'approved';
drop policy "studio members submit for their studio" on public.workshops;
create policy "studio members add workshops for their studio" on public.workshops for insert
  with check (
    submitted_by = auth.uid()
    and (
      public.is_admin()
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshops.studio_id)
    )
  );
create policy "studio members update their studio's workshops" on public.workshops for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshops.studio_id))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshops.studio_id));
create policy "studio members see their studio's workshops" on public.workshops for select
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = workshops.studio_id));

-- "Interested" taps from dancers. No sign-in needed: the browser keeps a random id so one device counts once.
create table public.interests (
  workshop_id uuid not null references public.workshops(id) on delete cascade,
  client_id text not null check (length(client_id) between 8 and 64),
  created_at timestamptz not null default now(),
  primary key (workshop_id, client_id)
);
alter table public.interests enable row level security;
-- No direct access; only through the functions below.

create function public.toggle_interest(p_workshop uuid, p_client text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from workshops where id = p_workshop and status = 'approved') then
    raise exception 'workshop not found';
  end if;
  delete from interests where workshop_id = p_workshop and client_id = p_client;
  if found then return false; end if;
  insert into interests (workshop_id, client_id) values (p_workshop, p_client);
  return true;
end $$;
grant execute on function public.toggle_interest(uuid, text) to anon, authenticated;

-- Per-workshop counts. Trending: 10+ interested in the last 48 hours, or 80%+ full within a week of the date.
create view public.workshop_stats with (security_invoker = false) as
select
  w.id as workshop_id,
  count(i.*)::int as interested,
  count(i.*) filter (where i.created_at > now() - interval '48 hours')::int as interested_48h,
  (
    count(i.*) filter (where i.created_at > now() - interval '48 hours') >= 10
    or (w.capacity is not null and w.seats_filled >= 0.8 * w.capacity and w.starts_at < now() + interval '7 days')
  ) as trending
from public.workshops w
left join public.interests i on i.workshop_id = w.id
where w.status = 'approved'
group by w.id;
grant select on public.workshop_stats to anon, authenticated;
