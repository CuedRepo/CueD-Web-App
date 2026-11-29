-- Each studio's refund policy, and a snapshot of what the dancer agreed to on every booking.
-- Safe to run more than once.

alter table public.studios
  add column if not exists refund_policy text,
  add column if not exists refund_policy_preset text;

alter table public.studios drop constraint if exists studios_refund_policy_len;
alter table public.studios add constraint studios_refund_policy_len check (refund_policy is null or length(refund_policy) <= 1500);
alter table public.studios drop constraint if exists studios_refund_policy_preset_check;
alter table public.studios add constraint studios_refund_policy_preset_check
  check (refund_policy_preset is null or refund_policy_preset in ('no_refunds', '24h_full', '48h_full', 'custom'));

-- The exact policy text shown at checkout, and when the dancer ticked "I agree".
-- Studios editing their policy later never changes these.
alter table public.bookings
  add column if not exists policy_text text,
  add column if not exists policy_accepted_at timestamptz;

-- Public column grant (same list as 0003/0009, plus the two policy columns).
-- notify_email, payout_account_id and login_email stay private.
revoke select on public.studios from anon, authenticated;
grant select (id, slug, name, city_id, area, instagram, website, description, created_at, address, lat, lng,
              refund_policy, refund_policy_preset)
  on public.studios to anon, authenticated;

-- Studios set their own policy. The studio comes from the caller's profile, never from the client.
create or replace function public.update_my_studio_policy(p_preset text, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select studio_id into sid from profiles where id = auth.uid() and role = 'studio';
  if sid is null then raise exception 'not a studio account'; end if;
  if p_preset is not null and p_preset not in ('no_refunds', '24h_full', '48h_full', 'custom') then
    raise exception 'unknown policy preset';
  end if;
  update studios
     set refund_policy_preset = p_preset,
         refund_policy = case when p_preset = 'custom' then nullif(left(trim(p_text), 1500), '') else null end
   where id = sid;
end $$;
revoke execute on function public.update_my_studio_policy(text, text) from public, anon;
grant execute on function public.update_my_studio_policy(text, text) to authenticated;
