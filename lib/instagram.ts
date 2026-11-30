export { instagramEmbedUrl } from "./video";

// Instagram paths that are pages, not profiles.
const NOT_PROFILES = new Set(["p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct", "about", "legal", "developer"]);

/**
 * An artist's Instagram handle from what a studio typed: "@handle", "handle" or a profile link
 * (instagram.com/handle, with or without https://, www. or m.). Returns the bare handle, null for an
 * empty value, or false when it doesn't look like a handle.
 */
export function parseInstagramHandle(v: unknown): string | null | false {
  let s = String(v ?? "").trim();
  if (!s) return null;
  const url = s.match(/^(?:https?:\/\/)?(?:(?:www|m)\.)?(?:instagram\.com|instagr\.am)\/+([^/?#]*)/i);
  if (url) {
    s = url[1];
    if (NOT_PROFILES.has(s.toLowerCase())) return false;
  }
  s = s.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : false;
}

export const instagramProfileUrl = (handle: string) => `https://www.instagram.com/${handle}/`;
