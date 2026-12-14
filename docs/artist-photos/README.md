# Artist photo library

Photos of choreographers, used as a workshop's card image when the workshop has no poster.

- **Photos:** `public/artist-photos/<slug>.jpg`, served at `https://www.getcued.in/artist-photos/<slug>.jpg`. Portrait
  4:5 (max 800x1000), cropped so the face sits in the upper middle: cards crop to a wide 4:3 frame from the centre.
- **Sources:** `artists.json` has, for every photo, the artist's name, the original image URL, where it came from and
  the licence status. Everything here so far comes from the studios' own websites (Dance Inn, Rtribe, Vins Dance Co),
  from images they publish to promote that artist's workshop.
- **Missing:** `not-found.md` lists the artists with no photo yet and why.
- **Into the database:** run `supabase/seed/artist-photos.sql` in the Supabase SQL editor. It fills
  `choreographers.photo_url` only where it is empty, by name. `lib/studio-profile.ts` `cardImage()` already uses the
  artist photo when `poster_url` is empty.

## Permission

None of these photos is licensed to cueD. They are the artists' and studios' promotional images. Before using one on
a cueD poster or social post, get the artist's or studio's OK (a WhatsApp "yes" is enough to keep on record), and
swap in any photo the artist sends. To take one down: delete the file and its row in `artists.json`, and set that
artist's `photo_url` to null.
