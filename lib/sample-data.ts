// Used only when Supabase is not configured, so the site runs out of the box.
// Studios are real; every workshop here is a SAMPLE placeholder (mirrors supabase/seed.sql).
import type { HallBlock, Studio, StudioHall, StudioPhoto, Teacher, Workshop } from "./types";
import { istDay } from "./format";
import type { Artist } from "./artist-core";

const MIN = 60_000;
const DAY = 86_400_000;

export const SAMPLE_STUDIOS: Studio[] = [
  { id: "s1", slug: "vins-dance-co", name: "Vins Dance Co", area: "Koramangala", instagram: null, website: "https://tribe.best/p/vinsdanceco/regular-dance-classes", description: "Regular weekend workshops with local and visiting choreographers.", address: "Koramangala, Bengaluru", lat: 12.9352, lng: 77.6245, refund_policy_preset: "24h_full", refund_policy: null,
    // SAMPLE profile placeholders (not the studio's real details), so the full studio page can be seen without a database.
    about: "Sample: a bright, mirrored studio for weekend workshops with local and visiting artists. Beginners welcome.",
    phone: "+919000000000", whatsapp: "919000000000", hours: "Sample: Mon to Sat, 7am to 10pm",
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=Vins%20Dance%20Co%20Koramangala",
    google_rating: 4.8, google_review_count: 34, rating_updated_at: "2026-11-01",
    facilities: ["ac", "changing_room", "washrooms", "mirrors", "wooden_floor", "sound_system", "water"], cover_image_url: null },
  { id: "s2", slug: "dna", name: "DNA", area: null, instagram: null, website: null, description: null, address: null, lat: null, lng: null },
  { id: "s3", slug: "dance-in", name: "Dance-In", area: null, instagram: null, website: null, description: null, address: null, lat: null, lng: null },
  { id: "s4", slug: "rtribe", name: "Rtribe", area: "Koramangala", instagram: null, website: null, description: null, address: "Koramangala, Bengaluru", lat: 12.9279, lng: 77.6271 },
];

// SAMPLE teachers: placeholders, not real people.
export const SAMPLE_TEACHERS: Teacher[] = [
  { id: "t1", studio_id: "s1", name: "Sample Teacher A", instagram: null, photo_url: null, sort: 0 },
  { id: "t2", studio_id: "s1", name: "Sample Teacher B", instagram: null, photo_url: null, sort: 1 },
];

// SAMPLE gallery for Vins Dance Co: small gradient placeholders in public/sample-gallery (no real photos).
export const SAMPLE_PHOTOS: StudioPhoto[] = ["floor", "mirrors", "sound", "changing-room"].map((name, sort) => (
  { id: `p${sort + 1}`, studio_id: "s1", url: `/sample-gallery/${name}.svg`, sort }
));

