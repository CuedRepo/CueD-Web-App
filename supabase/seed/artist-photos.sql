-- Artist photos (docs/artist-photos): sets choreographers.photo_url for artists who have none yet, matched by name
-- (any case, extra spaces ignored). Workshop cards already fall back to the artist's photo when a workshop has no
-- poster (lib/studio-profile.ts cardImage), so this is all that's needed. Never overwrites a photo an artist or admin
-- already set. Run by hand in the Supabase SQL editor after the deploy that serves /artist-photos/*.jpg.
-- Undo: update public.choreographers set photo_url = null where photo_url like 'https://www.getcued.in/artist-photos/%';

with photos(name, url) as (values
  ('Abhi Badarshahi', 'https://www.getcued.in/artist-photos/abhi-badarshahi.jpg'),
  ('Abhishek Vernekar', 'https://www.getcued.in/artist-photos/abhishek-vernekar.jpg'),
  ('Adib', 'https://www.getcued.in/artist-photos/adib.jpg'),
  ('Adib Khan', 'https://www.getcued.in/artist-photos/adib.jpg'),
  ('Alexander Noel', 'https://www.getcued.in/artist-photos/alexander-noel.jpg'),
  ('Noel Alexander', 'https://www.getcued.in/artist-photos/alexander-noel.jpg'),
  ('Ankit & Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg'),
  ('Ankit + Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg'),
  ('Ankit and Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg'),
  ('Ankit x Riya', 'https://www.getcued.in/artist-photos/ankit-and-riya.jpg'),
  ('Anvi Shetty', 'https://www.getcued.in/artist-photos/anvi-shetty.jpg'),
  ('Ashish Lama', 'https://www.getcued.in/artist-photos/ashish-lama.jpg'),
  ('Bhaskar', 'https://www.getcued.in/artist-photos/bhaskar.jpg'),
  ('Bhaskar Suresh', 'https://www.getcued.in/artist-photos/bhaskar.jpg'),
  ('Cherry', 'https://www.getcued.in/artist-photos/cherry.jpg'),
  ('Enette D''Souza', 'https://www.getcued.in/artist-photos/enette-dsouza.jpg'),
  ('Enette Dsouza', 'https://www.getcued.in/artist-photos/enette-dsouza.jpg'),
  ('Enette DSouza', 'https://www.getcued.in/artist-photos/enette-dsouza.jpg'),
  ('Harsh Bhagchandani', 'https://www.getcued.in/artist-photos/harsh-bhagchandani.jpg'),
  ('Harsh Kumar', 'https://www.getcued.in/artist-photos/harsh-kumar.jpg'),
  ('Jordan Yashazvi', 'https://www.getcued.in/artist-photos/jordan-yashazvi.jpg'),
  ('Junaid Sharif', 'https://www.getcued.in/artist-photos/junaid-sharif.jpg'),
  ('Komal Mawani', 'https://www.getcued.in/artist-photos/komal-mawani.jpg'),
  ('Kunal Pal', 'https://www.getcued.in/artist-photos/kunal-pal.jpg'),
  ('Leonel Sequeira', 'https://www.getcued.in/artist-photos/leonel-sequeira.jpg'),
  ('Leonel Sequeria', 'https://www.getcued.in/artist-photos/leonel-sequeira.jpg'),
  ('Noel', 'https://www.getcued.in/artist-photos/noel.jpg'),
  ('Om Tarphe', 'https://www.getcued.in/artist-photos/om-tarphe.jpg'),
  ('Omkar Dhomase', 'https://www.getcued.in/artist-photos/omkar-dhomase.jpg'),
  ('Pranay Theerdhala', 'https://www.getcued.in/artist-photos/pranay-theerdhala.jpg'),
  ('Prateek Shettigar', 'https://www.getcued.in/artist-photos/prateek-shettigar.jpg'),
  ('Rudra Barve', 'https://www.getcued.in/artist-photos/rudra-barve.jpg'),
  ('Sagar Chand', 'https://www.getcued.in/artist-photos/sagar-chand.jpg'),
  ('Sahil', 'https://www.getcued.in/artist-photos/sahil.jpg'),
  ('Sanchali', 'https://www.getcued.in/artist-photos/sanchali.jpg'),
  ('Sanket Panchal', 'https://www.getcued.in/artist-photos/sanket-panchal.jpg'),
  ('Sayture', 'https://www.getcued.in/artist-photos/sayture.jpg'),
  ('Shazeb Sheikh', 'https://www.getcued.in/artist-photos/shazeb-sheikh.jpg'),
  ('Shreyas Amin', 'https://www.getcued.in/artist-photos/shreyas-amin.jpg'),
  ('Simran Jat', 'https://www.getcued.in/artist-photos/simran-jat.jpg'),
  ('Simran Jatt', 'https://www.getcued.in/artist-photos/simran-jat.jpg'),
  ('Sonali Bhadauria', 'https://www.getcued.in/artist-photos/sonali-bhadauria.jpg'),
  ('Trishala', 'https://www.getcued.in/artist-photos/trishala.jpg'),
  ('Varsha Rajesh', 'https://www.getcued.in/artist-photos/varsha-rajesh.jpg'),
  ('Vikas Paudel', 'https://www.getcued.in/artist-photos/vikas-paudel.jpg'),
  ('Vipul Devrani', 'https://www.getcued.in/artist-photos/vipul-devrani.jpg')
)
update public.choreographers c
set photo_url = p.url, updated_at = now()
from photos p
where c.photo_url is null
  and lower(regexp_replace(trim(c.name), '\s+', ' ', 'g')) = lower(p.name)
returning c.name, c.photo_url;
