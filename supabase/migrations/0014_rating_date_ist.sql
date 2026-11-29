-- The "rating last updated" date uses the Bengaluru date, not the UTC date
-- (a rating saved between midnight and 5:30am IST was dated the day before). Safe to run more than once.

create or replace function public.update_my_studio_profile(
  p_about text, p_phone text, p_whatsapp text, p_hours text, p_google_maps_url text,
  p_google_rating numeric, p_google_review_count int, p_facilities text[], p_cover_image_url text)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select studio_id into sid from profiles where id = auth.uid() and role = 'studio';
  if sid is null then raise exception 'not a studio account'; end if;
  update studios set
    about = p_about, phone = p_phone, whatsapp = p_whatsapp, hours = p_hours, google_maps_url = p_google_maps_url,
    rating_updated_at = case
      when p_google_rating is null then null
      when google_rating is distinct from p_google_rating or google_review_count is distinct from p_google_review_count
        then (now() at time zone 'Asia/Kolkata')::date
      else rating_updated_at end,
    google_rating = p_google_rating, google_review_count = p_google_review_count,
    facilities = coalesce(p_facilities, '{}'), cover_image_url = p_cover_image_url
  where id = sid;
end $$;
revoke execute on function public.update_my_studio_profile(text, text, text, text, text, numeric, int, text[], text) from public, anon;
grant execute on function public.update_my_studio_profile(text, text, text, text, text, numeric, int, text[], text) to authenticated;
