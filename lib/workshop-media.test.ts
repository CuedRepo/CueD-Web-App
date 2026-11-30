import { describe, expect, it } from "vitest";
import { parseInstagramHandle } from "./instagram";
import { isOwnMedia, mediaBase, mediaStudio } from "./media";
import { parseWorkshop } from "./workshop-input";

describe("parseInstagramHandle", () => {
  it("accepts a handle, @handle or a profile link and keeps just the handle", () => {
    expect(parseInstagramHandle("meera.k")).toBe("meera.k");
    expect(parseInstagramHandle("  @meera_k ")).toBe("meera_k");
    expect(parseInstagramHandle("https://www.instagram.com/meera.k/")).toBe("meera.k");
    expect(parseInstagramHandle("instagram.com/meera.k?igsh=abc123")).toBe("meera.k");
    expect(parseInstagramHandle("http://m.instagram.com/Meera.K")).toBe("Meera.K");
    expect(parseInstagramHandle("www.instagram.com/meera_k#top")).toBe("meera_k");
  });
  it("is null when empty", () => {
    expect(parseInstagramHandle("")).toBeNull();
    expect(parseInstagramHandle(null)).toBeNull();
    expect(parseInstagramHandle("   ")).toBeNull();
  });
  it("refuses things that aren't a handle", () => {
    expect(parseInstagramHandle("meera k")).toBe(false);
    expect(parseInstagramHandle("https://www.instagram.com/reel/C1abc/")).toBe(false);
    expect(parseInstagramHandle("https://example.com/meera")).toBe(false);
    expect(parseInstagramHandle("a".repeat(31))).toBe(false);
    expect(parseInstagramHandle("@")).toBe(false);
  });
});

const BASE = mediaBase("https://abc.supabase.co/")!;
const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const FILE = "33333333-3333-4333-8333-333333333333";

describe("workshop media URLs", () => {
  it("knows the bucket's public URL", () => {
    expect(BASE).toBe("https://abc.supabase.co/storage/v1/object/public/workshop-media/");
  });
  it("only accepts exact {studio}/{uuid}.{ext} files in our bucket", () => {
    expect(mediaStudio(`${BASE}${S1}/${FILE}.webp`, BASE)).toBe(S1);
    expect(mediaStudio(`${BASE}${S1}/../${S2}/${FILE}.webp`, BASE)).toBeNull();
    expect(mediaStudio(`${BASE}${S1}/${FILE}.svg`, BASE)).toBeNull();
    expect(mediaStudio(`https://evil.example/storage/v1/object/public/workshop-media/${S1}/${FILE}.webp`, BASE)).toBeNull();
  });
  it("lets a studio use only its own folder, and the admin any folder", () => {
    const url = `${BASE}${S1}/${FILE}.jpg`;
    expect(isOwnMedia(url, S1, false, BASE)).toBe(true);
    expect(isOwnMedia(url, S2, false, BASE)).toBe(false);
    expect(isOwnMedia(url, null, true, BASE)).toBe(true);
  });
});

describe("parseWorkshop media fields", () => {
  const base = { choreographer_name: "Meera K.", date: "2030-01-05", time: "11:00" };
  it("stores the bare Instagram handle and refuses a bad one", () => {
    expect(parseWorkshop({ ...base, artist_instagram: "@meera.k" })).toMatchObject({ data: { artist_instagram: "meera.k" } });
    expect(parseWorkshop({ ...base, artist_instagram: "" })).toMatchObject({ data: { artist_instagram: null } });
    expect(parseWorkshop({ ...base, artist_instagram: "not a handle" })).toHaveProperty("error");
  });
  it("clears the poster when it's empty and refuses links that aren't our uploads", () => {
    expect(parseWorkshop({ ...base, poster_url: "" }, false, { studioId: S1 })).toMatchObject({ data: { poster_url: null } });
    expect(parseWorkshop({ ...base, poster_url: "https://example.com/p.jpg" }, false, { studioId: S1 })).toHaveProperty("error");
  });
  it("leaves the media fields alone when they aren't sent (old app builds)", () => {
    expect(parseWorkshop({ seats_filled: 3 }, true)).toEqual({ data: { seats_filled: 3 } });
  });
});
