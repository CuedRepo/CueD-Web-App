# cueD API (v1)

One REST API serves the website and the Android and iOS apps.

- **Base URL:** `https://<your-domain>/api/v1`
- **Format:** JSON in, JSON out. Errors look like `{ "error": { "code": "full", "message": "Sorry, this workshop is full." } }`.
- **CORS:** open, so other sites and app webviews can call it.
- **Machine-readable spec:** `GET /api/v1/openapi.json` (OpenAPI 3.1). Import it into Postman, or generate Kotlin and Swift clients with [openapi-generator](https://openapi-generator.tech).

## Who needs to sign in

| Caller | Sign-in | Endpoints |
| --- | --- | --- |
| Dancers (guest) | None | `/workshops`, `/studios`, `/bookings` |
| Dancers (signed in) | Google, Apple, or an email or phone code, then `Authorization: Bearer <access_token>` | everything above, plus `/me`, `/me/bookings`. Their bookings are saved to their profile. |
| Studios | Studio name and password (`/auth/studio`) only. Code, Google and Apple sign-in return `403 studio_password_only` for studio accounts; a forgotten password is reset by email (`/auth/password-reset`). | `/studio/*`, only for their own studio |
| Site admin | Admin email and password (website: `/login?as=admin`) on an account with the admin role | `/admin/overview` |

Send `X-Client-Platform: android` or `ios` on every call from the apps. Bookings and sign-ups are then counted per app in the admin overview. Calls without it count as website.

## Dancer endpoints

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/workshops` | Workshops dancers can see, soonest first: upcoming, on now, and ones that ended today (until midnight, Bengaluru time). Filters: `from`, `to` (YYYY-MM-DD), `studio` (slug), `artist`, `q`, `trending=true` |
| GET | `/workshops/{id}` | One workshop |
| POST | `/workshops/{id}/interest` | `{ client_id }` toggles "Interested" for this device. Keep a random id in app storage. |
| GET | `/studios` | Studios with `lat`, `lng`, `address`, `directions_url`, `upcoming_count`, the profile fields below and `teachers`. Optional `q` searches name, area and address (every word must match). For "near me", work out distances on the phone from `lat`/`lng`; never send the dancer's location to the server. |
| GET | `/studios/{slug}` | One studio with its profile, `teachers` and upcoming workshops |
| POST | `/bookings` | `{ workshop_id, name, phone, email, age, accept_policy: true }` starts a booking. Open until the class **ends** (also while it's on); after that `404 not_bookable`; `409 full` when full. Send the Bearer token if the dancer is signed in, and `X-Client-Platform` from the apps. Studio accounts get `403 studio_cannot_book`. |
| POST | `/bookings/{id}/confirm` | Confirms the booking after payment |
| POST | `/coupons/validate` | `{ code, items: [workshop_id], email? }` returns the price with the code applied, or a coupon error (below) |

Each workshop includes the artist, song, `starts_at` (ISO, UTC), duration, `price_inr`, `capacity`, `seats_filled`, `interested`, `trending`, `video_url` (Instagram reel) and the studio (`slug`, `name`, `area`, `refund_policy_preset`, `refund_policy`).

Also (new, may be `null`):

- `poster_url`: the studio's poster image. Show it 4:3 with `object-fit: cover`; tap to see it full size. When it's `null`, draw a poster from the artist and song, as the website does.
- `video_kind`: `file` (a clip the studio uploaded), `youtube` or `instagram`, and `video_embed_url`: the player URL (YouTube's `youtube-nocookie.com/embed/...` with autoplay, or Instagram's `/embed`; for `file`, the clip itself). Play `file` in a native video player (muted, looping, with a sound button), `youtube` and `instagram` in a WebView. Instagram sometimes refuses to play reels outside its app, so also show an "Open in Instagram" link to `video_url`. Shorts are 9:16 (`/shorts/` in `video_url`), other YouTube videos 16:9. With no video, hide the Watch button. `video_url` keeps the same shape as before.
- `booking_state` and `ends_at` (`starts_at` + duration). See "Booking status" below.
- `studio.phone` and `studio.whatsapp`, for the "Contact the studio" line on a full workshop.
- `artist_instagram`: the artist's handle without `@`. Show `@handle` under the artist's name, linking to `https://www.instagram.com/{handle}/`.

### Booking status

Each workshop moves through these states by itself (Bengaluru time). `booking_state` is worked out when the response is made; an app that keeps a list open can work it out again from `starts_at`, `ends_at`, `capacity` and `seats_filled`. Example: a class on 2 Dec, 5 to 7 pm.

| `booking_state` | When | Show |
| --- | --- | --- |
| `open` | Until the start, with spots left | **Book** |
| `on_now` | From the start (5 pm) until the end (7 pm), with spots left | **Book · on now** (still bookable) |
| `full` | No spots left, any time before the end (a workshop with no `capacity` is never full) | **Full**, plus "On-spot entry may be available. Contact the studio" linking to WhatsApp (`wa.me/{studio.whatsapp}`), else `tel:{studio.phone}`, else the studio page |
| `over` | From the end (7 pm) until midnight that night | **Class is over** (disabled) |
| `removed` | From 00:00 the next day (3 Dec). A class that runs past midnight goes at the midnight after its end. | Not listed: `/workshops`, `/studios/{slug}` and the website leave it out. `/workshops/{id}` still returns it with this state. |

"Opens soon" (the studio can't take payments yet and test bookings are off) still wins over `open` and `on_now`.

### Studio profile

Each studio also has (any of these can be `null` or empty, so hide what's missing):

| Field | Notes |
| --- | --- |
| `about` | Up to 600 characters |
| `phone` | For a Call button (`tel:`) |
| `whatsapp`, `whatsapp_url` | Digits only (`91XXXXXXXXXX`). `whatsapp_url` is a `wa.me` link with the first message filled in: open it as is. |
| `hours` | Free text, e.g. "Mon to Sat, 7am to 10pm" |
| `google_maps_url`, `google_rating`, `google_review_count`, `rating_updated_at` | Rating typed in by the studio from Google Maps (1 to 5). Show "★ 4.9 · 30+ Google reviews" linking to `google_maps_url`. |
| `facilities` | Keys: `ac`, `changing_room`, `showers`, `lockers`, `washrooms`, `mirrors`, `wooden_floor`, `sound_system`, `parking`, `water`, `waiting_area`, `wheelchair` |
| `cover_image_url` | A wide photo of the studio |
| `teachers` | `[{ id, name, instagram, photo_url, sort }]` in display order. Display only. |
| `photos` | `GET /studios/{slug}` only: `[{ id, url }]`, the studio's gallery in display order (up to 12). Show square thumbnails; tap for a full-screen swipeable viewer. Hide the section when empty. |

### Coupon codes

Studios create their own codes (percent or rupees off, with optional cap, minimum price, dates, total uses, uses per person and specific workshops). One code per booking.

1. Show a "Have a code?" link. When the dancer applies a code, call `POST /coupons/validate` with `{ code, items: [workshop_id], email }`. Show `coupon_discount_inr` as its own line and `total_inr` as the new total.
2. Send the same code as `coupon_code` in `POST /bookings`. It's checked again there. The response's `amount_inr` is the price after the code; `list_price_inr` and `coupon_discount_inr` are also returned.

Errors (400, show `message` under the code box): `coupon_not_found`, `coupon_paused`, `coupon_expired`, `coupon_not_started`, `coupon_used_up`, `coupon_already_used` (per email), `coupon_min_order` ("Add ₹X more to use this code"), `coupon_not_for_these_workshops`.

A code counts as used only once the booking is confirmed. The convenience fee is worked out on the price after the code. The studio funds the discount.

### Refund policy

Every studio has a refund policy. Before payment, show it and a required tick: "I agree to {studio}'s refund policy and cueD's terms." Work out the text from the studio's `refund_policy_preset`:

| `refund_policy_preset` | Text to show |
| --- | --- |
| `no_refunds` | Bookings can't be refunded or transferred once confirmed. |
| `24h_full` | Cancel at least 24 hours before the workshop for a full refund of the workshop price. No refunds after that or for no-shows. |
| `48h_full` | Same, with 48 hours. |
| `custom` | The studio's own `refund_policy` text (if empty, use the default below). |
| `null` | cueD default: Bookings can't be refunded or transferred once confirmed. The convenience fee isn't refundable. |

`POST /bookings` needs `accept_policy: true`, otherwise `400 policy_not_accepted`. Older Android/iOS builds that don't send the field at all (with `X-Client-Platform: android` or `ios`) are still accepted for now; this will become required after the next app release. The exact policy text is saved on the booking with the time the dancer agreed.

Refunds are handled by the studio and cueD outside the app. There is no refund endpoint.

### Regular classes

Weekly classes studios run (the Regulars tab). Joining needs no account: a name and a phone number. Dancers pay the studio directly by UPI or bank transfer (pilot: no gateway, cueD never holds the money), with a reference in the payment note; the studio checks its bank and confirms or rejects. Studio logins get `403 studio_cannot_book`.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/regulars?studio=` | `{ data: [{ studio, payments, classes: [{ id, title, style, level, age_group, teacher: { name, instagram } \| null, hall_name, description, capacity, price_monthly_inr, price_dropin_inr, trial_price_inr, pack_classes, pack_price_inr, starts_on, ends_on, status, slots: [{ weekday, starts, duration_minutes }], next: { day, starts } \| null }] }] }`. Only studios with a class that's `active` or `full` (full: shown, can't join). `payments: false` means only free trials can be joined. `weekday` 0 = Monday, Bengaluru time. |
| GET | `/regulars/{classId}/payment` | After the dancer picks a paid plan: `{ studio, payment: { payee_name, upi_id, qr_url, bank_account_name, bank_account_no, bank_ifsc }, ref_code }`. Build the UPI link `upi://pay?pa={upi_id}&pn={payee_name}&am={amount}&tn={ref_code}&cu=INR`. `409 no_payment_info` when the class can't take payments. |
| POST | `/regulars/join` | `{ class_id, plan, name, phone, email?, utr?, ref_code? }`. `plan` is one the class offers: `trial` (when `trial_price_inr` isn't null), `monthly`, `dropin`, `pack`. The amount comes from the class. Paid plans need `utr` (the payment's reference) and should send back the `ref_code` used in the note. `201 { id, ref_code, amount_inr, starts_on, status: "requested" }`. Errors: `409 class_closed`, `409 no_payment_info`, `429 rate_limited` (5 per phone number per hour). The studio is emailed. |

### Booking and payment flow

1. Call `POST /bookings`. The response has `amount_inr` (workshop price), `fee_inr` (convenience fee the dancer pays) and `total_inr` (what is charged). Show all three before payment. The response's `mode` decides what happens next:
   - `razorpay` (default): open Razorpay with the returned `razorpay` options (`key_id`, `order_id`, `amount` in paise, `prefill`).
     - Web: Razorpay Checkout.js
     - Android: `com.razorpay:checkout`
     - iOS: `razorpay-pod`
   - `cashfree` (only if `PAYMENT_PROVIDER=cashfree`): open Cashfree with `cashfree.payment_session_id` and `order_id`.
     - Web: Cashfree JS v3
     - Android and iOS: the Cashfree PG SDKs
   - `test`: online payment isn't switched on for this studio yet, so nothing is charged and the dancer pays at the studio. Show a "Confirm your spot" step ("Online payment isn't switched on for this studio yet, so nothing is charged now. The studio will tell you how to pay.") with a "Confirm booking" button. The booking is saved with `status: "test"`. While the live site runs with `ALLOW_TEST_BOOKINGS=true`, every paid workshop at a studio without payouts books this way; studios with payouts linked still take real payments.
   - `free`: nothing to pay.
2. Call `POST /bookings/{id}/confirm`:
   - After a Razorpay payment, send `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }`. The server checks the signature.
   - For `cashfree`, `test` or `free` bookings, send `{}`. For Cashfree, the server checks the order status with Cashfree itself.
3. Once confirmed, the seat is taken, the booking appears on the studio dashboard, the studio gets an email, and the dancer gets a ticket email. The confirm response includes `ticket_code` and `ticket_url`.

### Tickets

Every booking has a `ticket_code`: 10 characters from `A–Z` and `2–9`, without `0`, `O`, `1` or `I`. Its QR encodes `ticket_url` (`https://www.getcued.in/t/{code}`), so any phone camera opens the ticket page. A PNG of the QR is at `/t/{code}/qr.png`. In the apps, draw the QR from `ticket_url`, show the code in large monospace text, and link to `ticket_url`. `GET /me/bookings` returns `ticket_code`, `ticket_url` and `checked_in_at` for each booking.

If the app closes right after payment, the Razorpay webhook (`POST /api/razorpay/webhook`) still confirms the booking.

The money goes through Razorpay Route: the studio's share is transferred to its linked account automatically. Set `PLATFORM_FEE_PERCENT` to keep a commission.

## Sign-in

All sign-in calls return `{ access_token, refresh_token, expires_at, user }`.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/auth/google` | Dancers | `{ id_token, nonce? }` from the native Google Sign-In SDK (Android Credential Manager, iOS GoogleSignIn) |
| POST | `/auth/apple` | Dancers | `{ id_token, nonce? }` from Sign in with Apple (`ASAuthorizationController` on iOS). Required by the App Store when Google is offered. |
| POST | `/auth/otp` | Dancers | `{ email }` or `{ phone, name? }` sends a 6-digit code by email or SMS. Creates a dancer account if new. |
| POST | `/auth/verify` | Dancers | `{ email, code }` or `{ phone, code }` |
| POST | `/auth/studio` | Studios | `{ username, password }`. The username is the studio's name. Also returns `studio: { id, name }`. |
| POST | `/auth/password-reset` | Studios | `{ username }` emails the studio a reset link. Always answers `sent: true`, so studio names can't be probed. |
| POST | `/auth/refresh` | Everyone | `{ refresh_token }` returns new tokens. Access tokens last 1 hour. |

On the website, `/login` has a Dancer tab (Google, Apple, email or phone code), a Studio tab (studio name and password, forgot password) and a site-admin link (admin email and password only; no Google, Apple or codes).

## Dancer profile

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/me` | Profile: `full_name`, `phone`, `age`, `avatar_url`, `favourite_styles`, `role` |
| PATCH | `/me` | `{ full_name, phone, age, favourite_styles }` |
| GET | `/me/bookings` | The dancer's confirmed bookings |
| DELETE | `/me` | `{ "confirm": "DELETE" }` deletes the dancer's account. Their bookings stay with the studios. |

## Studio endpoints

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/studio/me` | Studio details, booking email, whether payments are on, the profile fields and `teachers`, the refund policy (`refund_policy_preset`, `refund_policy`) and `refund_policy_text` (what dancers see) |
| PATCH | `/studio/me` | `{ area, address, lat, lng, notify_email, instagram }`. Optional `{ refund_policy_preset, refund_policy }` (`no_refunds`, `24h_full`, `48h_full`, `custom` with up to 1,500 characters of text, or `null` for the cueD default). A body with only the policy fields leaves the other details unchanged. Profile fields (`about`, `phone`, `whatsapp`, `hours`, `google_maps_url`, `google_rating`, `google_review_count`, `facilities`, `cover_image_url`) can be sent on their own; ones you leave out keep their values. Teachers are edited on the website for now. |
| GET | `/studio/workshops` | This studio's workshops (from a week ago onwards), each with `choreographer_id`, `hall_id`, `artist_share_percent` and `artist_share_is_default` |
| POST | `/studio/workshops` | Publish a workshop. Fields: `choreographer_id` (the artist, from `GET /artists`; see [Artists](#artists)) or the older `choreographer_name` (+ `artist_instagram`), `song`, `title` (optional), `starts_at` (or `date` + `time` in IST), `duration_minutes`, `price_inr`, `capacity`, `seats_filled`, `video_url` (a YouTube or Instagram link, or an uploaded clip's `public_url`; a link that can't be played is saved as no video), and optional `artist_instagram` (`@handle`, `handle` or a profile link; saved as the handle) and `poster_url` (from `/studio/uploads`) |
| GET | `/studio/earnings` | Artist vs studio earnings: `{ total_inr, paid_online_inr, pay_at_studio_inr, artist_inr, studio_inr, artist_percent, default_artist_share_percent, by_artist: [{ name, artist_inr, total_inr, bookings }] }`. Optional `?workshop_id=` for one workshop (adds `workshop_artist_share_percent`). Show it as a donut: artist vs studio. |
| POST | `/studio/uploads` | `{ kind: "poster", "video" or "photo", content_type, size }` returns `{ upload_url, token, path, public_url }`. PUT the file to `upload_url` (or `uploadToSignedUrl(path, token, file)` with supabase-js), then send `public_url` as `poster_url` or `video_url`. Posters and gallery photos: JPG, PNG or WebP, up to 5 MB (resize to 1600px wide first). For a photo, send `public_url` to `POST /studio/photos`. Videos: MP4, WebM or MOV, up to 50 MB. Only files in the studio's own folder are accepted on save. |
| GET | `/studio/photos` | The studio's gallery: `{ data: [{ id, url, sort }], max: 12 }` |
| POST | `/studio/photos` | `{ url }` (a `public_url` from `/studio/uploads` with kind `photo`) adds a photo at the end. `409 photo_limit` at 12 photos (the database enforces it too); `400 invalid_url` if it isn't an upload in this studio's own folder. |
| PATCH | `/studio/photos` | `{ order: [id, …] }`: every photo id once, in the new order |
| PATCH | `/studio/photos/{id}` | `{ move: "up" }` or `{ move: "down" }`: one place earlier or later |
| DELETE | `/studio/photos/{id}` | Removes the photo; its file is deleted from storage too (best effort) |
| PATCH | `/studio/workshops/{id}` | Update any of those fields (including `hall_id`), for example `{ "seats_filled": 22 }`. `{ "choreographer_id": "…" }` switches the artist; resending the current `choreographer_name` keeps the current artist. `{ "artist_share_percent": 60 }` gives this workshop its own split; `null` goes back to the studio default. |
| GET | `/studio/workshops/{id}/attendees` | Check-in list for one workshop: `{ checked_in, total, data: [{ name, phone, email, age, ticket_code, ticket_url, status, checked_in_at }] }`. Add `?format=csv` for a spreadsheet. |
| POST | `/studio/check-in` | `{ code, undo? }`. `code` can be the 10-character code (any case) or the scanned ticket URL (`https://www.getcued.in/t/{code}`, a query or hash is ignored). Returns `status` `ok` or `already_checked_in` (with `checked_in_at`, the server's time), plus `name` and `workshop_id` (the ticket may be for another of the studio's workshops). Errors: `400 invalid_code` (not a cueD ticket), `404 not_found`, `403 not_your_studio`, `409 not_confirmed`, `409 too_early` (opens 4 hours before the start), `409 too_late` (closed once the workshop has ended; undo too). For an in-app scanner: check in as soon as a QR is read, show the result for about 2 seconds, and ignore the same code for 5 seconds. |
| GET | `/studio/bookings` | Confirmed registrations (name, age, phone, email, amount, workshop). Optional `?workshop_id=` |
| POST | `/studio/password` | `{ current_password, new_password }`. New password: 8+ characters with a letter and a number, not a common password, not containing the studio name, and different from the current one (`400 weak_password` otherwise). |

### Artists

Every artist is **one** record in a shared directory with a **cueD artist ID** (`code`, 6 characters such as `A7K2Q9`, no 0/O/1/I; it never changes). If two studios run workshops with the same artist, both pick the same record.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/artists?q=` | Studio or admin login. Search by name, `@handle` or cueD ID: `{ data: [{ id, code, name, instagram, photo_url, status }] }`. Approved artists first, then listed ones (`status: "listed"` = added by a studio, not on cueD yet). Suspended artists never show. At most 20. |
| POST | `/studio/artists` | Add an artist: `{ name, instagram?, phone?, email?, force? }`. Needs a name and an Instagram handle or phone. **Duplicate guard:** if the handle (any case) or phone (last 10 digits) is already on cueD, nothing is created and you get `200 { data, existing: true, matched_by, message }`: pick that artist and show the message ("Already on cueD, we picked them for you."). If the name matches someone on cueD once spaces and dots are ignored, you get `409 similar_name` with `matches`: ask "Is this them?" and only send again with `force: true` when the studio taps "No, add new". Otherwise `201 { data, existing: false }`. Email is optional and private; it lets cueD send the artist their cueD ID. |

To publish a workshop, send the picked artist's `id` as `choreographer_id`. Older app builds that send only `choreographer_name` and `artist_instagram` keep working: the server links them to the artist with that handle, or with that name, and only adds a new artist when there's no match. Either way, the workshop's `choreographer_name` and `artist_instagram` are copied from the artist record, and the dancer-facing endpoints are unchanged.

### Artist accounts

Artists sign in exactly like dancers (Google, Apple, email or phone code; the same login keeps their bookings), then apply. The cueD team approves them. A person is an **approved artist** when their login is linked to an artist record with status `approved`; pending, rejected and suspended applicants get `403 not_an_artist` on every artist endpoint. Studio logins can't be artists.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/artist/me` | Any signed-in account: `{ data: { status: "approved" \| "suspended" \| "none", artist, contacts, application } }`. `artist` is `{ id, code, name, instagram, photo_url, status }`; `application` is the latest one (`status` pending / approved / rejected, and `admin_note` on a rejection). |
| PATCH | `/artist/me` | Approved artists: the whole profile `{ name, instagram, phone, whatsapp or whatsapp_same, bio, showreel_url, experience, photo_url }`. Instagram is re-checked (another artist can't have it). Live for studios at once. |
| POST | `/artist/applications` | Apply: same fields, plus optional `claim_code` (the cueD ID of a listed artist they say they are, e.g. from the email a studio's listing sent them). Instagram and phone are required; the showreel must be a YouTube or Instagram link; `photo_url` must be the person's own upload. `409 already_pending` when one is waiting. |
| POST | `/studio/uploads` | With `scope: "artist"` and `kind: "photo"`, any signed-in person (not a studio) gets an upload URL for their own artist photo (stored under `artists/{user_id}/`). |

Admin: `GET /admin/artist-applications` (pending, with `login_email`, `claim`, `email_matches` and likely `matches`), `POST /admin/artist-applications/{id}/approve` with optional `{ "link_to": "<artist id>" }` (`409 artist_match` when the handle or phone already belongs to an artist: link instead), and `POST /admin/artist-applications/{id}/reject` with `{ "note": "…" }`. The artist is emailed either way.

`GET /artists` also works for approved artists. When a studio creates a workshop with an artist we have an email for, that artist is emailed once (listed artists get their cueD ID and a sign-up link; switching the workshop to another artist emails the new one).

### Artist dashboard

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/artist/overview` | `{ upcoming, seats_filled, seats_total, interested, pending_requests, estimated_share_inr, estimated_total_inr, charts }`. `charts`: `upcoming_fill` (per upcoming workshop: song, filled, capacity), `weekly_share` (12 weeks, Monday-start: share_inr, bookings), `share_by_studio` (studio, share_inr, total_inr, spots), `past_turnout` (last 10 past workshops) and `top_songs` (up to 5: song, times, best, best_capacity, avg_fill_percent, last, studios; ranked by the best single turnout). The share is an **estimate** (label it "Estimated, settled by the studio"): each workshop's artist split (its own, else the studio default, else 70%) of its cueD bookings (paid online, plus pay-at-studio while online payment is off) and the spots the studio filled itself at the listed price. |
| GET | `/artist/workshops` | Live workshops linked to the artist at any studio, soonest first: `id, title, song, starts_at, duration_minutes, price_inr, capacity, seats_filled, status, poster_url, studio { name, slug }, hall { name }, interested, past`. |
| GET | `/artist/workshops/{id}/attendees` | `{ checked_in, total, data: [{ name, checked_in }], registrations: [{ day, total, added }] }`: **names only**, no phones, emails, ages, amounts or ticket codes; `registrations` is the cumulative bookings line per day. `404` for a workshop that isn't the artist's. |

Studios browsing artists:

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/studio/artists?q=` | Approved artists first, then listed ones (not on cueD yet); suspended never. Each with `code, name, instagram, photo_url, status, phone, whatsapp, workshops` (live on cueD) and `at_this_studio`. |
| GET | `/studio/artists/{code}` | One artist by cueD ID: `artist`, `contacts` (phone, WhatsApp, bio, showreel_url, experience; never the email) and `recent` workshops on cueD. To create a workshop with them, open the form with the artist picked (website: `/submit?artist={code}`). |

`GET /admin/overview` also returns `artists { approved, listed, pending_applications }`, `halls { total, active }` and `requests { pending, accepted_this_month }`.

### Venues and workshop requests

Approved artists see studios' halls and when they're free, and ask a studio to run a workshop with them at a free time. Nothing is booked or paid for a hall: the studio accepts by publishing the workshop, or declines with a reason. Requests are private to the artist, the studio and the admin.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/venues?from=&days=&q=` | Approved artists. Studios with active halls: `{ from, days, data: [{ studio: { id, slug, name, area, lat, lng }, halls: [{ id, name, capacity_people, size_sqft, floor, facilities, photo_url, notes, hours, days: [{ day, weekday, windows: [{ start, end, minutes }] }], requested: [{ starts_at, duration_minutes }] }] }] }`. `from` (YYYY-MM-DD, today to 4 weeks ahead, default today), `days` 1–28 (default 7), `q` searches studio name and area. |
| POST | `/artist/requests` | `{ hall_id, starts_at (or date + time in IST), duration_minutes, song?, suggested_price_inr?, max_slots?, note? }`. The time must be in the future, on the hour or half past, 60–360 minutes in 30-minute steps, fully inside one of the hall's open ranges that day, and not overlap anything busy. Up to 5 pending requests per artist and 2 per studio (`409 request_limit`). The studio is emailed. |
| GET | `/artist/requests` | The artist's requests with `status` pending, accepted, declined (with `studio_reply`), withdrawn or expired (still pending when its start passed). |
| POST | `/artist/requests/{id}/withdraw` | Withdraw a pending request. |
| GET | `/studio/requests` | `{ data: { pending: [...], answered: [...] } }`: requests to this studio (answered = the last 30 days), each with the `artist`, their `contacts` (phone, WhatsApp) and the `hall`. |
| POST | `/studio/requests/{id}/decline` | `{ "reply": "Hall not free then" }` (required). The artist is emailed. |

To **accept**, create the workshop with `POST /studio/workshops` and `request_id` (prefill it from the request: `choreographer_id`, `hall_id`, `starts_at`, `duration_minutes`, `song`, `suggested_price_inr` as `price_inr`, `max_slots` as `capacity`). The request becomes `accepted` with the new `workshop_id`; the response adds `request_accepted`. The artist is emailed.

Pending and accepted requests count as busy for their hall, so the same free time can't be requested twice.

### Halls

A studio can list up to 10 halls it rents out, each with weekly open hours and blocked times. Approved artists will see the free times and send workshop requests (nothing is booked or paid for a hall). Halls, hours and blocks are never public: halls and hours are visible to studio logins, approved artists and the admin; blocks (and their private `reason`) only to the studio and the admin. Times are Bengaluru time.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/studio/halls` | `{ data: [{ id, name, capacity_people, size_sqft, floor, facilities, photo_url, notes, active, sort, hours: [{ weekday, opens, closes }], next_7_days: [{ day, weekday, windows: [{ start, end, minutes }] }] }], max: 10 }`. `weekday` 0 = Monday. `next_7_days` is exactly what artists will see. |
| POST | `/studio/halls` | `{ name, capacity_people?, size_sqft?, floor?, facilities?, photo_url?, notes?, active? }`. `name` up to 60 characters and unique in the studio; capacity 1 to 500; `photo_url` from `/studio/uploads` with kind `photo`. `409 hall_limit` at 10 halls, `409 duplicate_name`. |
| PATCH | `/studio/halls/{id}` | Any of those fields. `{ "active": false }` hides the hall from artists and the workshop form. |
| DELETE | `/studio/halls/{id}` | Removes the hall, its hours and blocks. Its workshops stay, with no hall. |
| PUT | `/studio/halls/{id}/hours` | Replaces the whole week: `{ "hours": [{ "weekday": 5, "opens": "10:00", "closes": "20:00" }] }`. 30-minute steps, `closes` after `opens` (may be `"24:00"`), several ranges a day allowed but not overlapping. `[]` closes every day. |
| GET | `/studio/halls/{id}/blocks` | Upcoming blocked times: `{ data: [{ id, hall_id, starts_at, ends_at, reason }] }` |
| POST | `/studio/halls/{id}/blocks` | `{ "date": "2026-12-12" }` blocks the whole day (midnight to midnight IST); add `"from": "14:00", "to": "16:00"` for some hours; or send `starts_at` / `ends_at`. Optional private `reason` (120 characters). |
| DELETE | `/studio/halls/{id}/blocks/{blockId}` | Removes a block |

`POST /studio/workshops` and `PATCH /studio/workshops/{id}` take an optional `hall_id` (one of this studio's halls, or `null`; `400 invalid_hall` otherwise).

**Free windows** are a hall's open hours minus its blocks, its workshops, and the studio's workshops with no hall (those count as busy for every hall of the studio, since we don't know which one they use). Windows are cut to 30-minute steps, anything already started starts at the next half hour, and windows shorter than an hour are left out.

### Regular classes (studio)

Weekly classes a studio runs, listed under Regulars. Dancers join with a name and a phone number and pay the studio directly (UPI or bank transfer, pilot: no gateway); the studio checks its bank and confirms or rejects each request. Paused classes are hidden from dancers; full ones are shown but can't be joined. Times are Bengaluru time, `weekday` 0 = Monday. Regular class times count as busy on the studio's halls (a class with no hall blocks every hall).

| Method | Path | Body / notes |
| --- | --- | --- |
| GET | `/studio/regulars` | `{ data: [{ id, title, style, level, age_group, teacher_id, teacher_name, hall_id, description, capacity, price_monthly_inr, price_dropin_inr, trial_price_inr, pack_classes, pack_price_inr, starts_on, ends_on, status, sort, slots: [{ weekday, starts, duration_minutes }] }], max: 40 }` |
| POST | `/studio/regulars` | `{ title, style, price_monthly_inr, slots, level?, age_group?, teacher_id?, teacher_name?, hall_id?, description?, capacity?, price_dropin_inr?, trial_price_inr?, pack_classes?, pack_price_inr?, starts_on?, ends_on?, status? }`. `level` Beginner / Intermediate / Advanced / Open level; `age_group` adults / teens / kids / all; `trial_price_inr` null = no trial, 0 = free; a pack needs both `pack_classes` (2+) and `pack_price_inr`; `status` active / full / paused. `slots`: 1–14 of `{ weekday, starts: "19:00", duration_minutes }`, 15-minute steps, 30–240 minutes, not overlapping. `409 regular_limit` at 40 classes. |
| PATCH | `/studio/regulars/{id}` | Any of those fields; `slots` replaces the whole week. `{ "status": "full" }` stops new joins. |
| DELETE | `/studio/regulars/{id}` | Only while nobody has asked to join; `409 has_requests` otherwise (pause it instead). |
| GET | `/studio/regulars/requests` | `{ waiting: [...], decided: [...] }` (decided: last 60 days). Each: `{ id, class_id, class: { title }, name, phone, email, plan, amount_inr, ref_code, utr, proof_url, starts_on, status, studio_note, decided_at, created_at }`. `plan` trial / monthly / dropin / pack. `ref_code` (CUED-XXXX) is the note the dancer was asked to put on the payment. |
| POST | `/studio/regulars/requests/{id}` | `{ "status": "confirmed" }` once the money is in your account, or `{ "status": "rejected", "note": "Payment not received" }` (note required; the dancer sees it). Waiting requests only: `409 already_decided`. |
| GET | `/studio/payment-info` | `{ data: { payee_name, upi_id, qr_url, bank_account_name, bank_account_no, bank_ifsc } \| null, can_take_payments }`. Private to the studio and the admin; dancers only see them after tapping Join. |
| PUT | `/studio/payment-info` | Replaces them all (missing = cleared): `upi_id` like name@bank, `qr_url` from `/studio/uploads` with kind `photo`, `bank_account_no` 6–20 digits (send `bank_account_no_confirm` to double-check), `bank_ifsc` like HDFC0001234 (needed with an account number). Without a UPI ID, QR or account, paid plans can't be joined (free trials still can). |

### Earnings split (private)

Each studio splits its takings between the artist (or influencer) and itself. The default is **70% artist / 30% studio**. Change the studio default with `PATCH /studio/me { "artist_share_percent": 65 }` (returned by `GET /studio/me`), or one workshop's split with `artist_share_percent` on `POST /studio/workshops` or `PATCH /studio/workshops/{id}`. Earnings are the workshop price after coupons (`amount_inr`), never the convenience fee. While online payment is off, pay-at-studio bookings are included and reported separately (`pay_at_studio_inr`). Spots the studio filled by hand (its `seats_filled` minus cueD bookings, on paid, non-sample workshops) are added as an estimate at the listed price: `outside_cued_estimate_inr` and `outside_cued_spots`. Only the studio and the site admin can see the split; it never appears on public endpoints.

The site admin can call `/studio/uploads` and `/studio/photos*` for any studio by adding `studio_id` (in the body, or `?studio_id=` for GET and DELETE).

Every studio endpoint is scoped to the signed-in studio. One studio can never read or change another's data.

## Site admin

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/admin/overview` | Platform totals (live workshops, bookings, booked value, platform earnings, dancers, studios), bookings and sign-ups by `web` / `android` / `ios`, the last 14 days, per-studio numbers, top artists and the latest bookings |

## Examples

```bash
# Heels workshops in December
curl "$BASE/workshops?q=heels&from=2026-12-01&to=2026-12-31"

# Start a booking
curl -X POST "$BASE/bookings" -H 'content-type: application/json' \
  -d '{"workshop_id":"…","name":"Asha Rao","age":24,"phone":"9876543210","email":"asha@example.com"}'

# Studio: update spots filled
curl -X PATCH "$BASE/studio/workshops/…" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"seats_filled":22}'
```
