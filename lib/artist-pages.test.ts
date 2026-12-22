import { describe, expect, it } from "vitest";
import { artistFacts, artistSections, isPlaceholderArtist, personKey, artistRow, artistSlug, choreos, cleanSlug, slugPattern, teaches, photoFinder } from "./artist-pages";

const studio = { slug: "dna", name: "DNA" };
const w = (id: string, name: string, starts_at: string, more: Record<string, unknown> = {}) => ({ id, choreographer_name: name, starts_at, studio, ...more });

describe("artist slugs", () => {
  it("are lower-case words joined by dashes", () => {
    expect(artistSlug("  Raghav   Nevatia ")).toBe("raghav-nevatia");
    expect(artistSlug("Mackly x Rtribe")).toBe("mackly-x-rtribe");
    expect(artistSlug("Shazeb Sheikh (Shazy)")).toBe("shazeb-sheikh-shazy");
    expect(artistSlug("José")).toBe("jose");
  });
  it("only accepts clean slugs from URLs", () => {
    expect(cleanSlug("raghav-nevatia")).toBe("raghav-nevatia");
    expect(cleanSlug("Raghav-Nevatia")).toBe("raghav-nevatia");
    expect(cleanSlug("a,b")).toBeNull();
    expect(cleanSlug("%E0%A4")).toBeNull();
    expect(cleanSlug("x%2Cchoreographer_name.eq.y")).toBeNull();
    expect(slugPattern("raghav-nevatia")).toBe("%raghav%nevatia%");
  });
  it("matches the main artist and the collab", () => {
    expect(teaches(w("1", "Sagar Chand", "2027-01-01T10:00:00Z", { collab_name: "Raghav Nevatia" }), "raghav-nevatia")).toBe(true);
    expect(teaches(w("1", "Raghav Nevatian", "2027-01-01T10:00:00Z"), "raghav-nevatia")).toBe(false);
  });
});

describe("artistRow", () => {
  it("lists each artist once, soonest first, with a face and a count", () => {
    const row = artistRow([
      w("2", "B Artist", "2027-01-03T10:00:00Z"),
      w("1", "A Artist", "2027-01-02T10:00:00Z", { collab_name: "B Artist" }),
      w("3", "B Artist", "2027-01-04T10:00:00Z", { artist_photo_url: "https://x/b.jpg" }),
    ], 0);
    expect(row.map((a) => [a.slug, a.count, a.photo])).toEqual([["a-artist", 1, null], ["b-artist", 3, "https://x/b.jpg"]]);
    expect(row[0].next).toMatch(/2 Jan/);
  });
});

describe("artist page facts", () => {
  it("takes the most common spelling, handle, face and studios", () => {
    const ws = [
      w("1", "Raghav Nevatia", "2027-01-09T10:00:00Z", { artist_instagram: "raghav", artist_photo_url: "https://x/r.jpg" }),
      w("2", "raghav  nevatia", "2027-01-10T10:00:00Z"),
      w("3", "Raghav Nevatia", "2027-01-11T10:00:00Z", { studio: { slug: "vins", name: "Vins" } }),
    ];
    expect(artistFacts(ws, "raghav-nevatia")).toEqual({ name: "Raghav Nevatia", instagram: "raghav", photo: "https://x/r.jpg", studios: ["DNA", "Vins"] });
    expect(artistFacts(ws, "someone-else")).toBeNull();
  });
  it("collects each choreo video once, newest first", () => {
    const ws = [
      w("1", "A", "2026-12-01T10:00:00Z", { video_url: "https://youtu.be/jiSnYx3rYNg", song: "Old" }),
      w("2", "A", "2027-01-01T10:00:00Z", { video_url: "https://www.instagram.com/reel/abc123/?igsh=x", song: "New" }),
      w("3", "A", "2027-01-02T10:00:00Z", { video_url: "https://www.youtube.com/watch?v=jiSnYx3rYNg" }),
      w("4", "A", "2027-01-03T10:00:00Z", { video_url: "not a link" }),
    ];
    const c = choreos(ws);
    expect(c.map((x) => x.video.kind)).toEqual(["youtube", "instagram"]);
    expect(c[1].song).toBe("New");
  });
});

describe("artistSections", () => {
  it("lists artists teaching soon first, then listed ones A to Z, each person once, without test names", () => {
    const soon = artistRow([w("1", "Zed Artist", "2027-01-02T10:00:00Z"), w("2", "Leonel Sequeira", "2027-01-03T10:00:00Z")], 0);
    const { teaching, listed } = artistSections(soon, [
      { name: "zed  artist", photo: "https://x/z.jpg" },
      { name: "Leonel Sequeria" },
      { name: "Simran Jat" }, { name: "Simran Jatt" },
      { name: "Enette D'Souza" }, { name: "Enette Dsouza" },
      { name: "Bea Artist" },
      { name: "Test Artist A" }, { name: "QA Bot" }, { name: "cueD Test" }, { name: "Aarav S." },
    ]);
    expect(teaching.map((a) => [a.name, a.photo])).toEqual([["Zed Artist", "https://x/z.jpg"], ["Leonel Sequeira", null]]);
    expect(listed.map((a) => a.name)).toEqual(["Bea Artist", "Enette D'Souza", "Simran Jat"]);
  });
  it("spots placeholders and known spellings", () => {
    expect(isPlaceholderArtist("Test Artist (split check)")).toBe(true);
    expect(isPlaceholderArtist("Testa Rossa")).toBe(false);
    expect(personKey("Noel Alexander")).toBe(personKey("Alexander Noel"));
    expect(personKey("Ankit x Riya")).toBe(personKey("Ankit & Riya"));
    expect(personKey("Harsh Kumar")).not.toBe(personKey("Harsh Bhagchandani"));
  });
});

describe("photoFinder", () => {
  const find = photoFinder([
    { name_key: "jordan yashaswi", photo_url: "j.webp" },
    { name_key: "cherry", photo_url: "c.webp" },
    { name_key: "enette d'souza", photo_url: "e.webp" },
    { name_key: "sagar bora", photo_url: "s1.webp" },
    { name_key: "sagar chand", photo_url: "s2.webp" },
  ]);
  it("matches exactly, by person and by a unique first name", () => {
    expect(find("Jordan Yashaswi")).toBe("j.webp");
    expect(find("Enette Dsouza")).toBe("e.webp");
    expect(find("Jordan")).toBe("j.webp");
    expect(find("Cherry Boi")).toBe("c.webp");
  });
  it("never guesses between two people", () => {
    expect(find("Sagar")).toBeNull();
    expect(find("Sagar Kumar")).toBeNull();
    expect(find(null)).toBeNull();
  });
});
