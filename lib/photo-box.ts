/**
 * Finding the photo inside a phone screenshot of a photo: the photo sits between flat near-black (or near-white) bars
 * that hold the status bar and the buttons. Works on an n×n greyscale thumbnail (row by row, 0–255).
 * Returns the photo's box as fractions [top, bottom, left, right] of the image, or null when there's nothing to cut
 * (a normal photo, or bars too thin to matter).
 */
export function photoBoxFromGrey(grey: ArrayLike<number>, n: number): [number, number, number, number] | null {
  // A bar line is flat and very dark or very light. A plain sky or wall is flat too but mid-tone, so it stays.
  const isBar = (get: (i: number) => number, len: number) => {
    let sum = 0, sq = 0;
    for (let i = 0; i < len; i++) { const v = get(i); sum += v; sq += v * v; }
    const mean = sum / len;
    const sd = Math.sqrt(Math.max(0, sq / len - mean * mean));
    return sd <= 10 && (mean < 40 || mean > 225);
  };
  // The longest run of non-bar lines. Status-bar icons make a short run of their own, which loses to the photo.
  const longest = (bar: boolean[]): [number, number] => {
    let best: [number, number] = [0, 0], start = -1;
    for (let i = 0; i <= bar.length; i++) {
      const inPhoto = i < bar.length && !bar[i];
      if (inPhoto && start < 0) start = i;
      if (!inPhoto && start >= 0) {
        if (i - start > best[1] - best[0]) best = [start, i];
        start = -1;
      }
    }
    return best;
  };
  const [t, b] = longest(Array.from({ length: n }, (_, y) => isBar((x) => grey[y * n + x], n)));
  if (b - t < n * 0.3) return null;
  // Side bars, looked for only within the photo's rows.
  const [l, r] = longest(Array.from({ length: n }, (_, x) => isBar((i) => grey[(t + i) * n + x], b - t)));
  if (r - l < n * 0.3) return null;
  const cut = (n - (b - t)) + (n - (r - l));
  if (cut < n * 0.08) return null;
  return [t / n, b / n, l / n, r / n];
}
