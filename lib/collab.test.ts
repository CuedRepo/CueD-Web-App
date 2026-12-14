import { describe, expect, it } from "vitest";
import { allArtists, artistNames } from "./collab";

describe("collab names", () => {
  it("joins both artists with ×", () => {
    expect(artistNames({ choreographer_name: "Anvi", collab_name: "Parag" })).toBe("Anvi × Parag");
    expect(allArtists({ choreographer_name: "Anvi", collab_name: "Parag" })).toEqual(["Anvi", "Parag"]);
  });
  it("shows the one artist when it isn't a collab", () => {
    expect(artistNames({ choreographer_name: "Anvi", collab_name: null })).toBe("Anvi");
    expect(allArtists({ choreographer_name: "Anvi" })).toEqual(["Anvi"]);
  });
});
