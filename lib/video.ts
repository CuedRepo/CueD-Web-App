// One video per workshop, from one of three sources: an uploaded clip, a YouTube link or an Instagram link.
// Safe to import anywhere (cards, forms, server validation, API responses).
import { mediaStudio } from "./media";

export type VideoKind = "file" | "youtube" | "instagram";
export type ParsedVideo = {
  kind: VideoKind;
  /** The cleaned link (https, no tracking parameters). This is what gets saved as video_url. */
  src: string;
  /** Player URL for YouTube and Instagram. */
  embed?: string;
  /** True for YouTube Shorts (9:16). */
  vertical: boolean;
};

const TRACKING = /^(igsh|igshid|si|feature|fbclid|gclid|utm_.+)$/i;

/** Trims, adds https:// when missing, and drops tracking parameters. Null when it isn't a URL at all. */
export function normalizeUrl(input: unknown): URL | null {
  let s = String(input ?? "").trim();
  if (!s || /\s/.test(s)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[\w.-]+:\d/.test(s)) return null; // javascript:, mailto: and the like
    s = `https://${s.replace(/^\/+/, "")}`;
  }
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (!u.hostname.includes(".")) return null;
  u.protocol = "https:";
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hash = "";
  return u;
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function youtube(u: URL): ParsedVideo | null {
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  let vertical = false;
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "youtu.be") id = parts[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parts[0] === "watch") id = u.searchParams.get("v");
    else if (["shorts", "live", "embed", "v"].includes(parts[0] ?? "")) { id = parts[1] ?? null; vertical = parts[0] === "shorts"; }
  } else return null;
  if (!id || !YT_ID.test(id)) return null;
  return {
    kind: "youtube",
    src: vertical ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
    embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=${id}`,
    vertical,
  };
}

function instagram(u: URL): ParsedVideo | null {
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (host !== "instagram.com") return null;
  const m = u.pathname.match(/^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
  if (!m) return null;
  const kind = m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase();
  return { kind: "instagram", src: `https://www.instagram.com/${kind}/${m[2]}/`, embed: `https://www.instagram.com/${kind}/${m[2]}/embed`, vertical: true };
}

/** Works out which kind of video a link is. Null for anything we can't play. */
export function parseVideo(input: unknown, base?: string | null): ParsedVideo | null {
  const u = normalizeUrl(input);
  if (!u) return null;
  const href = u.toString();
  const yt = youtube(u);
  if (yt) return yt;
  const ig = instagram(u);
  if (ig) return ig;
  if ((base === undefined ? mediaStudio(href) : base ? mediaStudio(href, base) : null) || /\.(mp4|webm|mov)$/i.test(u.pathname)) {
    return { kind: "file", src: href, vertical: false };
  }
  return null;
}

/** Turns an Instagram post or reel URL into its embeddable player URL, or null if it isn't one (re-exported by lib/instagram.ts). */
export function instagramEmbedUrl(url: string | null): string | null {
  const v = url ? parseVideo(url, null) : null;
  return v?.kind === "instagram" ? v.embed! : null;
}

/** The extra video fields on public workshop responses (additive for the apps). */
export function videoFields(url: string | null | undefined): { video_kind: VideoKind | null; video_embed_url: string | null } {
  const v = url ? parseVideo(url) : null;
  return { video_kind: v?.kind ?? null, video_embed_url: v ? v.embed ?? v.src : null };
}

/** What a playing <video> element can tell us about its sound. Browsers expose this in different ways. */
export type AudioProbe = {
  currentTime: number;
  audioTracks?: { length: number };
  mozHasAudio?: boolean;
  webkitAudioDecodedByteCount?: number;
  webkitVideoDecodedByteCount?: number;
};

/**
 * Whether a clip has a sound track: true, false, or null when the browser can't tell (yet).
 * Firefox has mozHasAudio, Safari has audioTracks, Chrome counts decoded audio bytes once some of the clip
 * has played (only trusted after video has been decoded too, so a slow start never reads as "no sound").
 * Callers treat null as "has sound", so the sound button is only hidden when we're sure.
 */
export function clipHasSound(v: AudioProbe): boolean | null {
  if (typeof v.mozHasAudio === "boolean") return v.mozHasAudio;
  if (v.audioTracks && typeof v.audioTracks.length === "number") return v.audioTracks.length > 0;
  if (typeof v.webkitAudioDecodedByteCount === "number") {
    if (v.webkitAudioDecodedByteCount > 0) return true;
    if (v.currentTime >= 1 && (v.webkitVideoDecodedByteCount ?? 0) > 0) return false;
  }
  return null;
}
