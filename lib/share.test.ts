import { describe, expect, it } from "vitest";
import { coverCrop, shareImagePath, sharePath, shareText } from "./share";
import type { Workshop } from "./types";

const w = {
  id: "11111111-2222-3333-4444-555555555555", title: "Workshop", choreographer_name: "Asha", collab_name: null, song: "Saware",
  starts_at: "2026-12-19T10:30:00Z", duration_minutes: 120, price_inr: 700, poster_url: null, artist_photo_url: null, poster_focus: null,
  studio: { slug: "vins-dance-co", name: "Vins Dance Co", area: "Koramangala" },
} as unknown as Workshop;

describe("share", () => {
  it("links to the workshop's own page", () => {
    expect(sharePath(w.id)).toBe(`/w/${w.id}`);
  });
  it("says who, what, when, where and how much", () => {
    const t = shareText(w);
    for (const part of ["Asha · Saware", "19 Dec", "Vins Dance Co, Koramangala", "₹700"]) expect(t).toContain(part);
  });
  it("names both artists on a collab, the title without a song, and skips an unknown price", () => {
    const t = shareText({ ...w, collab_name: "Ravi", song: null, price_inr: null });
    expect(t).toContain("Asha × Ravi · Workshop");
    expect(t).not.toContain("TBA");
  });
  it("gives an edited workshop a new image address, and only then", () => {
    expect(shareImagePath(w)).toBe(shareImagePath({ ...w, seats_filled: 12 } as Workshop));
    expect(shareImagePath(w)).not.toBe(shareImagePath({ ...w, price_inr: 800 }));
  });
});

describe("coverCrop", () => {
  it("crops a wide image's sides and a tall image's top and bottom", () => {
    expect(coverCrop(2000, 1000, 500, 500)).toEqual({ left: 500, top: 0, width: 1000, height: 1000 });
    expect(coverCrop(1000, 2000, 500, 500)).toEqual({ left: 0, top: 500, width: 1000, height: 1000 });
  });
  it("follows the focus point and stays inside the image", () => {
    expect(coverCrop(1000, 2000, 500, 500, "50% 0%").top).toBe(0);
    expect(coverCrop(1000, 2000, 500, 500, "50% 100%").top).toBe(1000);
  });
});
