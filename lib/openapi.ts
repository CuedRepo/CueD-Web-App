// OpenAPI 3.1 description of the public v1 API, served at /api/v1/openapi.json.
// Import it into Postman/Insomnia, or generate Kotlin/Swift clients with openapi-generator.
const err = { $ref: "#/components/responses/Error" };
const json = (schema: object) => ({ content: { "application/json": { schema } } });
const auth = [{ bearer: [] }];

export const openapi = {
  openapi: "3.1.0",
  info: {
    title: "cueD API",
    version: "1.0.0",
    description:
      "Workshops, studios and bookings for the cueD website and Android/iOS apps. Public endpoints need no sign-in. /me and /studio/* need an access token from /auth/google or /auth/verify, sent as `Authorization: Bearer <token>`.",
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    responses: { Error: { description: "Error", ...json({ type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } } }) } },
    schemas: {
      Workshop: {
        type: "object",
        properties: {
          id: { type: "string" }, title: { type: "string" }, choreographer_name: { type: "string" }, song: { type: ["string", "null"] },
          starts_at: { type: "string", format: "date-time" }, duration_minutes: { type: "integer" }, price_inr: { type: ["integer", "null"] },
          capacity: { type: ["integer", "null"] }, seats_filled: { type: "integer" }, interested: { type: "integer" }, trending: { type: "boolean" },
          video_url: { type: ["string", "null"], description: "The workshop's video: an uploaded clip, a YouTube link or an Instagram post/reel" },
          video_kind: { enum: ["file", "youtube", "instagram", null], description: "Which kind video_url is" },
          video_embed_url: { type: ["string", "null"], description: "Player URL: YouTube (youtube-nocookie, autoplay) or Instagram embed for a WebView/iframe; for file, the clip itself" },
          registration_url: { type: ["string", "null"] },
          poster_url: { type: ["string", "null"], description: "Uploaded poster (JPG/PNG/WebP). When null, draw one from the artist and song." },
          artist_instagram: { type: ["string", "null"], description: "The artist's Instagram handle, without @. Link to https://www.instagram.com/{handle}/" },
          is_sample: { type: "boolean" },
          booking_state: { enum: ["open", "on_now", "full", "over", "removed"], description: "From the clock when the response was made (Bengaluru time). open and on_now can be booked (on_now: started, not ended). full: no spots left before the end. over: ended, listed until midnight that night (show \"Class is over\"). removed: only from /workshops/{id}; /workshops never lists it." },
          ends_at: { type: "string", format: "date-time", description: "starts_at + duration_minutes" },
          studio: { type: "object", properties: { slug: { type: "string" }, name: { type: "string" }, area: { type: ["string", "null"] }, refund_policy_preset: { $ref: "#/components/schemas/PolicyPreset" }, refund_policy: { type: ["string", "null"] }, phone: { type: ["string", "null"] }, whatsapp: { type: ["string", "null"], description: "Digits only; for the \"Contact the studio\" line on a full workshop" } } },
        },
      },
      Studio: {
        type: "object",
        properties: {
          id: { type: "string" }, slug: { type: "string" }, name: { type: "string" }, area: { type: ["string", "null"] }, address: { type: ["string", "null"] },
          lat: { type: ["number", "null"] }, lng: { type: ["number", "null"] }, instagram: { type: ["string", "null"] }, website: { type: ["string", "null"] },
          directions_url: { type: "string" }, upcoming_count: { type: "integer" },
          refund_policy_preset: { $ref: "#/components/schemas/PolicyPreset" }, refund_policy: { type: ["string", "null"], maxLength: 1500, description: "Only used when the preset is custom" },
          about: { type: ["string", "null"], maxLength: 600 }, phone: { type: ["string", "null"] },
          whatsapp: { type: ["string", "null"], description: "Digits only, Indian numbers as 91XXXXXXXXXX" },
          whatsapp_url: { type: ["string", "null"], description: "wa.me link with a prefilled first message" },
          hours: { type: ["string", "null"] }, google_maps_url: { type: ["string", "null"] },
          google_rating: { type: ["number", "null"], minimum: 1, maximum: 5, description: "Typed in by the studio from Google Maps" },
          google_review_count: { type: ["integer", "null"] }, rating_updated_at: { type: ["string", "null"], format: "date" },
          facilities: { type: "array", items: { $ref: "#/components/schemas/Facility" } }, cover_image_url: { type: ["string", "null"] },
          teachers: { type: "array", items: { $ref: "#/components/schemas/Teacher" } },
          photos: { type: "array", items: { type: "object", properties: { id: { type: "string" }, url: { type: "string" } } }, description: "Gallery photos in display order (GET /studios/{slug} only); up to 12" },
        },
      },
      Photo: { type: "object", properties: { id: { type: "string" }, url: { type: "string" }, sort: { type: "integer" } } },
      Facility: { enum: ["ac", "changing_room", "showers", "lockers", "washrooms", "mirrors", "wooden_floor", "sound_system", "parking", "water", "waiting_area", "wheelchair"] },
      Teacher: {
        type: "object", description: "Display only",
        properties: { id: { type: "string" }, studio_id: { type: "string" }, name: { type: "string" }, instagram: { type: ["string", "null"] }, photo_url: { type: ["string", "null"] }, sort: { type: "integer" } },
      },
      Artist: {
        type: "object", description: "One real person in the shared artist directory. Every studio picks the same record.",
        properties: {
          id: { type: "string", format: "uuid" }, code: { type: "string", description: "cueD artist ID: 6 characters from 23456789ABCDEFGHJKLMNPQRSTUVWXYZ (no 0/O/1/I), e.g. A7K2Q9. Never changes." },
          name: { type: "string" }, instagram: { type: ["string", "null"], description: "Handle without @" }, photo_url: { type: ["string", "null"] },
          status: { enum: ["listed", "approved"], description: "approved = has a cueD artist account; listed = added by a studio, no login yet" },
        },
      },
      HallHours: { type: "object", properties: { weekday: { type: "integer", minimum: 0, maximum: 6, description: "0 = Monday ... 6 = Sunday" }, opens: { type: "string", example: "10:00" }, closes: { type: "string", example: "20:00", description: "Bengaluru time; may be 24:00" } } },
      Hall: {
        type: "object", description: "A hall the studio rents out. Private to studios, approved artists and the admin.",
        properties: {
          id: { type: "string" }, studio_id: { type: "string" }, name: { type: "string", maxLength: 60 }, capacity_people: { type: ["integer", "null"], minimum: 1, maximum: 500 },
          size_sqft: { type: ["integer", "null"] }, floor: { type: ["string", "null"], maxLength: 60 }, facilities: { type: "array", items: { $ref: "#/components/schemas/Facility" } },
          photo_url: { type: ["string", "null"], description: "public_url from POST /studio/uploads (kind photo)" }, notes: { type: ["string", "null"], maxLength: 300 },
          active: { type: "boolean", description: "false hides it from artists and the workshop form" }, sort: { type: "integer" },
          hours: { type: "array", items: { $ref: "#/components/schemas/HallHours" } },
        },
      },
      HallBlock: { type: "object", properties: { id: { type: "string" }, hall_id: { type: "string" }, starts_at: { type: "string", format: "date-time" }, ends_at: { type: "string", format: "date-time" }, reason: { type: ["string", "null"], description: "Private to the studio and the admin" } } },
      ArtistRequest: {
        type: "object", description: "An approved artist asking a studio to run a workshop with them in a hall. Private to the artist, the studio and the admin.",
        properties: {
          id: { type: "string" }, choreographer_id: { type: "string" }, studio_id: { type: "string" }, hall_id: { type: "string" },
          starts_at: { type: "string", format: "date-time" }, duration_minutes: { type: "integer", minimum: 60, maximum: 360 },
          song: { type: ["string", "null"] }, suggested_price_inr: { type: ["integer", "null"] }, max_slots: { type: ["integer", "null"] }, note: { type: ["string", "null"] },
          status: { enum: ["pending", "accepted", "declined", "withdrawn", "expired"], description: "expired = still pending when its start passed" },
          studio_reply: { type: ["string", "null"], description: "The studio's reason when declined" }, workshop_id: { type: ["string", "null"] },
          created_at: { type: "string", format: "date-time" }, responded_at: { type: ["string", "null"], format: "date-time" },
        },
      },
      PolicyPreset: { enum: ["no_refunds", "24h_full", "48h_full", "custom", null], description: "Refund policy preset; null means the cueD default. See docs/API.md for the wording." },
      WorkshopInput: {
        type: "object",
        required: ["starts_at"],
        description: "Name the artist with choreographer_id (preferred) or, as older apps do, choreographer_name (+ artist_instagram). One of the two is required to create a workshop. Either way the workshop is linked to one artist record and its choreographer_name / artist_instagram are copied from it.",
        properties: {
          title: { type: "string" },
          choreographer_id: { type: "string", format: "uuid", description: "An artist's id from GET /artists or POST /studio/artists (preferred)" },
          choreographer_name: { type: "string", description: "Older apps: the artist's name. Found in the directory (by handle, then name) or added once; never duplicated." },
          song: { type: "string" },
          starts_at: { type: "string", format: "date-time", description: "Or send date (YYYY-MM-DD) + time (HH:MM, IST)" },
          duration_minutes: { type: "integer" }, price_inr: { type: "integer" }, capacity: { type: "integer" }, seats_filled: { type: "integer" },
          registration_url: { type: "string" }, video_url: { type: "string", description: "YouTube link (watch, youtu.be, shorts, live), Instagram post/reel link, or public_url from /studio/uploads (kind video). https:// is optional; tracking parameters are removed. Links that can't be played are saved as no video." },
          artist_instagram: { type: ["string", "null"], description: "@handle, handle or an instagram.com profile link; stored as the bare handle" },
          hall_id: { type: ["string", "null"], description: "Studio endpoints only, optional: one of this studio's halls (GET /studio/halls); null = no specific hall" },
          request_id: { type: "string", description: "POST /studio/workshops only, optional: the pending artist request this workshop answers; it's accepted when the workshop is saved (response adds request_accepted)" },
          artist_share_percent: { type: ["integer", "null"], minimum: 0, maximum: 100, description: "Studio endpoints only, private: this workshop's own artist share (the studio gets the rest). null = the studio default." },
          poster_url: { type: ["string", "null"], description: "public_url from POST /studio/uploads (kind poster). Must be a file in this studio's folder; empty or null removes it." },
        },
      },
      Booking: {
        type: "object",
        properties: {
          id: { type: "string" }, name: { type: "string" }, age: { type: ["integer", "null"] }, phone: { type: "string" }, email: { type: "string" }, amount_inr: { type: "integer" },
          status: { enum: ["paid", "test"] }, created_at: { type: "string", format: "date-time" },
          workshop: { type: "object", properties: { id: { type: "string" }, title: { type: "string" }, choreographer_name: { type: "string" }, starts_at: { type: "string" } } },
        },
      },
    },
  },
  paths: {
    "/workshops": {
      get: {
        summary: "Workshops dancers can see: upcoming, on now, and ones that ended today (until midnight, Bengaluru time)",
        parameters: ["from", "to", "studio", "artist", "q", "trending"].map((name) => ({ name, in: "query", schema: { type: "string" } })),
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/Workshop" } }, count: { type: "integer" } } }) } },
      },
    },
    "/workshops/{id}": {
      get: { summary: "One workshop", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { $ref: "#/components/schemas/Workshop" } } }) }, 404: err } },
    },
    "/workshops/{id}/interest": {
      post: {
        summary: "Toggle Interested for this device",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: json({ type: "object", required: ["client_id"], properties: { client_id: { type: "string", description: "Random id stored on the device" } } }),
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { interested: { type: "boolean" } } }) }, 400: err, 429: err },
      },
    },
    "/studios": { get: { summary: "All studios with location", parameters: [{ name: "q", in: "query", schema: { type: "string" }, description: "Optional: every word must appear in the name, area or address" }], responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/Studio" } } } }) } } } },
    "/regulars": { get: { summary: "Weekly classes dancers can join, grouped by studio (?studio=<slug> for one)", parameters: [{ name: "studio", in: "query", schema: { type: "string" } }], responses: { 200: { description: "OK" } } } },
    "/regulars/{id}/payment": { get: { summary: "The studio's UPI / QR / bank details and a fresh ref_code for the payment note (paid plans)", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "OK" }, 404: err, 409: err } } },
    "/regulars/join": {
      post: { summary: "Ask to join a regular class (no account; pay the studio directly first for paid plans)", requestBody: json({ type: "object", required: ["class_id", "plan", "name", "phone"], properties: {
        class_id: { type: "string" }, plan: { enum: ["trial", "monthly", "dropin", "pack"] }, name: { type: "string", maxLength: 80 }, phone: { type: "string", example: "9845012345" },
        email: { type: "string" }, utr: { type: "string", description: "Required for paid plans" }, ref_code: { type: "string", example: "CUED-7F3K" },
      } }), responses: { 201: { description: "Requested" }, 400: err, 403: err, 404: err, 409: err, 429: err } },
    },
    "/studios/{slug}": { get: { summary: "One studio with its profile, teachers, gallery photos and workshops", parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "OK" }, 404: err } } },
    "/bookings": {
      post: {
        summary: "Start a booking (no sign-in)",
        description: "Show the studio's refund policy first; accept_policy must be true (400 policy_not_accepted otherwise; older Android/iOS builds that omit it are still accepted for now). mode=razorpay: open Razorpay Checkout (web) or the Razorpay Android/iOS SDK with the returned options, then call /bookings/{id}/confirm. mode=test or free: call confirm with {}.",
        requestBody: json({ type: "object", required: ["workshop_id", "name", "phone", "email", "age", "accept_policy"], properties: { workshop_id: { type: "string" }, name: { type: "string" }, age: { type: "integer", minimum: 5, maximum: 100 }, phone: { type: "string" }, email: { type: "string" }, accept_policy: { const: true, description: "The dancer ticked I agree to the studio's refund policy" }, coupon_code: { type: "string", description: "Optional; one code per booking" } } }),
        responses: {
          // 404 not_bookable once the class has ended (bookings stay open while it's on); 409 full.
          201: { description: "Created", ...json({ type: "object", properties: { mode: { enum: ["razorpay", "cashfree", "test", "free", "preview"] }, cashfree: { type: ["object", "null"], properties: { order_id: { type: "string" }, payment_session_id: { type: "string" }, environment: { type: "string" } } }, booking_id: { type: ["string", "null"] }, amount_inr: { type: ["integer", "null"], description: "workshop price after any coupon" }, list_price_inr: { type: ["integer", "null"] }, coupon_discount_inr: { type: "integer" }, fee_inr: { type: ["integer", "null"], description: "convenience fee paid by the dancer" }, total_inr: { type: ["integer", "null"], description: "what the dancer pays" }, razorpay: { type: ["object", "null"], properties: { key_id: { type: "string" }, order_id: { type: "string" }, amount: { type: "integer", description: "paise" }, currency: { type: "string" }, name: { type: "string" }, description: { type: "string" }, prefill: { type: "object" } } } } }) },
          400: err, 403: err, 404: err, 409: err,
        },
      },
    },
    "/coupons/validate": {
      post: {
        summary: "Check a coupon code and get the price with it applied",
        requestBody: json({ type: "object", required: ["code", "items"], properties: { code: { type: "string" }, items: { type: "array", items: { type: "string" }, description: "workshop ids" }, email: { type: "string", description: "Checks the per-person limit" } } }),
        responses: {
          200: { description: "OK", ...json({ type: "object", properties: { code: { type: "string" }, subtotal_inr: { type: "integer" }, coupon_discount_inr: { type: "integer" }, fee_inr: { type: "integer" }, total_inr: { type: "integer" }, lines: { type: "array", items: { type: "object", properties: { workshop_id: { type: "string" }, list_price_inr: { type: "integer" }, coupon_discount_inr: { type: "integer" }, amount_inr: { type: "integer" }, fee_inr: { type: "integer" } } } } } }) },
          400: { ...err, description: "coupon_not_found, coupon_paused, coupon_expired, coupon_not_started, coupon_used_up, coupon_already_used, coupon_min_order, coupon_not_for_these_workshops" },
          404: err,
        },
      },
    },
    "/bookings/{id}/confirm": {
      post: {
        summary: "Confirm a booking after payment",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: json({ type: "object", properties: { razorpay_order_id: { type: "string" }, razorpay_payment_id: { type: "string" }, razorpay_signature: { type: "string" } } }),
        responses: { 200: { description: "Confirmed", ...json({ type: "object", properties: { status: { enum: ["paid", "test"] }, ticket_code: { type: ["string", "null"], description: "10 characters; show as a QR of ticket_url" }, ticket_url: { type: ["string", "null"] } } }) }, 400: err, 402: err, 404: err },
      },
    },
    "/auth/google": {
      post: {
        summary: "Sign in with a Google ID token (native apps)",
        requestBody: json({ type: "object", required: ["id_token"], properties: { id_token: { type: "string" }, nonce: { type: "string" } } }),
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { access_token: { type: "string" }, refresh_token: { type: "string" }, expires_at: { type: "integer" } } }) }, 401: err },
      },
    },
    "/auth/apple": { post: { summary: "Sign in with an Apple ID token (native apps)", requestBody: json({ type: "object", required: ["id_token"], properties: { id_token: { type: "string" }, nonce: { type: "string" } } }), responses: { 200: { description: "OK", ...json({ type: "object", properties: { access_token: { type: "string" }, refresh_token: { type: "string" }, expires_at: { type: "integer" } } }) }, 401: err } } },
    "/auth/studio": { post: { summary: "Studio sign-in: username is the studio's name", requestBody: json({ type: "object", required: ["username", "password"], properties: { username: { type: "string" }, password: { type: "string" } } }), responses: { ...{ 200: { description: "OK", ...json({ type: "object", properties: { access_token: { type: "string" }, refresh_token: { type: "string" }, expires_at: { type: "integer" } } }) }, 401: err }, 429: err } } },
    "/auth/password-reset": { post: { summary: "Email a studio a password-reset link", requestBody: json({ type: "object", required: ["username"], properties: { username: { type: "string" } } }), responses: { 200: { description: "Sent if the studio exists" } } } },
    "/studio/password": { post: { summary: "Studio changes its password", security: auth, requestBody: json({ type: "object", required: ["current_password", "new_password"], properties: { current_password: { type: "string" }, new_password: { type: "string", minLength: 8 } } }), responses: { 200: { description: "Saved" }, 400: err, 401: err, 403: err } } },
    "/admin/overview": { get: { summary: "Platform overview for the site admin", security: auth, responses: { 200: { description: "OK" }, 401: err, 403: err } } },
    "/me": {
      delete: { summary: "Delete the dancer's account", security: auth, requestBody: json({ type: "object", required: ["confirm"], properties: { confirm: { const: "DELETE" } } }), responses: { 200: { description: "Deleted" }, 400: err, 401: err, 403: err } },
      get: { summary: "Signed-in user's profile", security: auth, responses: { 200: { description: "OK" }, 401: err } },
      patch: { summary: "Update profile", security: auth, requestBody: json({ type: "object", properties: { full_name: { type: "string" }, phone: { type: "string" }, age: { type: "integer" }, favourite_styles: { type: "array", items: { type: "string" } } } }), responses: { 200: { description: "Saved" }, 401: err } },
    },
    "/me/bookings": { get: { summary: "Signed-in dancer's bookings, each with ticket_code, ticket_url and checked_in_at", security: auth, responses: { 200: { description: "OK" }, 401: err } } },
    "/auth/otp": { post: { summary: "Send a 6-digit sign-in code by email, or by SMS when phone sign-in is on (new users get a dancer account)", requestBody: json({ type: "object", properties: { email: { type: "string" }, phone: { type: "string" }, name: { type: "string" } } }), responses: { 200: { description: "Sent" }, 403: err } } },
    "/auth/verify": {
      post: {
        summary: "Exchange the code for tokens",
        requestBody: json({ type: "object", required: ["code"], properties: { email: { type: "string" }, phone: { type: "string" }, code: { type: "string" } } }),
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { access_token: { type: "string" }, refresh_token: { type: "string" }, expires_at: { type: "integer" } } }) }, 401: err },
      },
    },
    "/auth/refresh": { post: { summary: "Refresh tokens", requestBody: json({ type: "object", required: ["refresh_token"], properties: { refresh_token: { type: "string" } } }), responses: { 200: { description: "OK" }, 401: err } } },
    "/studio/me": {
      get: { summary: "Signed-in studio's details", security: auth, responses: { 200: { description: "OK" }, 401: err, 403: err } },
      patch: { summary: "Update studio details", security: auth, requestBody: json({ type: "object", properties: { area: { type: "string" }, address: { type: "string" }, lat: { type: "number" }, lng: { type: "number" }, notify_email: { type: "string" }, instagram: { type: "string" }, refund_policy_preset: { $ref: "#/components/schemas/PolicyPreset" }, refund_policy: { type: "string", maxLength: 1500 },
        about: { type: "string", maxLength: 600 }, phone: { type: "string" }, whatsapp: { type: "string" }, hours: { type: "string" }, google_maps_url: { type: "string" },
        google_rating: { type: ["number", "null"] }, google_review_count: { type: ["integer", "null"] }, facilities: { type: "array", items: { $ref: "#/components/schemas/Facility" } }, cover_image_url: { type: "string" },
        artist_share_percent: { type: "integer", minimum: 0, maximum: 100, description: "Default artist share for this studio's workshops (private; default 70)" } } }), responses: { 200: { description: "Saved" }, 400: err, 401: err } },
    },
    "/artists": {
      get: {
        summary: "Search the shared artist directory", security: auth,
        description: "Studio or admin login. Searches name, @handle and cueD ID. Approved and listed artists only (approved first), at most 20.",
        parameters: [{ name: "q", in: "query", schema: { type: "string" } }],
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/Artist" } } } }) }, 401: err, 403: err },
      },
    },
    "/artist/me": {
      get: { summary: "The signed-in person's artist status, profile and latest application", security: auth,
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "object", properties: {
          status: { enum: ["approved", "suspended", "none"] }, artist: { oneOf: [{ $ref: "#/components/schemas/Artist" }, { type: "null" }] },
          contacts: { type: ["object", "null"] }, application: { type: ["object", "null"], properties: { id: { type: "string" }, status: { enum: ["pending", "approved", "rejected"] }, admin_note: { type: ["string", "null"] } } } } } } }) }, 401: err } },
      patch: { summary: "Approved artists edit their profile (send the whole profile)", security: auth, requestBody: json({ type: "object", properties: {
          name: { type: "string", maxLength: 80 }, instagram: { type: "string" }, phone: { type: "string" }, whatsapp: { type: "string" }, whatsapp_same: { type: "boolean" },
          bio: { type: "string", maxLength: 1000 }, showreel_url: { type: "string", description: "YouTube or Instagram link" }, experience: { type: "string", maxLength: 500 },
          photo_url: { type: "string", description: "public_url from POST /studio/uploads with scope artist, kind photo" } } }), responses: { 200: { description: "Saved" }, 400: err, 403: err } },
    },
    "/artist/applications": {
      post: { summary: "Apply for an artist account", security: auth, description: "Any signed-in person except studio logins. claim_code: the cueD ID of a listed artist they say they are.",
        requestBody: json({ type: "object", properties: {
          name: { type: "string", maxLength: 80 }, instagram: { type: "string" }, phone: { type: "string" }, whatsapp: { type: "string" }, whatsapp_same: { type: "boolean" },
          bio: { type: "string", maxLength: 1000 }, showreel_url: { type: "string", description: "YouTube or Instagram link" }, experience: { type: "string", maxLength: 500 },
          claim_code: { type: "string" }, photo_url: { type: "string", description: "public_url from POST /studio/uploads with scope artist, kind photo" } } }), responses: { 201: { description: "Sent (status pending)" }, 400: err, 401: err, 403: err, 409: err } },
    },
    "/admin/artist-applications": {
      get: { summary: "Pending artist applications with likely matches (site admin)", security: auth, responses: { 200: { description: "OK" }, 403: err } },
    },
    "/admin/artist-applications/{id}/approve": {
      post: { summary: "Approve; link_to an existing listed artist, or create one (409 artist_match when the handle or phone is already on cueD)", security: auth,
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: json({ type: "object", properties: { link_to: { type: "string" } } }), responses: { 200: { description: "Approved" }, 400: err, 409: err } },
    },
    "/admin/artist-applications/{id}/reject": {
      post: { summary: "Reject with a note the artist sees", security: auth,
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: json({ type: "object", required: ["note"], properties: { note: { type: "string", maxLength: 500 } } }), responses: { 200: { description: "Rejected" }, 400: err } },
    },
    "/artist/overview": {
      get: { summary: "The artist's numbers and estimated share", security: auth,
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "object", properties: {
          upcoming: { type: "integer" }, seats_filled: { type: "integer" }, seats_total: { type: ["integer", "null"] }, interested: { type: "integer" }, pending_requests: { type: "integer" },
          estimated_share_inr: { type: "integer", description: "Estimated, settled by the studio" }, estimated_total_inr: { type: "integer" },
          charts: { type: "object", description: "upcoming_fill, weekly_share, share_by_studio, past_turnout, top_songs (see docs/API.md)" } } } } }) }, 403: err } },
    },
    "/artist/workshops": {
      get: { summary: "Live workshops linked to the artist (any studio), with interested and past", security: auth, responses: { 200: { description: "OK" }, 403: err } },
    },
    "/artist/workshops/{id}/attendees": {
      get: { summary: "Who's booked: names and checked-in only", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { checked_in: { type: "integer" }, total: { type: "integer" }, data: { type: "array", items: { type: "object", properties: { name: { type: "string" }, checked_in: { type: "boolean" } } } } } }) }, 403: err, 404: err } },
    },
    "/venues": {
      get: { summary: "Studios' halls and their free windows (approved artists)", security: auth,
        parameters: [{ name: "from", in: "query", schema: { type: "string", format: "date" } }, { name: "days", in: "query", schema: { type: "integer", minimum: 1, maximum: 28 } }, { name: "q", in: "query", schema: { type: "string" } }],
        responses: { 200: { description: "OK" }, 400: err, 403: err } },
    },
    "/artist/requests": {
      get: { summary: "This artist's requests", security: auth, responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/ArtistRequest" } } } }) }, 403: err } },
      post: { summary: "Request a workshop in a free hall window", security: auth,
        requestBody: json({ type: "object", required: ["hall_id", "duration_minutes"], properties: {
          hall_id: { type: "string" }, starts_at: { type: "string", format: "date-time", description: "Or date + time (IST)" }, duration_minutes: { type: "integer", minimum: 60, maximum: 360, multipleOf: 30 },
          song: { type: "string", maxLength: 160 }, suggested_price_inr: { type: "integer", minimum: 0 }, max_slots: { type: "integer", minimum: 1, maximum: 500 }, note: { type: "string", maxLength: 500 } } }),
        responses: { 201: { description: "Sent" }, 400: err, 403: err, 409: err } },
    },
    "/artist/requests/{id}/withdraw": {
      post: { summary: "Withdraw a pending request", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Withdrawn" }, 409: err } },
    },
    "/studio/requests": {
      get: { summary: "Requests to this studio: pending and the last 30 days", security: auth, responses: { 200: { description: "OK" }, 403: err } },
    },
    "/studio/requests/{id}/decline": {
      post: { summary: "Decline with a reason the artist sees", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: json({ type: "object", required: ["reply"], properties: { reply: { type: "string", maxLength: 300 } } }), responses: { 200: { description: "Declined" }, 400: err, 409: err } },
    },
    "/studio/artists/{code}": {
      get: { summary: "An artist's profile for studios (by cueD ID): contacts, bio, showreel, recent workshops", security: auth,
        parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "OK" }, 403: err, 404: err } },
    },
    "/studio/artists": {
      get: { summary: "Browse artists: approved first, then listed; with workshop counts and contacts", security: auth,
        parameters: [{ name: "q", in: "query", schema: { type: "string" } }], responses: { 200: { description: "OK" }, 403: err } },
      post: {
        summary: "Add an artist to the directory (with the duplicate guard)", security: auth,
        description: "Needs name and instagram or phone. If the handle or phone is already on cueD, nothing is created: 200 with existing: true and that artist. If the name matches an artist already on cueD: 409 similar_name with `matches`; send again with force: true to add a new one anyway. Otherwise 201. The admin may send studio_id.",
        requestBody: json({ type: "object", required: ["name"], properties: {
          name: { type: "string", maxLength: 80 }, instagram: { type: "string", description: "@handle, handle or profile link" }, phone: { type: "string" },
          email: { type: "string", description: "Optional. Private; used to send the artist their cueD ID." }, force: { type: "boolean" }, studio_id: { type: "string", description: "Admin only" },
        } }),
        responses: {
          200: { description: "Already on cueD", ...json({ type: "object", properties: { data: { $ref: "#/components/schemas/Artist" }, existing: { const: true }, matched_by: { enum: ["instagram", "phone"] }, message: { type: "string" } } }) },
          201: { description: "Added", ...json({ type: "object", properties: { data: { $ref: "#/components/schemas/Artist" }, existing: { const: false } } }) },
          400: err, 401: err, 403: err,
          409: { description: "similar_name (with matches: Artist[]) or artist_unavailable", ...json({ type: "object", properties: { error: { type: "object" }, matches: { type: "array", items: { $ref: "#/components/schemas/Artist" } } } }) },
        },
      },
    },
    "/studio/halls": {
      get: { summary: "This studio's halls, with hours and the next 7 days of free windows", security: auth, responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/Hall" } }, max: { type: "integer" } } }) }, 401: err, 403: err, 503: err } },
      post: { summary: "Add a hall (up to 10)", security: auth, requestBody: json({ $ref: "#/components/schemas/Hall" }), responses: { 201: { description: "Created" }, 400: err, 409: err } },
    },
    "/studio/halls/{id}": {
      patch: { summary: "Change a hall", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: json({ $ref: "#/components/schemas/Hall" }), responses: { 200: { description: "Saved" }, 400: err, 404: err } },
      delete: { summary: "Remove a hall (its workshops stay, with no hall)", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Deleted" }, 404: err } },
    },
    "/studio/halls/{id}/hours": {
      put: { summary: "Replace the hall's whole week of open hours", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: json({ type: "object", properties: { hours: { type: "array", items: { $ref: "#/components/schemas/HallHours" } } } }), responses: { 200: { description: "Saved" }, 400: err, 404: err } },
    },
    "/studio/halls/{id}/blocks": {
      get: { summary: "Upcoming blocked times of a hall", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/HallBlock" } } } }) }, 404: err } },
      post: { summary: "Block time: { date } (whole day), { date, from, to }, or { starts_at, ends_at }; optional private reason", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: json({ type: "object", properties: { date: { type: "string", format: "date" }, from: { type: "string" }, to: { type: "string" }, starts_at: { type: "string" }, ends_at: { type: "string" }, reason: { type: "string", maxLength: 120 } } }), responses: { 201: { description: "Created" }, 400: err, 404: err } },
    },
    "/studio/halls/{id}/blocks/{blockId}": {
      delete: { summary: "Remove a blocked time", security: auth, parameters: ["id", "blockId"].map((name) => ({ name, in: "path", required: true, schema: { type: "string" } })), responses: { 200: { description: "Deleted" }, 404: err } },
    },
    "/studio/regulars": {
      get: { summary: "This studio's regular (weekly) classes with their times, paused ones too", security: auth, responses: { 200: { description: "OK" }, 401: err, 403: err, 503: err } },
      post: { summary: "Add a regular class (up to 40) with its weekly slots", security: auth, requestBody: json({ type: "object", required: ["title", "style", "price_monthly_inr", "slots"], properties: {
        title: { type: "string", maxLength: 80 }, style: { type: "string", maxLength: 40 }, level: { enum: ["Beginner", "Intermediate", "Advanced", "Open level"] },
        age_group: { enum: ["adults", "teens", "kids", "all"] }, teacher_id: { type: ["string", "null"] }, teacher_name: { type: ["string", "null"] }, hall_id: { type: ["string", "null"] },
        description: { type: ["string", "null"], maxLength: 600 }, capacity: { type: ["integer", "null"] }, price_monthly_inr: { type: "integer" }, price_dropin_inr: { type: ["integer", "null"] },
        trial_price_inr: { type: ["integer", "null"], description: "null = no trial, 0 = free" }, pack_classes: { type: ["integer", "null"] }, pack_price_inr: { type: ["integer", "null"] },
        starts_on: { type: ["string", "null"], format: "date" }, ends_on: { type: ["string", "null"], format: "date" }, status: { enum: ["active", "full", "paused"] },
        slots: { type: "array", maxItems: 14, items: { type: "object", properties: { weekday: { type: "integer", minimum: 0, maximum: 6 }, starts: { type: "string", example: "19:00" }, duration_minutes: { type: "integer", minimum: 30, maximum: 240 } } } },
      } }), responses: { 201: { description: "Created" }, 400: err, 409: err } },
    },
    "/studio/regulars/{id}": {
      patch: { summary: "Change a regular class; slots replaces the whole week", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Saved" }, 400: err, 404: err } },
      delete: { summary: "Delete a class nobody has asked to join (409 has_requests otherwise)", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Deleted" }, 404: err, 409: err } },
    },
    "/studio/regulars/requests": {
      get: { summary: "Join requests: waiting, and decided in the last 60 days", security: auth, responses: { 200: { description: "OK" }, 401: err, 503: err } },
    },
    "/studio/regulars/requests/{id}": {
      post: { summary: "Confirm (payment received) or reject (with a note the dancer sees) a waiting join request", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: json({ type: "object", required: ["status"], properties: { status: { enum: ["confirmed", "rejected"] }, note: { type: "string", maxLength: 300 } } }), responses: { 200: { description: "Saved" }, 400: err, 403: err, 409: err } },
    },
    "/studio/payment-info": {
      get: { summary: "The studio's UPI / QR / bank details for regular classes (private)", security: auth, responses: { 200: { description: "OK" }, 401: err } },
      put: { summary: "Replace the payment details (missing fields are cleared)", security: auth, requestBody: json({ type: "object", properties: {
        payee_name: { type: "string" }, upi_id: { type: "string", example: "yourstudio@okhdfcbank" }, qr_url: { type: "string" }, bank_account_name: { type: "string" },
        bank_account_no: { type: "string" }, bank_account_no_confirm: { type: "string" }, bank_ifsc: { type: "string", example: "HDFC0001234" },
      } }), responses: { 200: { description: "Saved" }, 400: err } },
    },
    "/studio/workshops": {
      get: { summary: "This studio's workshops (each with choreographer_id)", security: auth, responses: { 200: { description: "OK" }, 401: err } },
      post: { summary: "Publish a workshop", security: auth, requestBody: json({ $ref: "#/components/schemas/WorkshopInput" }), responses: { 201: { description: "Created" }, 400: err, 401: err } },
    },
    "/studio/workshops/{id}": {
      patch: { summary: "Update a workshop (e.g. seats_filled)", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: json({ $ref: "#/components/schemas/WorkshopInput" }), responses: { 200: { description: "Saved" }, 404: err } },
    },
    "/studio/earnings": {
      get: {
        summary: "Artist vs studio earnings (private)",
        description: "Money is the workshop price after coupons, never the dancer's convenience fee. While online payment is off (test bookings on), pay-at-studio bookings are included and shown separately.",
        security: auth,
        parameters: [{ name: "workshop_id", in: "query", schema: { type: "string" }, description: "One workshop; omit for all" }],
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "object", properties: {
          total_inr: { type: "integer" }, paid_online_inr: { type: "integer" }, pay_at_studio_inr: { type: "integer" }, outside_cued_estimate_inr: { type: "integer", description: "Estimate: spots filled by hand (seats_filled minus cueD bookings) x price" }, outside_cued_spots: { type: "integer" }, artist_inr: { type: "integer" }, studio_inr: { type: "integer" },
          artist_percent: { type: ["integer", "null"], description: "Overall artist share of total_inr" }, default_artist_share_percent: { type: "integer" }, workshop_artist_share_percent: { type: ["integer", "null"] },
          by_artist: { type: "array", items: { type: "object", properties: { name: { type: "string" }, artist_inr: { type: "integer" }, total_inr: { type: "integer" }, bookings: { type: "integer" } } } },
        } } } }) }, 401: err, 403: err },
      },
    },
    "/studio/uploads": {
      post: {
        summary: "Get a one-time URL to upload a poster, video or gallery photo straight to storage",
        description: "Then PUT the file to upload_url (or use supabase-js storage.from('workshop-media').uploadToSignedUrl(path, token, file)), and save public_url as the workshop's poster_url or video_url. Posters and photos: JPG, PNG or WebP up to 5 MB. Videos: MP4, WebM or MOV up to 50 MB. For a photo, then call POST /studio/photos with public_url. Studios upload into their own folder; the site admin must send studio_id.",
        security: auth,
        requestBody: json({ type: "object", required: ["kind", "content_type", "size"], properties: { kind: { enum: ["poster", "video", "photo"] }, content_type: { type: "string", examples: ["image/webp", "video/mp4"] }, size: { type: "integer", description: "bytes" }, studio_id: { type: "string", description: "Admin only" } } }),
        responses: { 201: { description: "Created", ...json({ type: "object", properties: { upload_url: { type: "string" }, token: { type: "string" }, path: { type: "string" }, public_url: { type: "string" }, max_bytes: { type: "integer" } } }) }, 400: err, 401: err, 403: err, 413: err, 503: err },
      },
    },
    "/studio/posters": {
      get: { summary: "This studio's saved posters, newest first", description: "Copies of imported posters saved in the studio's folder, and every poster its workshops have used. Any url can be set as a workshop's poster_url.", security: auth, parameters: [{ name: "studio_id", in: "query", schema: { type: "string" }, description: "Admin only" }], responses: { 200: { description: "OK", ...json({ type: "object", properties: { posters: { type: "array", items: { type: "object", properties: { url: { type: "string" }, label: { type: ["string", "null"] } } } } } }) }, 400: err, 401: err, 403: err, 503: err } },
    },
    "/studio/photos": {
      get: { summary: "This studio's gallery photos, in order", security: auth, parameters: [{ name: "studio_id", in: "query", schema: { type: "string" }, description: "Admin only" }], responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/Photo" } }, max: { type: "integer", const: 12 } } }) }, 401: err, 403: err } },
      post: { summary: "Add a photo at the end (max 12)", security: auth, requestBody: json({ type: "object", required: ["url"], properties: { url: { type: "string", description: "public_url from POST /studio/uploads (kind photo); must be in this studio's folder" }, studio_id: { type: "string", description: "Admin only" } } }), responses: { 201: { description: "Added", ...json({ type: "object", properties: { data: { $ref: "#/components/schemas/Photo" } } }) }, 400: { ...err, description: "invalid_url" }, 401: err, 403: err, 409: { ...err, description: "photo_limit" } } },
      patch: { summary: "Reorder the whole gallery", security: auth, requestBody: json({ type: "object", required: ["order"], properties: { order: { type: "array", items: { type: "string" }, description: "Every photo id, once each, in the new order" }, studio_id: { type: "string", description: "Admin only" } } }), responses: { 200: { description: "OK" }, 400: err, 401: err } },
    },
    "/studio/photos/{id}": {
      patch: { summary: "Move one photo a place up or down", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: json({ type: "object", required: ["move"], properties: { move: { enum: ["up", "down"] }, studio_id: { type: "string", description: "Admin only" } } }), responses: { 200: { description: "OK, the gallery in its new order" }, 400: err, 404: err } },
      delete: { summary: "Remove a photo (its file is deleted too, best effort)", security: auth, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }, { name: "studio_id", in: "query", schema: { type: "string" }, description: "Admin only" }], responses: { 200: { description: "Deleted" }, 404: err } },
    },
    "/studio/workshops/{id}/attendees": {
      get: {
        summary: "Confirmed dancers for one of this studio's workshops (check-in list)",
        security: auth,
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }, { name: "format", in: "query", schema: { enum: ["csv"] }, description: "csv downloads a spreadsheet" }],
        responses: { 200: { description: "OK", ...json({ type: "object", properties: { checked_in: { type: "integer" }, total: { type: "integer" }, data: { type: "array", items: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, age: { type: ["integer", "null"] }, ticket_code: { type: "string" }, ticket_url: { type: "string" }, status: { enum: ["paid", "test"] }, checked_in_at: { type: ["string", "null"], format: "date-time" } } } } } }) }, 401: err, 403: err, 404: err },
      },
    },
    "/studio/check-in": {
      post: {
        summary: "Check a dancer in by ticket code (or undo)",
        security: auth,
        requestBody: json({ type: "object", required: ["code"], properties: { code: { type: "string", description: "The 10-character code (any case), or the scanned URL https://www.getcued.in/t/{code} (query and hash ignored)" }, undo: { type: "boolean" } } }),
        responses: { 200: { description: "status ok or already_checked_in", ...json({ type: "object", properties: { status: { enum: ["ok", "already_checked_in"] }, booking_id: { type: "string" }, name: { type: "string" }, workshop_id: { type: "string", description: "May be another of the studio's workshops" }, checked_in_at: { type: ["string", "null"], format: "date-time" }, message: { type: "string" } } }) }, 400: err, 401: err, 403: err, 404: err, 409: err },
      },
    },
    "/studio/bookings": {
      get: { summary: "Confirmed registrations", security: auth, parameters: [{ name: "workshop_id", in: "query", schema: { type: "string" } }], responses: { 200: { description: "OK", ...json({ type: "object", properties: { data: { type: "array", items: { $ref: "#/components/schemas/Booking" } } } }) }, 401: err } },
    },
  },
} as const;
