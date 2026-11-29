-- Fix: studios couldn't delete an unused coupon. The delete rule looked at coupon_redemptions, whose own
-- access rule looks back at coupons, and Postgres refuses that loop ("infinite recursion detected in policy").
-- The "has this coupon been used?" check now runs in a small security-definer function instead, which
-- reads redemptions without going through their access rules. Safe to run more than once.

create or replace function public.coupon_is_used(p_coupon uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from coupon_redemptions where coupon_id = p_coupon);
$$;
revoke execute on function public.coupon_is_used(uuid) from public, anon;
grant execute on function public.coupon_is_used(uuid) to authenticated;

drop policy if exists "studios delete unused coupons" on public.coupons;
create policy "studios delete unused coupons" on public.coupons for delete
  using (
    (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'studio' and p.studio_id = coupons.studio_id))
    and not public.coupon_is_used(coupons.id));
