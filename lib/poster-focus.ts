// Where a workshop card should centre its poster: on the faces in it. Cards show posters in a wide frame (4:3, with
// object-fit: cover), and most posters are tall, so a centred crop often shows a dancer's body without their head.
// The focus is saved as a CSS object-position ("48% 30%") in workshops.poster_focus (migration 0034); with
// object-position, that point of the poster lands at the same point of the frame, so a face 30% down the poster
// shows 30% down the card, whatever the card's shape. Pure: safe to unit test (the detector is in poster-focus-run.ts).

export type Box = { x: number; y: number; width: number; height: number; score: number };

/** Faces smaller than this share of the poster's width are crowd or background, not the artist. */
const MIN_FACE = 0.04;

/**
 * The focus for faces found in an image of the given size: the middle of the box around them, as "x% y%". Small
 * faces are ignored when bigger ones are present (the artist, not the audience behind them). Null without faces.
 */
export function focusFromFaces(faces: Box[], width: number, height: number): string | null {
  if (!width || !height) return null;
  let use = faces.filter((f) => f.width / width >= MIN_FACE && f.score > 0);
  if (!use.length) return null;
  const biggest = Math.max(...use.map((f) => f.width));
  use = use.filter((f) => f.width >= biggest * 0.5);
  const x0 = Math.min(...use.map((f) => f.x)), x1 = Math.max(...use.map((f) => f.x + f.width));
  const y0 = Math.min(...use.map((f) => f.y)), y1 = Math.max(...use.map((f) => f.y + f.height));
  const pct = (v: number) => Math.max(0, Math.min(100, Math.round(v * 100)));
  return `${pct((x0 + x1) / 2 / width)}% ${pct((y0 + y1) / 2 / height)}%`;
}

/** A saved focus, only if it's in the expected form (it goes into a style attribute). */
export function safeFocus(v: unknown): string | null {
  const s = String(v ?? "");
  return /^(100|\d{1,2})% (100|\d{1,2})%$/.test(s) ? s : null;
}
