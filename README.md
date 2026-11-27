# Dancers WKND

Every dance workshop in Bengaluru in one place. Dancers filter by date, style, studio, choreographer and level, then book on the studio's official registration page. Studios sign in to add workshops (artist, song, date, time, capacity, choreography video) and keep spots filled up to date. Listings go live straight away, and an admin can hide any that look wrong.

## Stack

- **Next.js 15** (App Router, server actions)
- **Supabase**: Postgres database, row-level security, and email sign-in links
- Hosting: any Node host; Vercel's free plan works out of the box

## Run it locally

```bash
npm install
npm run dev
```

Without Supabase keys the site runs on built-in **sample data** (real studio names, placeholder workshops), and sign-in is turned off.

## Connect Supabase

1. Create a project at supabase.com.
2. In the SQL editor, run `supabase/migrations/0001_init.sql`, then `0002_weekly_view.sql`, then `supabase/seed.sql`.
3. Copy `.env.example` to `.env.local` and fill in the URL and anon key from Settings > API.
4. In Authentication > URL configuration, add `http://localhost:3000/auth/callback` (and your production URL) as a redirect URL.

### Make yourself an admin

Sign in once through `/login`, then run in the SQL editor:

```sql
update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
```

### Link a studio account

```sql
update profiles
set role = 'studio', studio_id = (select id from studios where slug = 'vins-dance-co')
where id = (select id from auth.users where email = 'studio@example.com');
```

## What dancers see

- Workshops grouped **by week** (This week, Next week, Week of …), with the week's artists and studios summarised at the top of each week.
- Each card shows the artist, **song**, studio, style, level, price, and **how full it is** (spots filled out of capacity).
- **Interested** button: dancers tap it without signing in; one count per device.
- **Trending**: 10+ dancers marked interested in the last 48 hours, or 80%+ full within a week of the date. The top 5 show in a "Trending now" box.
- **Watch choreo**: plays the artist's Instagram post or reel right on the card, so dancers don't need to open Instagram.

## How listings flow

1. An admin links a studio's email account to the studio (SQL above).
2. The studio signs in at **Studio login** (`/studio`), adds workshops at `/submit`, and updates spots filled from the dashboard. Listings go live immediately.
3. The admin sees every listing at `/admin` and can hide or restore any of them.

Sample rows are flagged `is_sample` and show a **Sample** badge. Remove them when real listings arrive:

```sql
delete from workshops where is_sample;
```

## Pages

| Path | What it is |
| --- | --- |
| `/` | All upcoming workshops with search and filters (filters are kept in the URL, so a filtered view can be shared) |
| `/studios`, `/studios/[slug]` | Studio directory and each studio's workshops |
| `/login` | Email sign-in link |
| `/studio` | Studio dashboard: their workshops, interest counts, update spots filled |
| `/submit` | Add a workshop (artist, song, date, time, capacity, video link) |
| `/admin` | All listings, with hide and restore |
