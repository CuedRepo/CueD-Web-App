// Each dance style gets its own gradient so cards read like flyers.
const STYLE_GRAD: Record<string, [string, string]> = {
  "hip-hop": ["#FF4D2E", "#FF9A3D"],
  heels: ["#E0307A", "#FF8DB3"],
  contemporary: ["#3B5BFF", "#8FB0FF"],
  bollywood: ["#F59E0B", "#FF5E7E"],
  commercial: ["#6C3BFF", "#E06BFF"],
  popping: ["#0FA3B1", "#5EE6C9"],
  krump: ["#B91C1C", "#F97316"],
  "semi-classical": ["#B45309", "#FBBF24"],
  dancehall: ["#059669", "#A3E635"],
  locking: ["#7C3AED", "#38BDF8"],
};
const FALLBACK: [string, string][] = [["#6C3BFF", "#B78CFF"], ["#0FA3B1", "#5EE6C9"], ["#E0307A", "#FF8DB3"], ["#FF4D2E", "#FF9A3D"]];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export const gradFor = (key: string) => STYLE_GRAD[key.toLowerCase()] ?? FALLBACK[hash(key) % FALLBACK.length];
export const gradient = (key: string) => {
  const [a, b] = gradFor(key);
  return `linear-gradient(135deg, ${a}, ${b})`;
};
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
export const toneFor = (key: string) => gradFor(key)[0];
