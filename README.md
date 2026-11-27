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
5. In Authentication > Providers:
   - **Google:** add your OAuth client ids: one Web client, plus the Android and iOS ids for the apps.
   - **Apple:** add your Services ID, key and team ID. The App Store requires Sign in with Apple in any iOS app that offers Google sign-in.
   - **Email:** keep it on. In Email Templates > Magic Link include `{{ .Token }}` so the email carries the 6-digit code as well as the link.
   - **Phone (optional):** connect an SMS provider (Twilio, MessageBird, Vonage or Textlocal) to let dancers sign in with a code sent to their phone.

### Who signs in where

Everyone uses **Sign in** (`/login`):

- **Dancers** (optional; guests can always book): Google, Apple, or a one-time code by email or phone. On `/me` they edit their profile, connect more sign-in methods, sign out of all devices, or delete their account.
- **Studios** (Studio tab): the username is the studio's name. Each studio login sees only that studio's workshops, registrations and payouts (enforced by row-level security). Studios change their password, or sign out everywhere, under My studio → Account & security. "Forgot password?" emails a reset link.
- **Site admin** (link at the bottom of the sign-in box): your own Google account or email, with the admin role. Opens `/admin`, the platform overview.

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

### Add studio logins

Run migration `0005_logins_admin.sql`, then list each studio's email (where its reset links go) in a file and run:

```bash
echo '{ "vins-dance-co": "owner@vins.example", "dna": "hello@dna.example", "dance-in": "team@dancein.example", "rtribe": "studio@rtribe.example" }' > studio-logins.json
node scripts/create-studio-logins.mjs studio-logins.json --admin you@example.com
```

Each studio starts with its own name as both username and password (for example `DNA` / `DNA`) and should change it after first sign-in. Re-running the script resets those passwords. `--admin` gives your account the site-admin role (sign in once first). Don't commit `studio-logins.json`.

Once the studio is onboarded as a Razorpay Route linked account, save its account id:

```sql
update studios set payout_account_id = 'acc_XXXXXXXX' where slug = 'vins-dance-co';
```

Or make yourself admin by hand after signing in once:

```sql
update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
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

1. The admin creates the studio's login (script above).
2. The studio signs in under **Sign in → Studio**, opens **My studio** (`/studio`), adds workshops, sees registrations and revenue, updates spots filled, and sets its address, map pin and booking email. Listings go live immediately.
3. The site admin sees the platform overview at `/admin`: live workshops, bookings, booked value, platform earnings, dancers, bookings by website / Android / iOS, the last 14 days, top studios and artists, every studio's numbers, and every listing (with hide and restore).

Sample rows are flagged `is_sample` and show a **Sample** badge. Remove them when real listings arrive:

```sql
delete from workshops where is_sample;
```

## Pages

| Path | What it is |
| --- | --- |
| `/` | All upcoming workshops with search and filters (filters are kept in the URL, so a filtered view can be shared) |
| `/studios`, `/studios/[slug]` | Studio directory and each studio's workshops |
| `/login` | Sign in for dancers (Google, Apple, email or phone code), studios (studio name and password) and the site admin |
| `/login/reset` | Studio sets a new password from the reset email |
| `/me` | Dancer profile, bookings, sign-in methods, delete account |
| `/studio` | Studio dashboard: registrations, workshops, spots filled, studio details, password |
| `/submit` | Add a workshop (artist, song, date, time, capacity, video link) |
| `/admin` | Site admin: platform overview and all listings |

## Going live: checks and settings

- `GET /api/v1/health` tells you whether the database answers, and whether payments, email and sign-in are configured. It never returns keys. Point an uptime monitor at it.
- `ADMIN_EMAILS` (comma-separated): these emails become site admin the first time they sign in. Set it in Vercel, not in the repo.
- On the live site a paid workshop is only bookable once payments are configured and its studio has a payout account; until then Book shows "opens soon". Set `ALLOW_TEST_BOOKINGS=true` only on a preview/test deployment.
- `NEXT_PUBLIC_CONVENIENCE_FEE_PERCENT` (default 2.5): the dancer pays this on top of the workshop price, shown as a separate line at checkout. It stays in your Razorpay account and covers the gateway's charges, so your `PLATFORM_FEE_PERCENT` commission reaches you in full. The studio always gets the workshop price minus your commission. Run `supabase/migrations/0006_convenience_fee.sql` before deploying this.
