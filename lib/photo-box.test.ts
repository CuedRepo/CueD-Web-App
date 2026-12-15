import { describe, expect, it } from "vitest";
import { photoBoxFromGrey } from "./photo-box";

const n = 100;
/** An n×n greyscale image: busy "photo" pixels where inPhoto(x, y), else a flat bar of the given shade. */
const img = (inPhoto: (x: number, y: number) => boolean, bar = 15) =>
  Array.from({ length: n * n }, (_, i) => {
    const x = i % n, y = Math.floor(i / n);
    return inPhoto(x, y) ? ((x * 37 + y * 91) % 200) + 30 : bar;
  });

describe("photoBoxFromGrey", () => {
  it("leaves a normal photo whole", () => {
    expect(photoBoxFromGrey(img(() => true), n)).toBeNull();
  });

  it("finds the photo between dark bars, ignoring the status bar icons", () => {
    const shot = img((x, y) => (y >= 30 && y < 70) || (y >= 2 && y < 4 && x > 80));
    expect(photoBoxFromGrey(shot, n)).toEqual([0.3, 0.7, 0, 1]);
  });

  it("finds white bars too, and side bars", () => {
    const shot = img((x, y) => y >= 20 && y < 80 && x >= 10 && x < 90, 245);
    expect(photoBoxFromGrey(shot, n)).toEqual([0.2, 0.8, 0.1, 0.9]);
  });

  it("keeps a flat mid-tone sky as part of the photo", () => {
    const sky = Array.from({ length: n * n }, (_, i) => (Math.floor(i / n) < 40 ? 150 : ((i * 37) % 200) + 30));
    expect(photoBoxFromGrey(sky, n)).toBeNull();
  });

  it("ignores bars too thin to matter", () => {
    expect(photoBoxFromGrey(img((_, y) => y >= 2 && y < 98), n)).toBeNull();
  });
});
