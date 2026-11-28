/** Turns an Instagram post or reel URL into its embeddable player URL, or null if it isn't one. */
export function instagramEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  const m = url.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
  if (!m) return null;
  const kind = m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase();
  return `https://www.instagram.com/${kind}/${m[2]}/embed`;
}
