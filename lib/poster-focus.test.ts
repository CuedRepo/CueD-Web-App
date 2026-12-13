import { describe, expect, it } from "vitest";
import { focusFromFaces, safeFocus } from "./poster-focus";
import { cardFocus } from "./studio-profile";

const face = (x: number, y: number, w: number, score = 0.9) => ({ x, y, width: w, height: w, score });

describe("focusFromFaces", () => {
  it("centres on one face", () => {
    expect(focusFromFaces([face(180, 60, 40)], 400, 500)).toBe("50% 16%");
  });
  it("centres on the box around similar faces", () => {
    expect(focusFromFaces([face(100, 100, 40), face(260, 140, 40)], 400, 400)).toBe("50% 35%");
  });
  it("ignores small background faces next to the artist's", () => {
    expect(focusFromFaces([face(180, 60, 60), face(10, 300, 20), face(370, 320, 18)], 400, 500)).toBe("53% 18%");
  });
  it("ignores faces too small to matter, and needs a size", () => {
    expect(focusFromFaces([face(10, 10, 8)], 400, 400)).toBeNull();
    expect(focusFromFaces([], 400, 400)).toBeNull();
    expect(focusFromFaces([face(10, 10, 80)], 0, 400)).toBeNull();
  });
  it("keeps the result inside 0–100%", () => {
    expect(focusFromFaces([face(-30, -30, 60)], 400, 400)).toBe("0% 0%");
  });
});

describe("safeFocus and cardFocus", () => {
  it("only accepts the saved form", () => {
    expect(safeFocus("48% 30%")).toBe("48% 30%");
    expect(safeFocus("100% 0%")).toBe("100% 0%");
    for (const bad of ["101% 0%", "50%", "50% 50%; color: red", "center", null, undefined]) expect(safeFocus(bad)).toBeNull();
  });
  it("applies only to the studio's poster, not the artist-photo fallback", () => {
    expect(cardFocus({ poster_url: "https://x.in/p.png", poster_focus: "48% 30%" })).toBe("48% 30%");
    expect(cardFocus({ poster_url: null, poster_focus: "48% 30%" })).toBeUndefined();
    expect(cardFocus({ poster_url: "https://x.in/p.png", poster_focus: null })).toBeUndefined();
  });
});
