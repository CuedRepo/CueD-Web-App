import { describe, expect, it } from "vitest";
import { videoFirst } from "./card-order";

const w = (id: string, day: number, video: boolean, state = "open") =>
  ({ id, starts_at: `2026-12-${String(day).padStart(2, "0")}T13:00:00.000Z`, video_url: video ? "https://youtu.be/x" : null, booking_state: state });

describe("videoFirst", () => {
  it("puts workshops with a video first, each group soonest first", () => {
    const out = videoFirst([w("a", 16, false), w("b", 18, true), w("c", 17, false), w("d", 20, true)]);
    expect(out.map((x) => x.id)).toEqual(["b", "d", "a", "c"]);
  });
  it("puts classes that are over last, even with a video", () => {
    const out = videoFirst([w("over", 15, true, "over"), w("plain", 19, false), w("vid", 21, true), w("full", 17, false, "full")]);
    expect(out.map((x) => x.id)).toEqual(["vid", "full", "plain", "over"]);
  });
  it("doesn't change the list it's given", () => {
    const list = [w("a", 16, false), w("b", 18, true)];
    videoFirst(list);
    expect(list.map((x) => x.id)).toEqual(["a", "b"]);
  });
});