// title, studio, choreographer, style (unused: styles aren't shown), start, minutes, price, song, capacity, filled, interested (48h)
type Row = [string, string, string, string, string, number, number, string, number, number, number];
const rows: Row[] = [
  ["Groove foundations + 32-count combo", "vins-dance-co", "Gaurav Thukral", "Hip-hop", "2026-11-28T11:00:00+05:30", 120, 700, "Sample: old-school hip-hop", 40, 34, 14],
  ["Heels choreo to a slow R&B track", "dna", "Sonali Bhadauria", "Heels", "2026-11-28T16:00:00+05:30", 90, 900, "Sample: slow R&B", 25, 23, 9],
  ["Floorwork and release basics", "rtribe", "Alexander Noel", "Contemporary", "2026-11-29T10:30:00+05:30", 120, 800, "Sample: ambient piano", 30, 12, 3],
  ["Bollywood remix choreography", "dance-in", "Anvi Shetty", "Bollywood", "2026-11-29T17:00:00+05:30", 90, 600, "Sample: film-song remix", 50, 18, 6],
  ["Guest masterclass: commercial choreo", "vins-dance-co", "Jordan", "Commercial", "2026-12-05T12:00:00+05:30", 120, 1500, "Sample: pop single", 60, 57, 31],
  ["Popping drills + musicality", "dna", "Sagar Bora", "Popping", "2026-12-05T18:00:00+05:30", 90, 800, "Sample: funk", 30, 15, 4],
  ["Krump character and stomps", "rtribe", "Himanshu Dulani", "Krump", "2026-12-06T11:00:00+05:30", 120, 700, "Sample: krump beat", 30, 9, 2],
  ["Semi-classical piece, 2 sections", "dance-in", "Anvi Shetty", "Semi-classical", "2026-12-06T15:00:00+05:30", 90, 700, "Sample: semi-classical film song", 25, 14, 5],
  ["Heels basics: walks, turns, floor", "vins-dance-co", "Sonali Bhadauria", "Heels", "2026-12-12T16:30:00+05:30", 120, 900, "Sample: pop R&B", 25, 22, 12],
  ["Hip-hop choreography, 2 tracks", "dna", "Gaurav Thukral", "Hip-hop", "2026-12-13T11:00:00+05:30", 90, 800, "Sample: two hip-hop songs", 40, 21, 7],
  ["Partnering and lifts lab", "rtribe", "Alexander Noel", "Contemporary", "2026-12-13T17:30:00+05:30", 120, 1000, "Sample: contemporary instrumental", 20, 11, 3],
  ["Year-end Bollywood intensive", "dance-in", "Anvi Shetty", "Bollywood", "2026-12-19T10:00:00+05:30", 180, 1800, "Sample: film-song medley", 80, 41, 18],
  ["Dancehall steps and vibes", "vins-dance-co", "Himanshu Dulani", "Dancehall", "2026-12-20T16:00:00+05:30", 120, 700, "Sample: dancehall", 40, 16, 5],
  ["Locking fundamentals", "dna", "Sagar Bora", "Locking", "2026-12-27T12:00:00+05:30", 120, 700, "Sample: 70s funk", 30, 8, 1],
];

// SAMPLE posters: test photos of the sample artists, in public/sample-artists (served from the live site, since poster
// links must be full https:// URLs). Supabase seed: supabase/seed/sample-artists.sql uses the same files.
const ARTIST_PHOTO: Record<string, string> = {
  "Anvi Shetty": "anvi-shetty", "Gaurav Thukral": "gaurav-thukral", "Himanshu Dulani": "himanshu-dulani", "Jordan": "jordan",
  "Sagar Bora": "sagar-bora", "Sonali Bhadauria": "sonali-bhadauria", "Alexander Noel": "alexander-noel",
};
export const samplePoster = (artist: string) =>
  ARTIST_PHOTO[artist] ? `https://www.getcued.in/sample-artists/${ARTIST_PHOTO[artist]}.jpg` : null;

