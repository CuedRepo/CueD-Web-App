import { describe, expect, it } from "vitest";
import { parseSearch, youtubeQuery } from "./youtube";

describe("youtubeQuery", () => {
  it("joins artist, collab and song with dance words", () => {
    expect(youtubeQuery({ choreographer_name: "Sagar Chand", song: "Morni Banke" })).toBe("Sagar Chand Morni Banke dance choreography");
    expect(youtubeQuery({ choreographer_name: "A", collab_name: "B", song: null })).toBe("A B dance choreography");
  });
});

describe("parseSearch", () => {
  it("keeps well-formed videos, decodes titles and caps the count", () => {
    const json = { items: [
      { id: { videoId: "abcdefghijk" }, snippet: { title: "Morni Banke &amp; more | Dance", channelTitle: "Sagar&#39;s", publishedAt: "2025-01-02T00:00:00Z" } },
      { id: { channelId: "x" }, snippet: { title: "a channel" } },
      { id: { videoId: "bad" }, snippet: {} },
      { id: { videoId: "ABCDEFGHIJK" }, snippet: { title: "Two" } },
    ] };
    const out = parseSearch(json, 1);
    expect(out).toEqual([{ id: "abcdefghijk", title: "Morni Banke & more | Dance", channel: "Sagar's", thumb: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg", published: "2025-01-02" }]);
    expect(parseSearch(json).map((h) => h.id)).toEqual(["abcdefghijk", "ABCDEFGHIJK"]);
  });
  it("copes with a broken answer", () => {
    expect(parseSearch(null)).toEqual([]);
    expect(parseSearch({})).toEqual([]);
  });
});
