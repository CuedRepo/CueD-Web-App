// Studio profile fields (feature C): cleaning input from forms and the API, and building contact links.
// Shared by the studio dashboard, the admin page, the API and the public studio pages.
import { cleanFacilities } from "./facilities";
import { safeFocus } from "./poster-focus";

export const ABOUT_MAX = 600;

export type StudioProfile = {
  about: string | null;
  phone: string | null;
  whatsapp: string | null;
  hours: string | null;
  google_maps_url: string | null;
  google_rating: number | null;
  google_review_count: number | null;
  facilities: string[];
  cover_image_url: string | null;
};

export const PROFILE_KEYS = ["about", "phone", "whatsapp", "hours", "google_maps_url", "google_rating", "google_review_count", "facilities", "cover_image_url"] as const;

const text = (v: unknown, max: number) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || null;
};

/** Only plain https links, with no characters that could break out of a CSS url() or an attribute. */
export function safeUrl(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return /^https:\/\/[^\s"'()<>\\]{3,490}$/i.test(s) ? s : null;
}

/** The image on a workshop card: the studio's poster, else the artist's photo from the artist directory, else none (drawn). */
export function cardImage(w: { poster_url?: string | null; artist_photo_url?: string | null }): string | null {
  return safeUrl(w.poster_url) ?? safeUrl(w.artist_photo_url);
}

/** Where to centre the card image (a CSS object-position): on the faces in the poster, when they were found (0034). */
export function cardFocus(w: { poster_url?: string | null; poster_focus?: string | null }): string | undefined {
  return (safeUrl(w.poster_url) && safeFocus(w.poster_focus)) || undefined;
}

/** Phone as typed digits with an optional leading +, e.g. "+91 98765 43210" -> "+919876543210". */
export function cleanPhone(v: unknown): string | null {
  const s = String(v ?? "").trim();
  const digits = s.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return (s.startsWith("+") ? "+" : "") + digits;
}

/** WhatsApp number: digits only. A 10-digit Indian mobile (or 0-prefixed) becomes 91XXXXXXXXXX. */
export function cleanWhatsapp(v: unknown): string | null {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return /^[0-9]{11,15}$/.test(d) ? d : null;
}

/** A Google rating between 1 and 5, one decimal place. */
export function cleanRating(v: unknown): number | null {
  if (v == null || String(v).trim() === "") return null;
  const n = Math.round(Number(String(v).replace(",", ".")) * 10) / 10;
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
}

const cleanCount = (v: unknown) => {
  if (v == null || String(v).trim() === "") return null;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 && n < 10_000_000 ? n : null;
};

/** Accepts an Instagram handle, @handle or profile link and returns the bare handle. */
export function cleanInstagram(v: unknown): string | null {
  const s = String(v ?? "").trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : null;
}

/** Cleans every profile field from a form or JSON body. Bad values become null rather than failing the save. */
export function normalizeProfile(get: (k: string) => unknown): StudioProfile {
  const fac = get("facilities");
  return {
    about: text(get("about"), ABOUT_MAX),
    phone: cleanPhone(get("phone")),
    whatsapp: cleanWhatsapp(get("whatsapp")),
    hours: text(get("hours"), 120),
    google_maps_url: safeUrl(get("google_maps_url")),
    google_rating: cleanRating(get("google_rating")),
    google_review_count: cleanCount(get("google_review_count")),
    facilities: cleanFacilities(fac),
    cover_image_url: safeUrl(get("cover_image_url")),
  };
}

/** Parameters for the update_my_studio_profile RPC. */
export const profileRpcArgs = (p: StudioProfile) => ({
  p_about: p.about, p_phone: p.phone, p_whatsapp: p.whatsapp, p_hours: p.hours, p_google_maps_url: p.google_maps_url,
  p_google_rating: p.google_rating, p_google_review_count: p.google_review_count, p_facilities: p.facilities, p_cover_image_url: p.cover_image_url,
});

/** wa.me link with a friendly first message, or null when the studio has no WhatsApp number. */
export function whatsappUrl(s: { name: string; whatsapp?: string | null }): string | null {
  if (!s.whatsapp) return null;
  const msg = `Hi ${s.name}, I found you on cueD and have a question about a workshop.`;
  return `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(msg)}`;
}

/** "30+" for review counts over 10, so the chip doesn't go stale every week. */
export function reviewCountLabel(n: number | null | undefined): string | null {
  if (!n) return null;
  if (n < 10) return String(n);
  const step = n < 100 ? 10 : n < 1000 ? 50 : 500;
  return `${Math.floor(n / step) * step}+`;
}

/** "★ 4.9 · 30+ Google reviews", or null without a rating. */
export function ratingLabel(s: { google_rating?: number | null; google_review_count?: number | null }): string | null {
  if (!s.google_rating) return null;
  const count = reviewCountLabel(s.google_review_count);
  return `★ ${Number(s.google_rating).toFixed(1)}${count ? ` · ${count} Google review${s.google_review_count === 1 ? "" : "s"}` : ""}`;
}
