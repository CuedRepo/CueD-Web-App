import { describe, expect, it } from "vitest";
import { hallDbError, parseHall, parseHallId } from "./hall-input";

const STUDIO = "11111111-1111-1111-1111-111111111111";

describe("parseHall", () => {
  it("cleans a new hall and keeps only known facilities", () => {
    expect(parseHall({ name: "  Hall   A ", capacity_people: "40", size_sqft: "", floor: "Wooden sprung floor", facilities: ["ac", "jacuzzi", "mirrors"] }, { studioId: STUDIO }))
      .toEqual({ data: { name: "Hall A", capacity_people: 40, size_sqft: null, floor: "Wooden sprung floor", facilities: ["ac", "mirrors"], active: true } });
  });
  it("needs a name and sane numbers", () => {
    expect(parseHall({ name: "" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parseHall({ name: "x".repeat(61) }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parseHall({ name: "A", capacity_people: "0" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parseHall({ name: "A", capacity_people: "501" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parseHall({ name: "A", size_sqft: "12.5" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parseHall({ name: "A", notes: "n".repeat(301) }, { studioId: STUDIO })).toHaveProperty("error");
  });
  it("only accepts photos uploaded to the studio's own folder", () => {
    expect(parseHall({ name: "A", photo_url: "https://evil.example/x.jpg" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parseHall({ name: "A", photo_url: "" }, { studioId: STUDIO })).toMatchObject({ data: { photo_url: null } });
  });
  it("updates only what was sent", () => {
    expect(parseHall({ active: false }, { studioId: STUDIO, partial: true })).toEqual({ data: { active: false } });
    expect(parseHall({}, { studioId: STUDIO, partial: true })).toEqual({ data: {} });
  });
});

describe("parseHallId and hallDbError", () => {
  it("tells apart not sent, no hall and a bad id", () => {
    expect(parseHallId(undefined)).toBeUndefined();
    expect(parseHallId("")).toBeNull();
    expect(parseHallId(null)).toBeNull();
    expect(parseHallId("nope")).toBe(false);
    expect(parseHallId(STUDIO.toUpperCase())).toBe(STUDIO);
  });
  it("turns database rules into plain words", () => {
    expect(hallDbError("hall_limit: a studio can have up to 10 halls")).toMatchObject({ status: 409, code: "hall_limit" });
    expect(hallDbError('duplicate key value violates unique constraint "studio_halls_name_key"')).toMatchObject({ code: "duplicate_name" });
    expect(hallDbError("workshop_hall: that hall isn't one of this studio's halls")).toMatchObject({ code: "invalid_hall" });
  });
});
