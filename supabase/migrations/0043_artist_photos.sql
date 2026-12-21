-- Artist photo database: one face per artist name, used as a workshop's card image when it has no poster and its
-- artist record has no photo (imports only set the artist's name). Admin → Artists → Artist photos adds and replaces them;
-- uploads go to the workshop-media bucket under artist-photos/. Lookup key = the name trimmed, single-spaced, lower case
-- (lib/artist-photos.ts nameKey). Seeded with the 36-photo library from PR 65 (public/artist-photos), so every photo is
-- listed in one place. This project doesn't grant new tables to the API roles by default, so the grants are explicit.

create table if not exists public.artist_photos (
  name_key   text primary key check (name_key = lower(regexp_replace(btrim(name_key), '\s+', ' ', 'g')) and name_key <> ''),
  name       text not null,
  photo_url  text not null check (photo_url like 'https://%'),
  source     text not null default 'upload',
  updated_at timestamptz not null default now()
);

alter table public.artist_photos enable row level security;
drop policy if exists artist_photos_read on public.artist_photos;
create policy artist_photos_read on public.artist_photos for select to anon, authenticated using (true);

grant all on public.artist_photos to service_role;
grant select on public.artist_photos to anon, authenticated;

insert into public.artist_photos (name_key, name, photo_url, source) values
  ('abhi badarshahi', 'Abhi Badarshahi', 'https://www.getcued.in/artist-photos/abhi-badarshahi.jpg', 'library'),
  ('abhishek vernekar', 'Abhishek Vernekar', 'https://www.getcued.in/artist-photos/abhishek-vernekar.jpg', 'library'),
  ('adib', 'Adib', 'https://www.getcued.in/artist-photos/adib.jpg', 'library'),
  ('adib khan', 'Adib Khan', 'https://www.getcued.in/artist-photos/adib.jpg', 'library'),
  ('alexander noel', 'Alexander Noel', 'https://www.getcued.in/artist-photos/alexander-noel.jpg', 'library'),
  ('noel alexander', 'Noel Alexander', 'https://www.getcued.in/artist-photos/alexander-noel.jpg', 'library'),
  ('ankit & riya', 'Ankit & Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg', 'library'),
  ('ankit + riya', 'Ankit + Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg', 'library'),
  ('ankit and riya', 'Ankit and Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg', 'library'),
  ('ankit x riya', 'Ankit x Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg', 'library'),
  ('anvi shetty', 'Anvi Shetty', 'https://www.getcued.in/artist-photos/anvi-shetty.jpg', 'library'),
  ('ashish lama', 'Ashish Lama', 'https://www.getcued.in/artist-photos/ashish-lama.jpg', 'library'),
  ('bhaskar', 'Bhaskar', 'https://www.getcued.in/artist-photos/bhaskar.jpg', 'library'),
  ('bhaskar suresh', 'Bhaskar Suresh', 'https://www.getcued.in/artist-photos/bhaskar.jpg', 'library'),
  ('cherry', 'Cherry', 'https://www.getcued.in/artist-photos/cherry.jpg', 'library'),
  ('enette d''souza', 'Enette D''Souza', 'https://www.getcued.in/artist-photos/enette-dsouza.jpg', 'library'),
  ('enette dsouza', 'Enette Dsouza', 'https://www.getcued.in/artist-photos/enette-dsouza.jpg', 'library'),
  ('enette dsouza', 'Enette DSouza', 'https://www.getcued.in/artist-photos/enette-dsouza.jpg', 'library'),
  ('harsh bhagchandani', 'Harsh Bhagchandani', 'https://www.getcued.in/artist-photos/harsh-bhagchandani.jpg', 'library'),
  ('harsh kumar', 'Harsh Kumar', 'https://www.getcued.in/artist-photos/harsh-kumar.jpg', 'library'),
  ('jordan yashazvi', 'Jordan Yashazvi', 'https://www.getcued.in/artist-photos/jordan-yashazvi.jpg', 'library'),
  ('junaid sharif', 'Junaid Sharif', 'https://www.getcued.in/artist-photos/junaid-sharif.jpg', 'library'),
  ('komal mawani', 'Komal Mawani', 'https://www.getcued.in/artist-photos/komal-mawani.jpg', 'library'),
  ('kunal pal', 'Kunal Pal', 'https://www.getcued.in/artist-photos/kunal-pal.jpg', 'library'),
  ('leonel sequeira', 'Leonel Sequeira', 'https://www.getcued.in/artist-photos/leonel-sequeira.jpg', 'library'),
  ('leonel sequeria', 'Leonel Sequeria', 'https://www.getcued.in/artist-photos/leonel-sequeira.jpg', 'library'),
  ('noel', 'Noel', 'https://www.getcued.in/artist-photos/noel.jpg', 'library'),
  ('om tarphe', 'Om Tarphe', 'https://www.getcued.in/artist-photos/om-tarphe.jpg', 'library'),
  ('omkar dhomase', 'Omkar Dhomase', 'https://www.getcued.in/artist-photos/omkar-dhomase.jpg', 'library'),
  ('pranay theerdhala', 'Pranay Theerdhala', 'https://www.getcued.in/artist-photos/pranay-theerdhala.jpg', 'library'),
  ('prateek shettigar', 'Prateek Shettigar', 'https://www.getcued.in/artist-photos/prateek-shettigar.jpg', 'library'),
  ('rudra barve', 'Rudra Barve', 'https://www.getcued.in/artist-photos/rudra-barve.jpg', 'library'),
  ('sagar chand', 'Sagar Chand', 'https://www.getcued.in/artist-photos/sagar-chand.jpg', 'library'),
  ('sahil', 'Sahil', 'https://www.getcued.in/artist-photos/sahil.jpg', 'library'),
  ('sanchali', 'Sanchali', 'https://www.getcued.in/artist-photos/sanchali.jpg', 'library'),
  ('sanket panchal', 'Sanket Panchal', 'https://www.getcued.in/artist-photos/sanket-panchal.jpg', 'library'),
  ('sayture', 'Sayture', 'https://www.getcued.in/artist-photos/sayture.jpg', 'library'),
  ('shazeb sheikh', 'Shazeb Sheikh', 'https://www.getcued.in/artist-photos/shazeb-sheikh.jpg', 'library'),
  ('shreyas amin', 'Shreyas Amin', 'https://www.getcued.in/artist-photos/shreyas-amin.jpg', 'library'),
  ('simran jat', 'Simran Jat', 'https://www.getcued.in/artist-photos/simran-jat.jpg', 'library'),
  ('simran jatt', 'Simran Jatt', 'https://www.getcued.in/artist-photos/simran-jat.jpg', 'library'),
  ('sonali bhadauria', 'Sonali Bhadauria', 'https://www.getcued.in/artist-photos/sonali-bhadauria.jpg', 'library'),
  ('trishala', 'Trishala', 'https://www.getcued.in/artist-photos/trishala.jpg', 'library'),
  ('varsha rajesh', 'Varsha Rajesh', 'https://www.getcued.in/artist-photos/varsha-rajesh.jpg', 'library'),
  ('vikas paudel', 'Vikas Paudel', 'https://www.getcued.in/artist-photos/vikas-paudel.jpg', 'library'),
  ('vipul devrani', 'Vipul Devrani', 'https://www.getcued.in/artist-photos/vipul-devrani.jpg', 'library')
on conflict (name_key) do nothing;
