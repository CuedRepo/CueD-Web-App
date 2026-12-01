import { describe, expect, it } from "vitest";
import { GALLERY_MAX, galleryCount, moved, photoDbError, photosThatFit, photoUrlProblem, storagePath, validOrder } from "./gallery";
import { mediaBase } from "./media";

const BASE = mediaBase("https://xyz.supabase.co")!;
const MINE = "0b7d1a2e-1111-4a4a-8b8b-123456789abc";
const OTHER = "9f9f9f9f-2222-4b4b-8c8c-abcdefabcdef";
const FILE = "5c5c5c5c-3333-4c4c-8d8d-0123456789ab";

describe("12-photo limit", () => {
  it("is 12", () => expect(GALLERY_MAX).toBe(12));
  it("lets in only as many as still fit", () => {
    expect(photosThatFit(0, 3)).toBe(3);
    expect(photosThatFit(8, 3)).toBe(3);
    expect(photosThatFit(10, 5)).toBe(2);
    expect(photosThatFit(11, 1)).toBe(1);
    expect(photosThatFit(12, 1)).toBe(0);
    expect(photosThatFit(13, 2)).toBe(0); // never negative, even if the count is somehow over
    expect(photosThatFit(-1, 20)).toBe(12);
  });
  it("shows the count as 8 / 12", () => expect(galleryCount(8)).toBe("8 / 12"));
  it("maps the database's limit error", () => {
    expect(photoDbError("studio_photo_limit: a studio can have up to 12 photos")).toMatchObject({ status: 409, code: "photo_limit" });
    expect(photoDbError("studio_photo_url: ...")).toMatchObject({ status: 400, code: "invalid_url" });
    expect(photoDbError(undefined)).toMatchObject({ status: 500 });
  });
});

describe("photo URL must be in this studio's folder", () => {
  it("accepts JPG, PNG and WebP uploads in the studio's own folder", () => {
    for (const ext of ["jpg", "png", "webp"]) expect(photoUrlProblem(`${BASE}${MINE}/${FILE}.${ext}`, MINE, BASE)).toBeNull();
  });
  it("rejects another studio's folder", () => {
    expect(photoUrlProblem(`${BASE}${OTHER}/${FILE}.jpg`, MINE, BASE)).toMatch(/isn't one of this studio's uploads/);
  });
  it("rejects videos, other sites, other paths and junk", () => {
    for (const url of [`${BASE}${MINE}/${FILE}.mp4`, `https://evil.example/${MINE}/${FILE}.jpg`, `${BASE}${MINE}/nested/${FILE}.jpg`,
      `${BASE}${MINE}/photo.jpg`, `${BASE}../${MINE}/${FILE}.jpg`, "", null, 42]) {
      expect(photoUrlProblem(url, MINE, BASE)).not.toBeNull();
    }
  });
  it("finds the Storage path to delete, only for our uploads", () => {
    expect(storagePath(`${BASE}${MINE}/${FILE}.webp`, BASE)).toBe(`${MINE}/${FILE}.webp`);
    expect(storagePath(`https://evil.example/${MINE}/${FILE}.webp`, BASE)).toBeNull();
  });
});

describe("ordering", () => {
  it("moves one place and stays put at the ends", () => {
    expect(moved(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
    const ids = ["a", "b"];
    expect(moved(ids, "a", -1)).toBe(ids);
    expect(moved(ids, "b", 1)).toBe(ids);
    expect(moved(ids, "zz", 1)).toBe(ids);
  });
  it("a full new order must be every id exactly once", () => {
    expect(validOrder(["a", "b"], ["b", "a"])).toBe(true);
    expect(validOrder(["a", "b"], ["a"])).toBe(false);
    expect(validOrder(["a", "b"], ["a", "a"])).toBe(false);
    expect(validOrder(["a", "b"], ["a", "x"])).toBe(false);
    expect(validOrder(["a", "b"], "a,b")).toBe(false);
  });
});
