import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ARTIST_CODE_ALPHABET, MemoryArtistStore, artistDisplay, createOrFindArtist, findOrCreateLegacyArtist, isArtistCode, likelyDuplicates,
  normalizeName, parseNewArtist, phoneKey, randomArtistCode, sameName, searchArtists, type Artist,
} from "./artist-core";

const artist = (over: Partial<Artist> & { phone?: string | null }): Artist & { phone?: string | null } => ({
  id: over.id ?? "x", code: over.code ?? "ABCDEF", name: over.name ?? "Someone", instagram: over.instagram ?? null,
  photo_url: null, status: over.status ?? "listed", phone: over.phone ?? null,
});

const store = () => {
  let n = 0;
  return new MemoryArtistStore([
    artist({ id: "him", code: "HMN6DL", name: "Himanshu Dulani", instagram: "Himanshu.Dulani", phone: "+91 98765 43210" }),
    artist({ id: "son", code: "S8NA88", name: "Sonali Bhadauria", instagram: "sonali.b", status: "approved" }),
    artist({ id: "old", code: "ANV5SH", name: "Anvi Shetty" }),
    artist({ id: "gone", code: "GN2XYZ", name: "Banned Person", instagram: "banned.one", status: "suspended" }),
  ], () => `new${++n}`);
};

describe("normalizeName / sameName", () => {
  it("ignores case, spaces, dots, dashes and accents", () => {
    expect(normalizeName("Himanshu Dulani")).toBe("himanshudulani");
    expect(normalizeName("himanshu.dulani")).toBe("himanshudulani");
    expect(normalizeName("  HIMANSHU   DULANI ")).toBe("himanshudulani");
    expect(normalizeName("Zoë D'Souza")).toBe("zoedsouza");
    expect(sameName("Himanshu Dulani", "himanshu.dulani")).toBe(true);
    expect(sameName("Himanshu Dulani", "Himanshu D")).toBe(false);
    expect(sameName("", " . ")).toBe(false);
  });
  it("groups likely duplicates for the admin", () => {
    const groups = likelyDuplicates([{ id: "1", name: "Himanshu Dulani" }, { id: "2", name: "himanshu.dulani" }, { id: "3", name: "Jordan" }]);
    expect(groups).toHaveLength(1);
    expect(groups[0].map((a) => a.id)).toEqual(["1", "2"]);
  });
});

describe("cueD artist IDs", () => {
  it("uses an alphabet without 0, O, 1 or I", () => {
    expect(ARTIST_CODE_ALPHABET).toHaveLength(32);
    for (const c of "0O1I") expect(ARTIST_CODE_ALPHABET).not.toContain(c);
    expect(new Set(ARTIST_CODE_ALPHABET).size).toBe(ARTIST_CODE_ALPHABET.length);
  });
  it("matches the alphabet the database uses (migration 0023)", () => {
    const sql = readFileSync(join(__dirname, "../supabase/migrations/0023_artist_directory.sql"), "utf8");
    expect(sql).toContain(`alphabet constant text := '${ARTIST_CODE_ALPHABET}'`);
  });
  it("makes 6-character codes from that alphabet and recognises them in any case", () => {
    for (let i = 0; i < 200; i++) {
      const c = randomArtistCode();
      expect(c).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
      expect(isArtistCode(c.toLowerCase())).toBe(true);
    }
    expect(isArtistCode("A7K2Q9")).toBe(true);
    expect(isArtistCode("A0K2Q9")).toBe(false); // has a zero
    expect(isArtistCode("A7K2Q")).toBe(false);
  });
});

describe("parseNewArtist", () => {
  it("reuses the Instagram handle parser", () => {
    expect(parseNewArtist({ name: "Meera", instagram: "https://www.instagram.com/meera.k/" })).toMatchObject({ data: { instagram: "meera.k" } });
    expect(parseNewArtist({ name: "Meera", instagram: "@meera.k" })).toMatchObject({ data: { instagram: "meera.k" } });
    expect(parseNewArtist({ name: "Meera", instagram: "not a handle" })).toHaveProperty("error");
  });
  it("needs a name and a handle or phone; email is optional but checked", () => {
    expect(parseNewArtist({ instagram: "@x" })).toHaveProperty("error");
    expect(parseNewArtist({ name: "Meera" })).toHaveProperty("error");
    expect(parseNewArtist({ name: "Meera", phone: "98765 43210" })).toMatchObject({ data: { phone: "9876543210", instagram: null, email: null } });
    expect(parseNewArtist({ name: "Meera", phone: "12" })).toHaveProperty("error");
    expect(parseNewArtist({ name: "Meera", phone: "9876543210", email: "nope" })).toHaveProperty("error");
    expect(parseNewArtist({ name: " Meera  K ", phone: "9876543210", email: "Meera@Example.com" })).toMatchObject({ data: { name: "Meera K", email: "meera@example.com" } });
  });
  it("matches phones on their last 10 digits", () => {
    expect(phoneKey("+91 98765 43210")).toBe("9876543210");
    expect(phoneKey("09876543210")).toBe("9876543210");
    expect(phoneKey("123")).toBeNull();
  });
});

