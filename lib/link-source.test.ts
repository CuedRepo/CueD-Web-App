import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./admin", () => ({ getAdminSupabase: () => null }));
import { cleanTag, linkFor, sourceFromSearch } from "./link-source";
import { tallyLinks } from "./link-stats";

describe("link source", () => {
  it("reads utm_source and utm_campaign", () => {
    expect(sourceFromSearch("?utm_source=Instagram&utm_campaign=Riya Reel")).toEqual({ source: "instagram", campaign: "riya-reel" });
    expect(sourceFromSearch("?src=ig&c=bio")).toEqual({ source: "ig", campaign: "bio" });
    expect(sourceFromSearch("?q=malang")).toBeNull();
  });
  it("cleans tags", () => {
    expect(cleanTag("  <script>x ", 60)).toBe("scriptx");
    expect(cleanTag("---", 60)).toBeNull();
    expect(cleanTag(5, 60)).toBeNull();
    expect(cleanTag("a".repeat(100), 10)).toHaveLength(10);
  });
  it("builds a share link", () => {
    expect(linkFor("https://www.getcued.in", "Jan Carousel")).toBe("https://www.getcued.in/?utm_source=instagram&utm_campaign=jan-carousel");
  });
  it("tallies per campaign", () => {
    const rows = tallyLinks([
      { kind: "visit", source: "instagram", campaign: "riya" },
      { kind: "visit", source: "instagram", campaign: "riya" },
      { kind: "book_click", source: "instagram", campaign: "riya" },
      { kind: "book_click", source: "direct", campaign: null },
      { kind: "visit", source: "instagram", campaign: "bio" },
    ]);
    expect(rows[0]).toMatchObject({ campaign: "riya", visit: 2, book_click: 1 });
    expect(rows.map((r) => r.campaign)).toEqual(["riya", "bio", null]);
  });
});
