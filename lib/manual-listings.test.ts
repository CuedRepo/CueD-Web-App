import { describe, expect, it } from "vitest";
import { bookingUrlOf, findStudio, istIso, manualKey, planPull, readPull, sameSong, studioSlug, type HaveListing, type HaveStudio } from "./manual-listings";

const studios: HaveStudio[] = [
  { slug: "vins-dance-co", name: "Vins Dance Co", instagram: null },
  { slug: "rtribe", name: "Rtribe", instagram: "rtribednw" },
  { slug: "dna", name: "DNA", instagram: null },
];
const at = (d: string, t: string) => istIso(d, t)!;
const have: HaveListing[] = [
  { id: "a", studio_slug: "vins-dance-co", starts_at: at("2027-01-09", "19:30").replace(".000Z", "+00:00"), song: "Pokito", choreographer_name: "Simran" },
  { id: "b", studio_slug: "rtribe", starts_at: at("2027-01-09", "17:00"), song: "Su Kar Che & Hey Mama", choreographer_name: "Mukesh Gupta" },
  { id: "c", studio_slug: "dna", starts_at: at("2027-01-24", "17:00"), song: "TBD", choreographer_name: "Mohit Solanki" },
  { id: "d", studio_slug: "vins-dance-co", starts_at: at("2027-01-09", "17:00"), song: "Buttons", choreographer_name: "Simran" },
];
const pull = {
  studios: [{ name: "Chapter One - The Movement Studio", handle: "@chapterone.move", profile: "https://www.instagram.com/chapterone.move/" },
            { name: "Rtribe - Dance & Wellness Space", handle: "@rtribednw" }],
  workshops: [
    { date: "2027-01-09", studio: "Vins Dance Co", instructor: "Simran Jat", sessions: [{ title: "Buttons", time: "17:00" }, { title: "Pokito", time: "19:00" }] },
    { date: "2027-01-10", studio: "Vins Dance Co", instructor: "Simran Jat", sessions: [{ title: "Mere Wargi", time: "12:00" }] },
    { date: "2027-01-09", studio: "Chapter One", instructor: "Ashish Dubey", area: "Koramangala, Bengaluru", sessions: [{ title: "Buttons", time: "18:00-20:00" }] },
    { date: "2027-01-09", studio: "Rtribe", instructor: "Mukesh Gupta", sessions: [{ title: "Su Kare Chhe", time: "17:00-19:00" }, { title: "Hey Mama", time: "19:30-21:30" }] },
    { date: "2027-01-24", studio: "DNA - Dance An Addiction", instructor: "Mohit Solanki", sessions: [{ title: "To be announced", time: "17:00-19:00" }] },
    { date: "", studio: "DNA", instructor: "X", sessions: [{ title: "Y", time: "10:00" }] },
  ],
};

describe("manual listings", () => {
  it("reads times as India time", () => {
    expect(istIso("2027-01-10", "12:00")).toBe("2027-01-10T06:30:00.000Z");
    expect(istIso("2027-01-10", "25:00")).toBeNull();
  });
  it("reads a pull", () => {
    const { sessions, problems } = readPull(pull);
    expect(sessions).toHaveLength(7);
    expect(problems).toHaveLength(1);
    const c1 = sessions.find((s) => s.studio === "Chapter One")!;
    expect(c1).toMatchObject({ duration_minutes: 120, handle: "chapterone.move", price_inr: null, url: null });
    expect(sessions.find((s) => s.artist === "Mohit Solanki")!.song).toBe("TBA");
  });
  it("matches songs loosely", () => {
    expect(sameSong("Su Kare Chhe", "Su Kar Che")).toBe(true);
    expect(sameSong("Manwa Laage", "Manwa Lage")).toBe(true);
    expect(sameSong("Buttons", "Pokito")).toBe(false);
  });
  it("finds studios by handle or name", () => {
    expect(findStudio({ studio: "Rtribe - Dance & Wellness Space", handle: null }, studios)?.slug).toBe("rtribe");
    expect(findStudio({ studio: "Anything", handle: "rtribednw" }, studios)?.slug).toBe("rtribe");
    expect(findStudio({ studio: "DNA - Dance An Addiction", handle: null }, studios)?.slug).toBe("dna");
    expect(findStudio({ studio: "Chapter One", handle: "chapterone.move" }, studios)).toBeNull();
  });
  it("plans a pull against what's listed", () => {
    const rows = planPull(readPull(pull).sessions, studios, have);
    const by = (song: string, studio?: string) => rows.find((r) => r.song === song && (!studio || r.studio === studio))!;
    expect(by("Buttons", "Vins Dance Co").status).toBe("listed");
    expect(by("Pokito")).toMatchObject({ status: "different", note: "Listed at 19:30, not 19:00" });
    expect(by("Mere Wargi").status).toBe("new");
    expect(by("Buttons", "Chapter One").status).toBe("new_studio");
    expect(by("Su Kare Chhe").status).toBe("listed");
    expect(by("Hey Mama").status).toBe("different");
    expect(by("TBA")).toMatchObject({ status: "listed", note: 'Listed as "TBD"' });
  });
  it("makes slugs, keys and links", () => {
    expect(studioSlug("Chapter One - The Movement Studio")).toBe("chapter-one");
    expect(manualKey("vins-dance-co", { starts_at: "2027-01-10T06:30:00.000Z", song: "Mere Wargi" })).toBe("manual:vins-dance-co:2027-01-10T06:30:merewargi");
    expect(bookingUrlOf({ url: null, profile: null, handle: null }, "@vinsdanceco")).toBe("https://www.instagram.com/vinsdanceco/");
    expect(bookingUrlOf({ url: "https://x.in/b", profile: null, handle: "a" }, null)).toBe("https://x.in/b");
  });
});