describe("createOrFindArtist (the duplicate guard)", () => {
  it("returns the existing artist for the same handle in a different case, and creates nothing", async () => {
    const s = store();
    const r = await createOrFindArtist(s, { name: "H Dulani", instagram: "himanshu.DULANI", phone: null, email: null }, "studio-2");
    expect(r).toMatchObject({ kind: "existing", artist: { id: "him", code: "HMN6DL" }, matchedBy: "instagram" });
    expect(s.artists).toHaveLength(4);
  });
  it("returns the existing artist for the same phone typed differently", async () => {
    const s = store();
    const r = await createOrFindArtist(s, { name: "Himanshu", instagram: null, phone: "9876543210", email: null }, "studio-2");
    expect(r).toMatchObject({ kind: "existing", artist: { id: "him" }, matchedBy: "phone" });
  });
  it("asks 'Is this them?' for a matching name, and adds only when told to", async () => {
    const s = store();
    const input = { name: "himanshu.dulani", instagram: "another.himanshu", phone: null, email: null };
    expect(await createOrFindArtist(s, input, "s1")).toMatchObject({ kind: "similar", matches: [{ id: "him" }] });
    expect(s.artists).toHaveLength(4);
    const forced = await createOrFindArtist(s, input, "s1", true);
    expect(forced).toMatchObject({ kind: "created", artist: { name: "himanshu.dulani", instagram: "another.himanshu", status: "listed" } });
    expect(s.artists).toHaveLength(5);
  });
  it("creates a new listed artist with a cueD ID when nothing matches", async () => {
    const s = store();
    const r = await createOrFindArtist(s, { name: "Meera K", instagram: "meera.k", phone: null, email: "meera@example.com" }, "s1");
    expect(r.kind).toBe("created");
    if (r.kind === "created") expect(isArtistCode(r.artist.code)).toBe(true);
  });
  it("refuses a handle that belongs to a suspended artist", async () => {
    expect(await createOrFindArtist(store(), { name: "Someone", instagram: "BANNED.one", phone: null, email: null }, "s1")).toEqual({ kind: "unavailable" });
  });
});

describe("findOrCreateLegacyArtist (older apps sending only a name and handle)", () => {
  it("links the same handle with different case to the same artist", async () => {
    const s = store();
    const a = await findOrCreateLegacyArtist(s, "Himanshu", "HIMANSHU.dulani", "s2");
    const b = await findOrCreateLegacyArtist(s, "Himanshu Dulani", "himanshu.dulani", "s3");
    expect(a).toMatchObject({ id: "him" });
    expect(b).toMatchObject({ id: "him" });
    expect(s.artists).toHaveLength(4);
  });
  it("gives a handle-less listed artist with the same name the new handle instead of a duplicate", async () => {
    const s = store();
    const a = await findOrCreateLegacyArtist(s, "anvi  shetty", "anvi.dance", "s3");
    expect(a).toMatchObject({ id: "old", instagram: "anvi.dance" });
    expect(s.artists).toHaveLength(4);
  });
  it("links a name-only workshop to the artist with that name, else creates one once", async () => {
    const s = store();
    expect(await findOrCreateLegacyArtist(s, "Sonali  Bhadauria", null, "s1")).toMatchObject({ id: "son" });
    const first = await findOrCreateLegacyArtist(s, "Brand New", null, "s1");
    const again = await findOrCreateLegacyArtist(s, "brand.new", null, "s2");
    expect(again).toMatchObject({ id: (first as Artist).id });
    expect(s.artists).toHaveLength(5);
  });
  it("never links to a suspended artist", async () => {
    expect(await findOrCreateLegacyArtist(store(), "Banned", "banned.one", "s1")).toHaveProperty("error");
  });
});

describe("searchArtists and artistDisplay", () => {
  const list = store().artists;
  it("finds by name, @handle or cueD ID, approved first, never suspended", () => {
    expect(searchArtists(list, "hmn6dl").map((a) => a.id)).toEqual(["him"]);
    expect(searchArtists(list, "@sonali").map((a) => a.id)).toEqual(["son"]);
    expect(searchArtists(list, "himanshu.dulani").map((a) => a.id)).toEqual(["him"]);
    expect(searchArtists(list, "banned")).toEqual([]);
    expect(searchArtists(list, "")[0].status).not.toBe("suspended");
  });
  it("gives the two fields every workshop keeps", () => {
    expect(artistDisplay({ name: "Sonali Bhadauria", instagram: "sonali.b" })).toEqual({ choreographer_name: "Sonali Bhadauria", artist_instagram: "sonali.b" });
  });
});
