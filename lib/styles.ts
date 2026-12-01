// Every poster, avatar and pin is drawn from one red/black palette: blurred crimson light on near-black,
// sometimes with a cream highlight, so cards read like grainy flyers. The key (artist, studio or style
// name) picks one of a few looks, so neighbouring cards still differ. CSS adds the film grain on top.
const LOOKS: { a: string; b: string; bg: string }[] = [
  { a: "#E3241B", b: "#7A0B0B", bg: "radial-gradient(90% 75% at 22% 18%, #FF3B2E 0%, #B3100C 38%, transparent 72%), radial-gradient(55% 45% at 92% 105%, rgba(242,233,221,.5), transparent 70%), #120808" },
  { a: "#C8160F", b: "#2A0505", bg: "radial-gradient(95% 85% at 82% 30%, #D7261E 0%, #6E0A0A 45%, transparent 78%), #0A0909" },
  { a: "#F2352A", b: "#8F0D0D", bg: "radial-gradient(70% 60% at 8% 95%, rgba(0,0,0,.75), transparent 70%), linear-gradient(155deg, #8F0D0D 0%, #E0291F 58%, #F1C9B8 118%)" },
  { a: "#B3100C", b: "#140707", bg: "radial-gradient(110% 80% at 50% 120%, #E2261D 0%, #5A0707 52%, transparent 82%), radial-gradient(50% 40% at 0% 0%, rgba(255,255,255,.16), transparent 70%), #111010" },
];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

const lookFor = (key: string) => LOOKS[hash(key.toLowerCase()) % LOOKS.length];
/** Two colours of the look, for places that need a plain two-stop gradient (map pins). */
export const gradFor = (key: string): [string, string] => { const l = lookFor(key); return [l.a, l.b]; };
/** A CSS `background` value: the full blurred red/black look. */
export const gradient = (key: string) => lookFor(key).bg;
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
export const toneFor = (key: string) => gradFor(key)[0];
