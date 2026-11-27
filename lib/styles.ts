// Quiet, desaturated tones per dance style. Used only for small markers (dots, swatches), never large fills.
const STYLE_TONE: Record<string, string> = {
  "hip-hop": "#B4704F",
  heels: "#A0617A",
  contemporary: "#5F7391",
  bollywood: "#B08A4A",
  commercial: "#7A6A93",
  popping: "#4F8A86",
  krump: "#8E5148",
  "semi-classical": "#9C7B4E",
  dancehall: "#61845B",
  locking: "#6B6FA0",
};
const FALLBACK = ["#7D7A73", "#6F7B85", "#857A6E", "#6E7F74"];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export const toneFor = (key: string) => STYLE_TONE[key.toLowerCase()] ?? FALLBACK[hash(key) % FALLBACK.length];
/** Kept for markers that take a CSS background. */
export const gradient = (key: string) => toneFor(key);
export const gradFor = (key: string): [string, string] => [toneFor(key), toneFor(key)];
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
