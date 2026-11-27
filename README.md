# Dancers WKND

API docs for the website and Android/iOS apps: [docs/API.md](docs/API.md)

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
2. In the SQL editor, run the files in `supabase/migrations/` in order (0001, 0002, 0003), then `supabase/seed.sql`.
3. Copy `.env.example` to `.env.local` and fill in the keys (see below).
4. In Authentication > URL configuration, add `http://localhost:3000/auth/callback` (and your production URL) as a redirect URL.
5. In Authentication > Providers, turn on Google and add your Google OAuth client ids: one Web client, plus the Android and iOS ids for the apps. Keep Email on, and in Email Templates > Magic Link include `{{ .Token }}`, so the apps can use the 6-digit code.

Anyone can make a dancer account (it's optional, and guests can still book). Studio tools only open for accounts an admin has linked to a studio (see "Link a studio account").

### Environment variables

| Variable | What it's for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Database and sign-in |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only. Writes bookings and confirms payments. |
| `NEXT_PUBLIC_SITE_URL` | Links in sign-in emails |
| `PAYMENT_PROVIDER` | `razorpay` (default) or `cashfree` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Payments (use test keys first) |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook at `/api/razorpay/webhook` for the events `payment.captured` and `order.paid` |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV` | Only if `PAYMENT_PROVIDER=cashfree`. Webhook: `/api/cashfree/webhook` |
| `PLATFORM_FEE_PERCENT` | Optional commission kept before paying studios (default 0) |
| `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL` | Optional. Emails each studio about new bookings. |

Without Razorpay keys, or for a studio without a payout account, bookings run in **test mode**: no money is taken, and they're marked "Test" on the dashboard.

### Add a studio

1. The studio owner signs in once (Google or email).
2. Link the account to the studio in SQL (below).
3. Once the studio is onboarded as a Razorpay Route linked account, save its account id:

```sql
update studios set payout_account_id = 'acc_XXXXXXXX' where slug = 'vins-dance-co';
```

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

- **Book in-site:** dancers tap Book, enter their name, phone and email, and pay by UPI, card or netbanking. No account needed. The studio sees the registration on its dashboard straight away and gets an email.
- **Maps:** the Studios page shows every studio on a map with directions. Studios set their own pin from the dashboard.

- Workshops grouped **by week** (This week, Next week, Week of …), with the week's artists and studios summarised at the top of each week.
- Each card shows the artist, **song**, studio, style, level, price, and **how full it is** (spots filled out of capacity).
- **Interested** button: dancers tap it without signing in; one count per device.
- **Trending**: 10+ dancers marked interested in the last 48 hours, or 80%+ full within a week of the date. The top 5 show in a "Trending now" box.
- **Watch choreo**: plays the artist's Instagram post or reel right on the card. Until a studio adds one, a sample video (`public/choreo-sample.mp4`) plays.

## How listings flow

1. An admin links a studio's email account to the studio (SQL above).
2. The studio signs in at **For studios** (`/studio`), adds workshops, sees registrations and revenue, updates spots filled, and sets its address, map pin and booking email. Listings go live immediately.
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