// SAMPLE artist directory (part A), so the artist picker and admin Artists list work without a database. The names
// match the sample workshops above; codes, handles and phones are made up. Two are approved, one is a duplicate
// spelling (to show "likely duplicates" in admin), the rest are listed by a studio.
export const SAMPLE_ARTISTS: (Artist & { phone?: string | null; email?: string | null; created_by_studio?: string | null })[] = [
  { id: "sa1", code: "G7TH2K", slug: "gaurav-thukral", name: "Gaurav Thukral", instagram: "sample.gaurav", photo_url: samplePoster("Gaurav Thukral"), status: "approved", phone: "+919000000101", created_by_studio: "s1" },
  { id: "sa2", code: "S8NA88", slug: "sonali-bhadauria", name: "Sonali Bhadauria", instagram: "sample.sonali", photo_url: samplePoster("Sonali Bhadauria"), status: "approved", created_by_studio: "s2" },
  { id: "sa3", code: "AN3LXP", slug: "alexander-noel", name: "Alexander Noel", instagram: null, photo_url: samplePoster("Alexander Noel"), status: "listed", phone: "+919000000103", created_by_studio: "s4" },
  { id: "sa4", code: "ANV5SH", slug: "anvi-shetty", name: "Anvi Shetty", instagram: "sample.anvi", photo_url: samplePoster("Anvi Shetty"), status: "listed", created_by_studio: "s3" },
  { id: "sa5", code: "JRD4NX", slug: "jordan", name: "Jordan", instagram: "sample.jordan", photo_url: samplePoster("Jordan"), status: "listed", created_by_studio: "s1" },
  { id: "sa6", code: "SGR8BR", slug: "sagar-bora", name: "Sagar Bora", instagram: "sample.sagar", photo_url: samplePoster("Sagar Bora"), status: "listed", created_by_studio: "s2" },
  { id: "sa7", code: "HMN6DL", slug: "himanshu-dulani", name: "Himanshu Dulani", instagram: "sample.himanshu", photo_url: samplePoster("Himanshu Dulani"), status: "listed", email: "sample.himanshu@example.com", created_by_studio: "s1" },
  { id: "sa8", code: "HMN7DQ", slug: "himanshu-dulani-2", name: "himanshu.dulani", instagram: null, photo_url: null, status: "listed", created_by_studio: "s4" },
  { id: "sa9", code: "VNS2AR", slug: "sample-artist-vins", name: "Sample Artist Vins", instagram: "sample.vins.artist", photo_url: null, status: "listed", created_by_studio: "s1" },
];

// SAMPLE halls (part B): two at Vins Dance Co (weekend days and weekday evenings), one at Rtribe, so the Halls tab
// and the free-window preview work without a database. Blocks are placed relative to today.
export const SAMPLE_HALLS: StudioHall[] = [
  { id: "sh1", studio_id: "s1", name: "Hall A", capacity_people: 40, size_sqft: 900, floor: "Wooden sprung floor", facilities: ["ac", "mirrors", "sound_system"], photo_url: null,
    notes: "Sample: mirrors on two walls, speaker provided.", active: true, sort: 0,
    hours: [5, 6].map((weekday) => ({ weekday, opens: "10:00", closes: "20:00" })).concat([0, 1, 2, 3, 4].map((weekday) => ({ weekday, opens: "18:00", closes: "22:00" }))) },
  { id: "sh2", studio_id: "s1", name: "Big studio", capacity_people: 80, size_sqft: 1800, floor: "Vinyl dance floor", facilities: ["ac", "mirrors", "sound_system", "changing_room"], photo_url: null,
    notes: null, active: true, sort: 1, hours: [5, 6].map((weekday) => ({ weekday, opens: "09:00", closes: "13:00" })) },
  { id: "sh3", studio_id: "s4", name: "Main hall", capacity_people: 30, size_sqft: 700, floor: null, facilities: ["mirrors"], photo_url: null,
    notes: null, active: true, sort: 0, hours: [{ weekday: 6, opens: "11:00", closes: "19:00" }] },
];

/** SAMPLE blocks: next Saturday for Hall A (whole day), relative to `now`. */
export function sampleHallBlocks(now: number = Date.now()): HallBlock[] {
  const today = istDay(new Date(now));
  const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
  const sat = new Date(Date.parse(today + "T00:00:00Z") + (((5 - dow + 7) % 7) || 7) * DAY).toISOString().slice(0, 10);
  const start = Date.parse(`${sat}T00:00:00+05:30`);
  return [{ id: "sb1", hall_id: "sh1", starts_at: new Date(start).toISOString(), ends_at: new Date(start + DAY).toISOString(), reason: "Sample: private event" }];
}

