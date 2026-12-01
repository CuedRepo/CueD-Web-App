// Every poster, avatar and pin is drawn from the cueD brand palette (signal red, deep red, paper red, oxblood,
// dark #0B0A0A and cream #F2ECE4): blurred crimson light on near-black,
// sometimes with a cream highlight, so cards read like grainy flyers. The key (artist, studio or style
// name) picks one of a few looks, so neighbouring cards still differ. CSS adds the film grain on top.
const LOOKS: { a: string; b: string; bg: string }[] = [
  { a: "#F2352A", b: "#8F0F0A", bg: "radial-gradient(90% 75% at 22% 18%, #F2352A 0%, #C8160F 38%, transparent 72%), radial-gradient(55% 45% at 92% 105%, rgba(242,236,228,.45), transparent 70%), #0B0A0A" },
  { a: "#D7231A", b: "#0B0A0A", bg: "radial-gradient(95% 85% at 82% 30%, #D7231A 0%, #8F0F0A 45%, transparent 78%), #0B0A0A" },
  { a: "#F2352A", b: "#C8160F", bg: "radial-gradient(70% 60% at 8% 95%, rgba(11,10,10,.8), transparent 70%), linear-gradient(155deg, #8F0F0A 0%, #F2352A 58%, #F2ECE4 125%)" },
  { a: "#C8160F", b: "#0B0A0A", bg: "radial-gradient(110% 80% at 50% 120%, #D7231A 0%, #8F0F0A 52%, transparent 82%), radial-gradient(50% 40% at 0% 0%, rgba(242,236,228,.14), transparent 70%), #0B0A0A" },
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
