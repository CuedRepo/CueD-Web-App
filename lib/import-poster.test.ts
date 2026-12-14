import { describe, expect, it } from "vitest";
import { posterChange } from "./import-poster";

const SITE = "https://static.wixstatic.com/media/abc.jpg";
const SITE2 = "https://static.wixstatic.com/media/new.jpg";
const COPY = "https://x.supabase.co/storage/v1/object/public/workshop-media/s/1.webp";
const COPY2 = "https://x.supabase.co/storage/v1/object/public/workshop-media/s/2.webp";
const OWN = "https://x.supabase.co/storage/v1/object/public/workshop-media/s/own.webp";

describe("posterChange", () => {
  it("swaps a studio-site poster for our copy of it and keeps its face focus", () => {
    expect(posterChange({ poster_url: SITE, poster_focus_for: SITE }, COPY, SITE, true))
      .toEqual({ poster_url: COPY, poster_focus_for: COPY, imported_poster_url: COPY });
  });
  it("puts a poster on a listing that has none", () => {
    expect(posterChange({ poster_url: null }, COPY, SITE, true)).toEqual({ poster_url: COPY, imported_poster_url: COPY });
  });
  it("follows the studio's site while the listing still shows the imported poster", () => {
    expect(posterChange({ poster_url: COPY, imported_poster_url: COPY, poster_focus_for: COPY }, COPY2, SITE2, true))
      .toEqual({ poster_url: COPY2, imported_poster_url: COPY2 });
  });
  it("changes nothing when the poster is already the one the import wants", () => {
    expect(posterChange({ poster_url: COPY, imported_poster_url: COPY }, COPY, SITE, true)).toEqual({});
  });
  it("never replaces a poster someone picked or uploaded", () => {
    expect(posterChange({ poster_url: OWN, imported_poster_url: COPY }, COPY2, SITE2, true)).toEqual({});
    expect(posterChange({ poster_url: OWN, imported_poster_url: null }, COPY, SITE, true)).toEqual({});
    // Picked another saved poster from the library: still a choice, so it stays.
    expect(posterChange({ poster_url: COPY2, imported_poster_url: COPY }, COPY, SITE, true)).toEqual({});
  });
  it("before migration 0039 (track off) behaves as before: follows studio-site URLs, writes no new column", () => {
    expect(posterChange({ poster_url: SITE }, SITE2, SITE2, false)).toEqual({ poster_url: SITE2 });
    expect(posterChange({ poster_url: OWN }, SITE2, SITE2, false)).toEqual({});
  });
  it("does nothing without a poster to set", () => {
    expect(posterChange({ poster_url: SITE }, null, null, true)).toEqual({});
  });
});
