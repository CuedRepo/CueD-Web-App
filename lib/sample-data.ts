// Used only when Supabase is not configured, so the site runs out of the box.
// Studios are real; every workshop here is a SAMPLE placeholder (mirrors supabase/seed.sql).
import type { Studio, Workshop, Level } from "./types";

export const SAMPLE_STUDIOS: Studio[] = [
  { id: "s1", slug: "vins-dance-co", name: "Vins Dance Co", area: "Koramangala", instagram: null, website: "https://tribe.best/p/vinsdanceco/regular-dance-classes", description: "Regular weekend workshops with local and visiting choreographers." },
  { id: "s2", slug: "dna", name: "DNA", area: null, instagram: null, website: null, description: null },
  { id: "s3", slug: "dance-in", name: "Dance-In", area: null, instagram: null, website: null, description: null },
  { id: "s4", slug: "rtribe", name: "Rtribe", area: null, instagram: null, website: null, description: null },
];

const rows: [string, string, string, string, Level, string, number, number][] = [
  ["Groove foundations + 32-count combo", "vins-dance-co", "Aarav S.", "Hip-hop", "Open level", "2026-11-28T11:00:00+05:30", 120, 700],
  ["Heels choreo to a slow R&B track", "dna", "Meera K.", "Heels", "Intermediate", "2026-11-28T16:00:00+05:30", 90, 900],
  ["Floorwork and release basics", "rtribe", "Kabir R.", "Contemporary", "Beginner", "2026-11-29T10:30:00+05:30", 120, 800],
  ["Bollywood remix choreography", "dance-in", "Ishita P.", "Bollywood", "Open level", "2026-11-29T17:00:00+05:30", 90, 600],
  ["Guest masterclass: commercial choreo", "vins-dance-co", "Visiting artist (TBA)", "Commercial", "Advanced", "2026-12-05T12:00:00+05:30", 120, 1500],
  ["Popping drills + musicality", "dna", "Rohan D.", "Popping", "Intermediate", "2026-12-05T18:00:00+05:30", 90, 800],
  ["Krump character and stomps", "rtribe", "Tara N.", "Krump", "Open level", "2026-12-06T11:00:00+05:30", 120, 700],
  ["Semi-classical piece, 2 sections", "dance-in", "Ishita P.", "Semi-classical", "Beginner", "2026-12-06T15:00:00+05:30", 90, 700],
  ["Heels for beginners: walks, turns, floor", "vins-dance-co", "Meera K.", "Heels", "Beginner", "2026-12-12T16:30:00+05:30", 120, 900],
  ["Hip-hop choreography, 2 tracks", "dna", "Aarav S.", "Hip-hop", "Intermediate", "2026-12-13T11:00:00+05:30", 90, 800],
  ["Partnering and lifts lab", "rtribe", "Kabir R.", "Contemporary", "Advanced", "2026-12-13T17:30:00+05:30", 120, 1000],
  ["Year-end Bollywood intensive", "dance-in", "Visiting artist (TBA)", "Bollywood", "Open level", "2026-12-19T10:00:00+05:30", 180, 1800],
  ["Dancehall steps and vibes", "vins-dance-co", "Tara N.", "Dancehall", "Open level", "2026-12-20T16:00:00+05:30", 120, 700],
  ["Locking fundamentals", "dna", "Rohan D.", "Locking", "Beginner", "2026-12-27T12:00:00+05:30", 120, 700],
];

export const SAMPLE_WORKSHOPS: Workshop[] = rows.map(([title, slug, choreo, style, level, starts_at, mins, price], i) => {
  const s = SAMPLE_STUDIOS.find((x) => x.slug === slug)!;
  return {
    id: `sample-${i}`,
    title,
    studio: { slug: s.slug, name: s.name, area: s.area },
    choreographer_name: choreo,
    style,
    level,
    starts_at,
    duration_minutes: mins,
    price_inr: price,
    registration_url: null,
    is_sample: true,
  };
});
