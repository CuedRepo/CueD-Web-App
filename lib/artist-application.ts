// Artist applications and profiles (part C): cleaning what an artist types. Pure, shared by the pages, the API and tests.
import { parseInstagramHandle } from "./instagram";
import { isOwnArtistMedia } from "./media";
import { cleanPhone, cleanWhatsapp } from "./studio-profile";
import { parseVideo } from "./video";

export type ArtistDetails = {
  name: string;
  instagram: string;
  phone: string;
  whatsapp: string | null;
  bio: string | null;
  showreel_url: string | null;
  experience: string | null;
  photo_url: string | null;
};

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const yes = (v: unknown) => v === true || v === "true" || v === "on" || v === "1";

/** A showreel: a YouTube or Instagram link (https), or null. false when it's something else. */
export function parseShowreel(v: unknown): string | null | false {
  if (!str(v)) return null;
  const p = parseVideo(v, null);
  if (!p || (p.kind !== "youtube" && p.kind !== "instagram")) return false;
  const url = str(v).startsWith("http") ? str(v) : `https://${str(v)}`;
  return /^https:\/\/[^\s"'<>]{3,490}$/i.test(url) ? url : false;
}

/**
 * Validates an application or a profile edit. Instagram and phone are required; WhatsApp may be "same as phone";
 * the photo must be this person's own upload (artists/{user_id}/…). No dance styles, no levels.
 */
export function parseArtistDetails(raw: Record<string, unknown>, userId: string): { data: ArtistDetails } | { error: string } {
  const name = str(raw.name).replace(/\s+/g, " ");
  if (!name) return { error: "Add your name as you'd like studios to see it." };
  if (name.length > 80) return { error: "Keep your name under 80 characters." };
  const ig = parseInstagramHandle(raw.instagram);
  if (!ig) return { error: ig === false ? "That doesn't look like an Instagram handle. Type it like @yourname." : "Add your Instagram handle." };
  const phone = cleanPhone(raw.phone);
  if (!phone) return { error: "Add a phone number studios can reach you on." };
  const whatsapp = yes(raw.whatsapp_same) ? cleanWhatsapp(phone) : str(raw.whatsapp) ? cleanWhatsapp(raw.whatsapp) : null;
  if (!yes(raw.whatsapp_same) && str(raw.whatsapp) && !whatsapp) return { error: "That WhatsApp number doesn't look right." };
  const bio = str(raw.bio);
  if (bio.length > 1000) return { error: "Keep your bio under 1,000 characters." };
  const experience = str(raw.experience);
  if (experience.length > 500) return { error: "Keep your experience under 500 characters." };
  const showreel = parseShowreel(raw.showreel_url);
  if (showreel === false) return { error: "Your showreel should be a YouTube or Instagram link." };
  const photo = str(raw.photo_url);
  if (photo && !isOwnArtistMedia(photo, userId)) return { error: "Upload your photo again: that file isn't one of your uploads." };
  return { data: { name, instagram: ig, phone, whatsapp, bio: bio || null, showreel_url: showreel, experience: experience || null, photo_url: photo || null } };
}

/** Plain words for the database's approval rules (migration 0025). */
export function applicationDbError(message: string | undefined): string {
  const m = message ?? "";
  const match = /artist_match:(\w{6})/.exec(m);
  if (match) return `Already on cueD as ${match[1]} (same Instagram or phone). Use "Link to this artist" instead.`;
  if (m.includes("already_artist")) return "This person already has an artist record.";
  if (m.includes("artist_taken")) return "That artist already has a login.";
  if (m.includes("artist_not_listed")) return "That artist isn't a listed artist any more.";
  if (m.includes("artist_missing")) return "That artist is no longer on cueD.";
  if (m.includes("application_decided")) return "That application was already decided.";
  if (m.includes("note_required")) return "Add a short note for the artist.";
  if (m.includes("instagram_taken")) return "Another artist on cueD has that Instagram handle.";
  if (m.includes("artist_applications_one_pending") || m.includes("duplicate key")) return "You already have an application waiting.";
  return "Couldn't save that. Try again.";
}
