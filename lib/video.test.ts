import { describe, expect, it } from "vitest";
import { clipHasSound, normalizeUrl, parseVideo, videoFields } from "./video";
import { instagramEmbedUrl } from "./instagram";
import { mediaBase } from "./media";
import { parseWorkshop } from "./workshop-input";

const ID = "dQw4w9WgXcQ";
const EMBED = `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=${ID}`;

describe("parseVideo: YouTube", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?v=${ID}&feature=share`,
    `https://music.youtube.com/watch?v=${ID}&si=abcDEF`,
    `https://youtu.be/${ID}?si=xyz123`,
    `youtu.be/${ID}`,
    `https://www.youtube.com/live/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `  http://www.youtube.com/watch?v=${ID}#comments `,
  ])("reads %s", (url) => {
    expect(parseVideo(url)).toEqual({ kind: "youtube", src: `https://www.youtube.com/watch?v=${ID}`, embed: EMBED, vertical: false });
  });
  it("marks Shorts as vertical", () => {
    expect(parseVideo(`https://youtube.com/shorts/${ID}?si=abc`)).toEqual({ kind: "youtube", src: `https://www.youtube.com/shorts/${ID}`, embed: EMBED, vertical: true });
  });
  it("refuses YouTube pages that aren't one video", () => {
    expect(parseVideo("https://www.youtube.com/@someartist")).toBeNull();
    expect(parseVideo("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(parseVideo("https://www.youtube.com/playlist?list=PL123")).toBeNull();
  });
});

describe("parseVideo: Instagram", () => {
  it.each([
    ["https://www.instagram.com/reel/C1aBcD2eFgH/?igsh=MTc4", "reel"],
    ["instagram.com/reels/C1aBcD2eFgH/", "reel"],
    ["https://www.instagram.com/p/C1aBcD2eFgH/?utm_source=ig_web_copy_link", "p"],
    ["https://www.instagram.com/meera.k/reel/C1aBcD2eFgH/", "reel"],
    ["http://m.instagram.com/tv/C1aBcD2eFgH", "tv"],
  ])("reads %s", (url, kind) => {
    expect(parseVideo(url)).toEqual({ kind: "instagram", src: `https://www.instagram.com/${kind}/C1aBcD2eFgH/`, embed: `https://www.instagram.com/${kind}/C1aBcD2eFgH/embed`, vertical: true });
  });
  it("refuses profiles and other pages", () => {
    expect(parseVideo("https://www.instagram.com/meera.k/")).toBeNull();
    expect(parseVideo("https://notinstagram.com/reel/C1aBcD2eFgH/")).toBeNull();
  });
  it("keeps instagramEmbedUrl working for older imports", () => {
    expect(instagramEmbedUrl("https://www.instagram.com/reel/C1aBcD2eFgH/")).toBe("https://www.instagram.com/reel/C1aBcD2eFgH/embed");
    expect(instagramEmbedUrl(`https://youtu.be/${ID}`)).toBeNull();
    expect(instagramEmbedUrl(null)).toBeNull();
  });
});

describe("parseVideo: uploaded files", () => {
  const base = mediaBase("https://abc.supabase.co")!;
  const url = `${base}11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.mp4`;
  it("reads a clip in our bucket, or any .mp4/.webm/.mov link", () => {
    expect(parseVideo(url, base)).toEqual({ kind: "file", src: url, vertical: false });
    expect(parseVideo("https://cdn.example.com/clip.webm", null)?.kind).toBe("file");
    expect(parseVideo("cdn.example.com/clip.MOV", null)?.kind).toBe("file");
  });
});

describe("parseVideo: junk", () => {
  it.each(["", "   ", "hello world", "not a link", "javascript:alert(1)", "ftp://example.com/a.mp4", "https://example.com/page", "https://localhost/x.mp4", "mailto:a@b.co", null, undefined, 42])(
    "refuses %s", (v) => { expect(parseVideo(v)).toBeNull(); },
  );
  it("normalizes links", () => {
    expect(normalizeUrl("youtu.be/x?si=1&t=5&utm_source=a")?.toString()).toBe("https://youtu.be/x?t=5");
    expect(normalizeUrl("java script:x")).toBeNull();
  });
});

describe("video fields", () => {
  it("adds kind and player URL for the apps", () => {
    expect(videoFields(`https://youtu.be/${ID}`)).toEqual({ video_kind: "youtube", video_embed_url: EMBED });
    expect(videoFields(null)).toEqual({ video_kind: null, video_embed_url: null });
  });
  it("the form refuses a link it can't play; the API keeps the old quiet behaviour", () => {
    const base = { choreographer_name: "A", date: "2030-01-05", time: "11:00" };
    expect(parseWorkshop({ ...base, video_url: "not a link" })).toEqual({ error: "That doesn't look like a YouTube or Instagram link." });
    expect(parseWorkshop({ ...base, video_url: "not a link" }, false, { lenientVideo: true })).toMatchObject({ data: { video_url: null, video_kind: null } });
    expect(parseWorkshop({ ...base, video_url: `youtu.be/${ID}?si=a` })).toMatchObject({ data: { video_url: `https://www.youtube.com/watch?v=${ID}`, video_kind: "youtube" } });
    expect(parseWorkshop({ ...base, video_url: "https://cdn.example.com/clip.mp4" })).toHaveProperty("error");
  });
});

describe("clipHasSound", () => {
  it("uses Firefox's mozHasAudio", () => {
    expect(clipHasSound({ currentTime: 0, mozHasAudio: false })).toBe(false);
    expect(clipHasSound({ currentTime: 0, mozHasAudio: true })).toBe(true);
  });
  it("uses Safari's audioTracks", () => {
    expect(clipHasSound({ currentTime: 0, audioTracks: { length: 0 } })).toBe(false);
    expect(clipHasSound({ currentTime: 0, audioTracks: { length: 1 } })).toBe(true);
  });
  it("uses Chrome's decoded audio bytes, only after a second of decoded playback", () => {
    expect(clipHasSound({ currentTime: 0.2, webkitAudioDecodedByteCount: 4096, webkitVideoDecodedByteCount: 9000 })).toBe(true);
    expect(clipHasSound({ currentTime: 0.2, webkitAudioDecodedByteCount: 0, webkitVideoDecodedByteCount: 9000 })).toBeNull();
    expect(clipHasSound({ currentTime: 1.5, webkitAudioDecodedByteCount: 0, webkitVideoDecodedByteCount: 0 })).toBeNull();
    expect(clipHasSound({ currentTime: 1.5, webkitAudioDecodedByteCount: 0, webkitVideoDecodedByteCount: 9000 })).toBe(false);
  });
  it("can't tell (null) when the browser exposes nothing", () => {
    expect(clipHasSound({ currentTime: 5 })).toBeNull();
  });
});