/** SAMPLE workshop requests (part D) from the sample artists to Vins Dance Co's halls, relative to `now`. */
export function sampleRequests(now: number = Date.now()) {
  const day = (n: number) => istDay(new Date(now + n * DAY));
  const at = (d: string, hm: string) => new Date(`${d}T${hm}:00+05:30`).toISOString();
  return [
    { id: "sr1", choreographer_id: "sa1", studio_id: "s1", hall_id: "sh1", starts_at: at(day(9), "18:00"), duration_minutes: 120, song: "Sample: new single", suggested_price_inr: 900,
      max_slots: 35, note: "Sample: would love the bigger mirror wall.", status: "pending" as const, studio_reply: null, workshop_id: null, created_at: new Date(now - DAY).toISOString(), responded_at: null },
    { id: "sr2", choreographer_id: "sa7", studio_id: "s1", hall_id: "sh2", starts_at: at(day(12), "10:00"), duration_minutes: 90, song: "Sample: krump beat", suggested_price_inr: 700,
      max_slots: 25, note: null, status: "declined" as const, studio_reply: "Fully booked that week", workshop_id: null, created_at: new Date(now - 3 * DAY).toISOString(), responded_at: new Date(now - 2 * DAY).toISOString() },
  ];
}

function sampleRow(id: string, [title, slug, choreo, , starts_at, mins, price, song, capacity, filled, interested]: Row): Workshop {
  const s = SAMPLE_STUDIOS.find((x) => x.slug === slug)!;
  return {
    id,
    title,
    studio: { slug: s.slug, name: s.name, area: s.area, refund_policy_preset: s.refund_policy_preset ?? null, refund_policy: s.refund_policy ?? null, phone: s.phone ?? null, whatsapp: s.whatsapp ?? null },
    choreographer_name: choreo,
    starts_at,
    duration_minutes: mins,
    price_inr: price,
    registration_url: null,
    song,
    video_url: null,
    video_kind: null,
    video_embed_url: null,
    capacity,
    seats_filled: filled,
    interested,
    trending: interested >= 10 || filled >= 0.8 * capacity,
    is_sample: true,
    poster_url: samplePoster(choreo),
  };
}

export const SAMPLE_WORKSHOPS: Workshop[] = rows.map((r, i) => sampleRow(`sample-${i}`, r));

const iso = (t: number) => new Date(t).toISOString();

/**
 * Sample workshops for the site with no database: the fixed ones above, plus three placed relative to `now` so every
 * booking state can always be seen (and tested): one on now, one that just ended today, and one that's full. The full
 * one is also a collab (two choreographers, migration 0040), so a card shows "A × B".
 */
export function sampleWorkshops(now: number = Date.now()): Workshop[] {
  const midnight = Date.parse(`${istDay(new Date(now))}T00:00:00+05:30`);
  // Ended at most an hour ago, but never before today's midnight (else it would already be removed).
  const overEnd = now - Math.min(60 * MIN, (now - midnight) / 2);
  const relative: [string, Row][] = [
    ["sample-on-now", ["Sample class that's on right now", "vins-dance-co", "Sample Artist Now", "", iso(now - 30 * MIN), 120, 700, "Sample: on now", 30, 18, 6]],
    ["sample-over", ["Sample class that just ended", "rtribe", "Sample Artist Over", "", iso(overEnd - 90 * MIN), 90, 600, "Sample: just ended", 25, 20, 4]],
    ["sample-full", ["Sample class that's full", "vins-dance-co", "Sample Artist Full", "", iso(now + 2 * DAY), 90, 800, "Sample: sold out", 20, 20, 9]],
  ];
  const collab = (w: Workshop) => (w.id === "sample-full" ? { ...w, artist_instagram: "sample.full", collab_name: "Sample Collab Artist", collab_instagram: "sample.collab" }
    // Early bird pricing (lib/price-tiers.ts): the first 22 spots at ₹550, then the regular price.
    : w.id === "sample-on-now" ? { ...w, price_tiers: [{ label: "Early bird", price_inr: 550, seats: 22 }] } : w);
  return [...SAMPLE_WORKSHOPS, ...relative.map(([id, r]) => collab(sampleRow(id, r)))].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}
