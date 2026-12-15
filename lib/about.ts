/**
 * The About page's content. The admin edits it in Admin → About page; it's stored as one JSON value in
 * site_settings (key "about_page", migration 0041). Until something is saved, or if the stored value is missing a
 * part, the page shows DEFAULT_ABOUT for that part.
 */
export type Founder = { name: string; role: string; instagram: string; photo: string };

export type AboutContent = {
  /** Big heading, first part (cream) and second part (red). */
  heading: string;
  headingRed: string;
  /** The paragraph(s) under the heading. A blank line starts a new paragraph. */
  story: string;
  foundersTitle: string;
  founders: Founder[];
  contactTitle: string;
  contactText: string;
  contactEmail: string;
};

export const ABOUT_KEY = "about_page";
export const MAX_FOUNDERS = 8;

export const DEFAULT_ABOUT: AboutContent = {
  heading: "Made for dancers,",
  headingRed: "by dancers.",
  story: "Finding a workshop in Bengaluru meant scrolling a dozen Instagram pages and DMing for the price. cueD puts every workshop in the city in one place: who's teaching, which song, where, and how full the class is.",
  foundersTitle: "The founders",
  founders: [
    { name: "Nikhil Agarwal", role: "Co-founder", instagram: "_.nikhil.agarwal._", photo: "/founders/nikhil.webp" },
    { name: "Parag Bramh", role: "Co-founder", instagram: "par_aag_", photo: "/founders/parag.webp" },
  ],
  contactTitle: "Get in touch",
  contactText: "Run a studio or teach workshops? We'd love to list you. Questions, ideas or just want to say hi? Write to us at",
  contactEmail: "admin@getcued.in",
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

/** An Instagram handle from "@name", "name" or an instagram.com link; "" when it isn't a valid handle. */
export function cleanHandle(v: unknown): string {
  const s = str(v, 200).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : "";
}

export const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Our own photo addresses only: a file in /public or a https URL (our Storage bucket). */
const cleanPhoto = (v: unknown) => {
  const s = str(v, 500);
  return /^\/[A-Za-z0-9/_.-]+$/.test(s) || /^https:\/\/[^\s"'<>]+$/.test(s) ? s : "";
};

/** Stored value → content the page can show. Anything missing or malformed falls back to the default for that part. */
export function normalizeAbout(raw: unknown): AboutContent {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const or = (v: string, d: string) => v || d;
  const founders = Array.isArray(r.founders)
    ? r.founders.slice(0, MAX_FOUNDERS).map((f) => {
        const o = (f && typeof f === "object" ? f : {}) as Record<string, unknown>;
        return { name: str(o.name, 80), role: str(o.role, 60), instagram: cleanHandle(o.instagram), photo: cleanPhoto(o.photo) };
      }).filter((f) => f.name)
    : DEFAULT_ABOUT.founders;
  const email = str(r.contactEmail, 120);
  return {
    heading: or(str(r.heading, 80), DEFAULT_ABOUT.heading),
    headingRed: typeof r.headingRed === "string" ? str(r.headingRed, 80) : DEFAULT_ABOUT.headingRed,
    story: or(str(r.story, 2000), DEFAULT_ABOUT.story),
    foundersTitle: or(str(r.foundersTitle, 60), DEFAULT_ABOUT.foundersTitle),
    founders,
    contactTitle: or(str(r.contactTitle, 60), DEFAULT_ABOUT.contactTitle),
    contactText: typeof r.contactText === "string" ? str(r.contactText, 600) : DEFAULT_ABOUT.contactText,
    contactEmail: typeof r.contactEmail === "string" ? (validEmail(email) ? email : "") : DEFAULT_ABOUT.contactEmail,
  };
}

/** Initials for a founder without a photo. */
export const founderInitials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
