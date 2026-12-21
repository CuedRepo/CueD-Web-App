import { describe, expect, it } from "vitest";
import { clean, dayOf, fromTitle, handleOf, minutesOf, parseRtribe } from "./import-rtribe";

const base = {
  id: 131, title: "Christmas Dance Riot | Mackly x Rtribe ", date: "2026-12-18T00:00:00.000Z", end_date: "2026-12-18T00:00:00.000Z",
  start_time: "18:30:00", end_time: "20:00:00", price: "799.00", current_price: 799, capacity: 15, enrolled_count: 9,
  status: "published", poster_filename: "https://rtribednw.in/images/fb63_1796796292802.png",
  song_name: "", instructor_instagram: "", artist_name: "", promo_video_url: "",
};

describe("Rtribe helpers", () => {
  it("cleans emoji and trailing marks", () => {
    expect(clean("Trishala’s Semi-Classical Workshop ✨")).toBe("Trishala’s Semi-Classical Workshop");
    expect(clean("Heels ❤️‍🔥 ")).toBe("Heels");
  });
  it("reads days and times", () => {
    expect(dayOf("2026-12-18T00:00:00.000Z")).toBe("2026-12-18");
    expect(dayOf("2026-12-17T18:30:00.000Z")).toBe("2026-12-18");
    expect(dayOf("nope")).toBeNull();
    expect(minutesOf("18:30:00")).toBe(1110);
    expect(minutesOf("25:00")).toBeNull();
  });
  it("reads Instagram handles", () => {
    expect(handleOf("https://www.instagram.com/trishala_saxena?igsh=abc")).toBe("trishala_saxena");
    expect(handleOf("@leonel.sequeira")).toBe("leonel.sequeira");
    expect(handleOf("https://www.instagram.com/reel/DfpEImxx2-T/")).toBeNull();
    expect(handleOf("")).toBeNull();
  });
  it("guesses artist and song from titles", () => {
    expect(fromTitle("Christmas Dance Riot | Mackly x Rtribe ")).toEqual({ artist: "Mackly x Rtribe", song: "Christmas Dance Riot" });
    expect(fromTitle("Trishala’s Semi-Classical Workshop ✨").artist).toBe("Trishala");
    expect(fromTitle("Heels Pop-Up Classez with Varsha Rajesh ❤️‍🔥")).toEqual({ artist: "Varsha Rajesh", song: "Heels Pop-Up Classez" });
    expect(fromTitle("Leonel Sequeira - Ba Ba Bad")).toEqual({ artist: "Leonel Sequeira", song: "Ba Ba Bad" });
    expect(fromTitle("Open Class")).toEqual({ artist: null, song: "Open Class" });
  });
});

describe("parseRtribe", () => {
  it("turns a workshop into a session", () => {
    const [s] = parseRtribe([base]);
    expect(s).toEqual({
      key: "rtribe:131", artist: "Mackly x Rtribe", song: "Christmas Dance Riot",
      starts_at: "2026-12-18T13:00:00.000Z", duration_minutes: 90, price_inr: 799, price_tiers: null,
      url: "https://rtribednw.in/workshop?id=131", poster_url: base.poster_filename,
      capacity: 15, seats_filled: 9, artist_instagram: null, video_url: null,
    });
  });
  it("prefers the given artist and song, keeps the handle and reel", () => {
    const [s] = parseRtribe([{ ...base, id: 130, artist_name: "Leonel Sequeira", song_name: "Dougie",
      instructor_instagram: "https://www.instagram.com/leonel.sequeira?x=1", promo_video_url: "https://www.instagram.com/reel/DfpEImxx2-T/?igsh=z" }]);
    expect(s.artist).toBe("Leonel Sequeira");
    expect(s.song).toBe("Dougie");
    expect(s.artist_instagram).toBe("leonel.sequeira");
    expect(s.video_url).toBe("https://www.instagram.com/reel/DfpEImxx2-T/");
  });
  it("notes multi-day workshops", () => {
    const [s] = parseRtribe([{ ...base, song_name: "Alfaaz", end_date: "2026-12-20T00:00:00.000Z" }]);
    expect(s.song).toBe("Alfaaz (3 days)");
  });
  it("shows a current price below the listed one as the early bird", () => {
    const [s] = parseRtribe([{ ...base, price: "999.00", current_price: 799 }]);
    expect(s).toMatchObject({ price_inr: 999, price_tiers: [{ label: "Early bird", price_inr: 799 }] });
  });
  it("falls back on price, drops bad posters and videos, caps seats", () => {
    const [s] = parseRtribe([{ ...base, current_price: null, poster_filename: "img.png", promo_video_url: "javascript:x", enrolled_count: 40 }]);
    expect(s.price_inr).toBe(799);
    expect(s.poster_url).toBeNull();
    expect(s.video_url).toBeNull();
    expect(s.seats_filled).toBe(15);
  });
  it("skips drafts and broken items", () => {
    expect(parseRtribe([{ ...base, status: "draft" }, { ...base, id: "x" }, { ...base, date: null }, { ...base, start_time: "" }, null])).toEqual([]);
    expect(parseRtribe({ error: 1 })).toEqual([]);
  });
});
