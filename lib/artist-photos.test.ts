import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARTIST_PHOTO_NAMES, libraryPhoto } from "./artist-photos";

type Entry = { slug: string; name: string; aliases: string[]; file: string; photo_url: string; source_url: string };
const manifest = JSON.parse(readFileSync("docs/artist-photos/artists.json", "utf8")) as { artists: Entry[] };

describe("artist photo library", () => {
  it("matches the manifest, and every photo file exists", () => {
    expect(Object.keys(ARTIST_PHOTO_NAMES).sort()).toEqual(manifest.artists.map((a) => a.slug).sort());
    for (const a of manifest.artists) {
      expect(ARTIST_PHOTO_NAMES[a.slug]).toEqual([a.name, ...a.aliases]);
      expect(existsSync(`public/artist-photos/${a.file}`)).toBe(true);
      expect(a.photo_url).toBe(`https://www.getcued.in/artist-photos/${a.file}`);
      expect(a.source_url).toMatch(/^https:\/\//);
    }
  });

  it("finds a photo by name, ignoring case and spaces", () => {
    expect(libraryPhoto("Harsh Kumar")).toBe("https://www.getcued.in/artist-photos/harsh-kumar.jpg");
    expect(libraryPhoto("  bhaskar   SURESH ")).toBe("https://www.getcued.in/artist-photos/bhaskar.jpg");
    expect(libraryPhoto("Someone Else")).toBeNull();
    expect(libraryPhoto(null)).toBeNull();
  });
});

describe("nameKey", () => {
  it("matches names whatever the case and spacing", async () => {
    const { nameKey } = await import("./artist-photos");
    expect(nameKey("  Raghav   Nevatia ")).toBe("raghav nevatia");
  });
});
