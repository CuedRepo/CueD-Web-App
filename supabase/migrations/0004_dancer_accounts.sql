-- Optional dancer accounts (Google or email sign-in). Guests can still book without one.

alter table public.profiles
  add column full_name text,
  add column phone text,
  add column age int check (age between 5 and 100),
  add column avatar_url text,
  add column favourite_styles text[] not null default '{}';

alter table public.bookings add column user_id uuid references auth.users(id) on delete set null;
create index bookings_user_idx on public.bookings (user_id, created_at desc);

-- Fill name and photo from Google on sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url')
  on conflict do nothing;
  return new;
end $$;

-- Dancers see their own bookings.
create policy "users read their own bookings" on public.bookings for select using (user_id = auth.uid());

-- Anyone signed in edits their own profile details, never their role or studio link.
create function public.update_my_profile(p_full_name text, p_phone text, p_age int, p_favourite_styles text[])
returns void language sql security definer set search_path = public as $$
  update profiles set full_name = p_full_name, phone = p_phone, age = p_age, favourite_styles = coalesce(p_favourite_styles, '{}')
  where id = auth.uid();
$$;
grant execute on function public.update_my_profile(text, text, int, text[]) to authenticated;
