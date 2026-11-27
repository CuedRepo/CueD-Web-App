# Dancers WKND

Every dance workshop in Bengaluru in one place. Dancers filter by date, style, studio, choreographer and level, then book on the studio's official registration page. Studios sign in to list workshops, and an admin approves each listing before it goes live.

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
2. In the SQL editor, run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.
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

## How listings flow

1. A studio member signs in and submits a workshop at `/submit`. It is saved as `pending`.
2. An admin checks it against the studio's own post at `/admin` and approves or rejects it.
3. Approved workshops appear on the home page and the studio's page, with a **Verified** badge.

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
| `/submit` | Listing form for studio accounts |
| `/admin` | Review queue for admins |
