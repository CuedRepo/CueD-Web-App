import { describe, expect, it } from "vitest";
import { cleanHandle, DEFAULT_ABOUT, founderInitials, normalizeAbout } from "./about";

describe("normalizeAbout", () => {
  it("uses the defaults when nothing is saved", () => {
    expect(normalizeAbout(null)).toEqual(DEFAULT_ABOUT);
    expect(normalizeAbout("junk")).toEqual(DEFAULT_ABOUT);
  });

  it("keeps what was saved and fills missing parts from the defaults", () => {
    const a = normalizeAbout({ heading: "  Hello  ", story: "One.\r\n\r\nTwo." });
    expect(a.heading).toBe("Hello");
    expect(a.story).toBe("One.\n\nTwo.");
    expect(a.foundersTitle).toBe(DEFAULT_ABOUT.foundersTitle);
    expect(a.founders).toEqual(DEFAULT_ABOUT.founders);
  });

  it("allows an empty red heading, contact text and email when saved that way", () => {
    const a = normalizeAbout({ headingRed: "", contactText: "", contactEmail: "" });
    expect(a.headingRed).toBe("");
    expect(a.contactText).toBe("");
    expect(a.contactEmail).toBe("");
  });

  it("drops a bad email, unnamed founders and photo addresses that aren't ours", () => {
    const a = normalizeAbout({
      contactEmail: "not-an-email",
      founders: [
        { name: "A", role: "Co-founder", instagram: "@a.b_", photo: "javascript:alert(1)" },
        { name: "", role: "x" },
        { name: "B", photo: "https://x.supabase.co/storage/v1/object/public/workshop-media/about/1.webp" },
      ],
    });
    expect(a.contactEmail).toBe("");
    expect(a.founders).toEqual([
      { name: "A", role: "Co-founder", instagram: "a.b_", photo: "" },
      { name: "B", role: "", instagram: "", photo: "https://x.supabase.co/storage/v1/object/public/workshop-media/about/1.webp" },
    ]);
  });

  it("allows no founders at all", () => {
    expect(normalizeAbout({ founders: [] }).founders).toEqual([]);
  });
});

describe("cleanHandle", () => {
  it("accepts a handle, @handle or profile link", () => {
    expect(cleanHandle("_.nikhil.agarwal._")).toBe("_.nikhil.agarwal._");
    expect(cleanHandle("@par_aag_")).toBe("par_aag_");
    expect(cleanHandle("https://www.instagram.com/par_aag_/?hl=en")).toBe("par_aag_");
  });

  it("rejects anything else", () => {
    expect(cleanHandle("two words")).toBe("");
    expect(cleanHandle("<script>")).toBe("");
  });
});

it("founderInitials", () => {
  expect(founderInitials("Nikhil Agarwal")).toBe("NA");
  expect(founderInitials("Parag")).toBe("P");
});
