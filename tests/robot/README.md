# cueD browser tests (Robot Framework)

These tests run the manual test plan's cases (H-01, B-03, D-03 ...) on the live site in a browser
window you can watch. They use [Robot Framework](https://robotframework.org) with the
[Browser library](https://robotframework-browser.org) (Playwright underneath).

They are safe to run against www.getcued.in:

- Bookings and Interested taps only ever touch **sample** listings, which the site confirms on screen
  without saving anything. If no sample listing is up, those cases skip.
- Nothing creates an account, sends an email or SMS, publishes or hides a listing, or changes a password.
  Those cases are marked **PENDING** (shown as SKIP in the report with the reason).
- The only change made is on My details (M-01): your name is edited, saved, and put back.

## One-time setup (Windows)

1. Install **Python 3.10 or newer** from https://www.python.org/downloads/ . On the first screen of the
   installer tick **"Add python.exe to PATH"**.
2. Install **Node.js LTS** (20 or newer) from https://nodejs.org .
3. Open the repository folder, then `tests\robot`, click the address bar, type `cmd` and press Enter.
4. Run:

   ```
   setup.bat
   ```

   This makes a private Python environment in `tests\robot\.venv` and downloads the test browsers
   (a few minutes, about 500 MB).

On a Mac, do the same with Terminal: `cd tests/robot`, then `./setup.sh`.

## Running

From `tests\robot`:

| What | Windows | Mac |
| --- | --- | --- |
| Sign in by hand once and save the session (do this first) | `run.bat signin` | `./run.sh signin` |
| Run everything that's safe (watch it in the browser) | `run.bat` | `./run.sh` |
| Same, hidden browser and no pauses | `run.bat fast` | `./run.sh fast` |
| Sign-out tests (end the saved session, sign in again after) | `run.bat signout` | `./run.sh signout` |

When a run finishes, `results\report.html` opens with every case as PASS, FAIL or SKIP. Click a case to
see each step, and a screenshot of the browser at the moment anything failed.

### Signing in (Google)

Google blocks robots from signing in, so `run.bat signin` opens the sign-in page and **waits up to
4 minutes for you**:

1. First window: tap **Continue with Google** and pick a normal **dancer** account. If you only have
   the admin account, just wait for it to time out (that case fails, which is fine).
2. Second window: tap **Continue with Google** and pick the **admin** account.

The sessions are saved in `tests\robot\.auth\` (ignored by git, never commit it). Signed-in tests reuse
them, and each run refreshes them. If one expires, those tests skip and tell you to run `run.bat signin`
again.

If Google says "This browser or app may not be secure", run it with your installed Chrome instead:

```
run.bat signin --variable CHANNEL:chrome
```

(and add `--variable CHANNEL:chrome` to the other runs too).

### Studio tests

Pass a studio login on the command line (never write it into the files):

```
run.bat all --variable "STUDIO_USER:Vins Dance Co" --variable "STUDIO_PASS:the password"
```

Add `STUDIO2_USER` / `STUDIO2_PASS` for a second studio to run S-01.

### Other handy options

- Test a preview or local copy: `--variable BASE_URL:http://localhost:3000`
- Run one case: `--test "H-02*"`; one area: `--include booking` (tags: home, cards, booking, sign-in, me,
  studio, admin, studios, theme)
- Slower or faster steps: `--variable SLOWMO:800ms`

## What each result means

- **known-issue** tag: the case checks what *should* happen, and the plan already lists it as broken
  (P-01b missing map pins, B-04b sheet ignores taps outside it). These fail
  until fixed.
- **pending** tag: waiting on something that isn't set up (Resend email, Apple sign-in, SMS, Razorpay), or
  would change live data. Run those by hand from the test plan.

## Case map

| Suite | Cases automated | Pending / by hand |
| --- | --- | --- |
| 00_sign_in | A-01/A-02, A-09 (you sign in, session saved) | |
| 01_home_and_search | H-01 to H-06 | |
| 02_workshop_cards | C-01 to C-05 (C-04/C-05 skip if no full or nearly full workshop) | |
| 03_booking | B-01 to B-05, B-04b, B-09, B-10 (refund policy tick), B-11, B-12 (coupons) | B-06, B-07, B-08 |
| 04_sign_in | A-00, A-05b, A-06, A-07 (studio login), A-09b, A-10 | A-03, A-04, A-05, A-08 |
| 05_my_details | M-01, M-02, M-05, M-07 (wrong word only) | M-04, M-06 |
| 06_studio_dashboard | S-01, S-07 (policy preview), S-09 (profile fields), S-11 (check-in), S-12 (coupons), S-06 (signout) | S-02 to S-05, S-08, S-10, S-13 |
| 07_admin | D-01, D-02, D-03, D-05 (coupons) | D-04 |
| 08_studios_pages | P-01, P-01b, P-02, P-03, P-04 (refund policy), P-05 to P-07 (studio profile) | |
| 10_tickets | K-01 to K-04 (sample ticket, QR, 404s, noindex) | K-05 (real check-in) |
| 09_theme_and_devices | T-01 to T-04 (T-04 in Safari's engine with iPhone settings) | |
| 99_sign_out | M-03 | |
