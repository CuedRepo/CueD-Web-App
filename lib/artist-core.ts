// The shared artist directory (part A): pure rules with no database, so they can be unit-tested and reused by the
// Supabase store (lib/artists.ts) and the in-memory sample store. One real person = one artist record.
import { parseInstagramHandle } from "./instagram";
import { cleanPhone } from "./studio-profile";

/** cueD artist IDs: 6 characters with no 0/O/1/I. Same alphabet as gen_artist_code() in migration 0023. */
export const ARTIST_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const ARTIST_CODE_LENGTH = 6;
const CODE_RE = new RegExp(`^[${ARTIST_CODE_ALPHABET}]{${ARTIST_CODE_LENGTH}}$`);

/** True for something shaped like a cueD artist ID (any case). */
export const isArtistCode = (s: string) => CODE_RE.test(s.trim().toUpperCase());

/** A fresh random code (sample mode only; the database makes the real ones). */
export function randomArtistCode(rand: () => number = Math.random): string {
  let c = "";
  for (let i = 0; i < ARTIST_CODE_LENGTH; i++) c += ARTIST_CODE_ALPHABET[Math.floor(rand() * ARTIST_CODE_ALPHABET.length)];
  return c;
}

/** Shown when "+ Add a new artist" finds them already on cueD (same handle or phone). */
export const EXISTING_ARTIST_MESSAGE = "Already on cueD, we picked them for you.";

export type ArtistStatus = "listed" | "approved" | "suspended";

/** The public face of an artist: what pickers, search and the API show. */
export type Artist = {
  id: string;
  code: string;
  slug?: string;
  name: string;
  instagram: string | null;
  photo_url: string | null;
  status: ArtistStatus;
};

/**
 * A name reduced for "is this the same person?": lower case, accents dropped, and spaces, dots, dashes and
 * underscores ignored. "Himanshu Dulani", "himanshu.dulani" and "HIMANSHU  DULANI" all become "himanshudulani".
 */
export function normalizeName(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s._\-'’]+/g, "");
}

/** True when two names are the same once normalised (see normalizeName). */
export const sameName = (a: string, b: string) => {
  const x = normalizeName(a), y = normalizeName(b);
  return x.length > 0 && x === y;
};

/** The longest word of a name, used to fetch candidates before comparing normalised names. */
export function longestNamePart(name: string): string {
  return name.split(/[\s._\-]+/).filter(Boolean).sort((a, b) => b.length - a.length)[0] ?? "";
}

/** Phones match on their last 10 digits, so +91 98765 43210 and 9876543210 are the same number. */
export const phoneKey = (phone: string | null | undefined) => {
  const d = String(phone ?? "").replace(/\D/g, "");
  return d.length >= 8 ? d.slice(-10) : null;
};

export type NewArtistInput = { name: string; instagram: string | null; phone: string | null; email: string | null };

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Cleans what a studio typed in "+ Add a new artist". Needs a name and either an Instagram handle or a phone number.
 * Email is optional (it lets us send the artist their cueD ID).
 */
export function parseNewArtist(raw: Record<string, unknown>): { data: NewArtistInput } | { error: string } {
  const name = String(raw.name ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Add the artist's name." };
  if (name.length > 80) return { error: "Keep the name under 80 characters." };
  const ig = parseInstagramHandle(raw.instagram);
  if (ig === false) return { error: "That doesn't look like an Instagram handle. Type it like @artist." };
  const phoneRaw = String(raw.phone ?? "").trim();
  const phone = phoneRaw ? cleanPhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "That phone number doesn't look right." };
  if (!ig && !phone) return { error: "Add their Instagram handle or phone number, so we don't list the same artist twice." };
  const email = String(raw.email ?? "").trim().toLowerCase() || null;
  if (email && (!EMAIL_RE.test(email) || email.length > 200)) return { error: "That email doesn't look right." };
  return { data: { name, instagram: ig, phone, email } };
}

/** What the directory store must do. Implemented over Supabase (lib/artists.ts) and in memory (sample mode, tests). */
export interface ArtistStore {
  /** The artist with this Instagram handle, any case, any status. */
  byInstagram(handle: string): Promise<Artist | null>;
  /** The artist whose stored phone has these last 10 digits, any status. */
  byPhoneKey(key: string): Promise<Artist | null>;
  /** Artists whose name might match (the caller compares normalised names); not suspended. */
  nameCandidates(name: string): Promise<Artist[]>;
  /** Adds a listed artist and its contacts. Returns the existing artist instead if the handle was taken meanwhile. */
  insertListed(input: NewArtistInput, studioId: string | null): Promise<Artist>;
  /** Gives a listed artist with no handle yet this handle (old clients that send name + handle). */
  setInstagram?(id: string, handle: string): Promise<void>;
}

export type CreateResult =
  | { kind: "existing"; artist: Artist; matchedBy: "instagram" | "phone" }
  | { kind: "similar"; matches: Artist[] }
  | { kind: "created"; artist: Artist }
  | { kind: "unavailable" };

/**
 * The duplicate guard behind "+ Add a new artist":
 * 1. A handle or phone already on cueD returns that artist instead of creating one (suspended ones are refused).
 * 2. A name that matches someone already listed asks "Is this them?" unless the studio confirmed (`force`).
 * 3. Only then is a new listed artist created.
 */
export async function createOrFindArtist(store: ArtistStore, input: NewArtistInput, studioId: string | null, force = false): Promise<CreateResult> {
  const hit = (input.instagram && (await store.byInstagram(input.instagram)))
    || (phoneKey(input.phone) && (await store.byPhoneKey(phoneKey(input.phone)!)));
  if (hit) {
    if (hit.status === "suspended") return { kind: "unavailable" };
    return { kind: "existing", artist: hit, matchedBy: input.instagram && hit.instagram?.toLowerCase() === input.instagram.toLowerCase() ? "instagram" : "phone" };
  }
  if (!force) {
    const matches = (await store.nameCandidates(input.name)).filter((a) => a.status !== "suspended" && sameName(a.name, input.name));
    if (matches.length) return { kind: "similar", matches: matches.slice(0, 5) };
  }
  return { kind: "created", artist: await store.insertListed(input, studioId) };
}

/**
 * For API callers that still send only `choreographer_name` (+ optional `artist_instagram`), e.g. older Android builds.
 * Links the workshop to one artist without ever making a duplicate:
 * - a known handle links to that artist;
 * - a new handle links to a listed, handle-less artist with the same name (and gives them the handle), else creates one;
 * - no handle links to an artist with the same name if there is one, else creates one.
 */
export async function findOrCreateLegacyArtist(store: ArtistStore, name: string, instagram: string | null, studioId: string | null): Promise<Artist | { error: string }> {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return { error: "choreographer_name is required" };
  if (instagram) {
    const hit = await store.byInstagram(instagram);
    if (hit) return hit.status === "suspended" ? { error: "That artist isn't available on cueD right now." } : hit;
  }
  const same = (await store.nameCandidates(clean)).filter((a) => a.status !== "suspended" && sameName(a.name, clean));
  if (instagram) {
    const bare = same.find((a) => !a.instagram && a.status === "listed");
    if (bare && store.setInstagram) {
      await store.setInstagram(bare.id, instagram);
      return { ...bare, instagram };
    }
    return store.insertListed({ name: clean, instagram, phone: null, email: null }, studioId);
  }
  // Prefer an approved artist, then one with no handle (as the backfill links name-only workshops), then the oldest.
  const pick = same.find((a) => a.status === "approved") ?? same.find((a) => !a.instagram) ?? same[0];
  return pick ?? store.insertListed({ name: clean, instagram: null, phone: null, email: null }, studioId);
}

/** The two copies every workshop keeps, so cards, emails and older apps work unchanged. */
export const artistDisplay = (a: Pick<Artist, "name" | "instagram">) => ({ choreographer_name: a.name, artist_instagram: a.instagram });

/** Simple in-memory store: sample mode (no database) and unit tests. */
export class MemoryArtistStore implements ArtistStore {
  constructor(public artists: (Artist & { phone?: string | null; email?: string | null; created_by_studio?: string | null })[] = [], private nextId = () => `a${Math.random().toString(36).slice(2, 10)}`) {}
  async byInstagram(handle: string) {
    return this.artists.find((a) => a.instagram?.toLowerCase() === handle.toLowerCase()) ?? null;
  }
  async byPhoneKey(key: string) {
    return this.artists.find((a) => phoneKey(a.phone) === key) ?? null;
  }
  async nameCandidates(name: string) {
    const part = normalizeName(longestNamePart(name));
    return this.artists.filter((a) => a.status !== "suspended" && normalizeName(a.name).includes(part));
  }
  async insertListed(input: NewArtistInput, studioId: string | null) {
    if (input.instagram) {
      const taken = await this.byInstagram(input.instagram);
      if (taken) return taken;
    }
    const used = new Set(this.artists.map((a) => a.code));
    let code = randomArtistCode();
    while (used.has(code)) code = randomArtistCode();
    const a = { id: this.nextId(), code, name: input.name, instagram: input.instagram, photo_url: null, status: "listed" as const, phone: input.phone, email: input.email, created_by_studio: studioId };
    this.artists.push(a);
    return a;
  }
  async setInstagram(id: string, handle: string) {
    const a = this.artists.find((x) => x.id === id);
    if (a) a.instagram = handle;
  }
}

/** Search across name, @handle and cueD ID (the picker's rules), approved and listed only, approved first, max 20. */
export function searchArtists<T extends Artist>(list: T[], query: string, limit = 20): T[] {
  const q = query.trim();
  const visible = list.filter((a) => a.status !== "suspended");
  if (!q) return visible.slice(0, limit);
  const handle = q.replace(/^@/, "").toLowerCase();
  const n = normalizeName(q);
  const code = q.toUpperCase();
  const score = (a: T) =>
    a.code === code ? 0
      : a.instagram?.toLowerCase() === handle ? 1
        : normalizeName(a.name).startsWith(n) ? 2
          : (a.instagram?.toLowerCase().includes(handle) || normalizeName(a.name).includes(n)) ? 3 : -1;
  return visible
    .map((a) => [a, score(a)] as const)
    .filter(([, s]) => s >= 0)
    .sort((x, y) => x[1] - y[1] || (x[0].status === "approved" ? 0 : 1) - (y[0].status === "approved" ? 0 : 1) || x[0].name.localeCompare(y[0].name))
    .slice(0, limit)
    .map(([a]) => a);
}

/** Likely duplicates for the admin: artists whose names match once spaces and dots are ignored. */
export function likelyDuplicates<T extends Pick<Artist, "id" | "name">>(list: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const a of list) {
    const k = normalizeName(a.name);
    if (k) groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}
