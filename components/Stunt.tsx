/**
 * White dancer pictograms doing stunts (flare, freeze, leap, headspin), drawn as thick round strokes in a 200×200 box.
 * Pure SVG, no images, so they stay crisp at any size. Decorative: always aria-hidden.
 *
 * `ghosts` adds fading copies rotated behind the dancer around the pose's pivot, which reads as a spin.
 * The animation classes (.stunt-spin, .stunt-sway, .stunt-bob) live in globals.css and are off with reduced motion.
 */
type Pt = [number, number];
type Pose = { head: Pt; limbs: Pt[][]; pivot: Pt; swoosh?: string };

const POSES: Record<"flare" | "freeze" | "leap" | "headspin", Pose> = {
  // Thomas flare: one hand on the floor, body tilted, legs swinging wide in a V.
  flare: {
    head: [82, 140],
    limbs: [
      [[96, 188], [94, 160], [104, 134]],
      [[132, 188], [126, 162], [106, 136]],
      [[104, 134], [136, 104]],
      [[136, 104], [110, 64], [86, 26]],
      [[136, 104], [168, 86], [194, 72]],
    ],
    pivot: [120, 120],
    swoosh: "M40 70 C 60 20, 150 6, 186 44 M24 120 C 20 160, 60 196, 110 198",
  },
  // Handstand freeze with the legs split.
  freeze: {
    head: [101, 160],
    limbs: [
      [[82, 190], [88, 166], [100, 140]],
      [[120, 190], [114, 166], [102, 140]],
      [[101, 140], [101, 94]],
      [[101, 94], [70, 64], [38, 40]],
      [[101, 94], [140, 60], [176, 30]],
    ],
    pivot: [101, 190],
    swoosh: "M30 120 C 36 80, 60 50, 88 36 M174 118 C 168 84, 150 62, 126 50",
  },
  // Grand jeté: legs in a full split mid-air, arms up.
  leap: {
    head: [116, 40],
    limbs: [
      [[96, 104], [108, 62]],
      [[106, 66], [86, 46], [70, 22]],
      [[106, 66], [132, 52], [152, 32]],
      [[96, 104], [136, 96], [178, 90]],
      [[96, 104], [62, 116], [26, 100]],
    ],
    pivot: [100, 90],
    swoosh: "M10 150 C 50 170, 130 170, 190 140",
  },
  // Headspin: upside down, hands out for balance, legs open.
  headspin: {
    head: [100, 182],
    limbs: [
      [[100, 160], [78, 166], [66, 188]],
      [[100, 160], [122, 166], [134, 188]],
      [[100, 160], [100, 110]],
      [[100, 110], [80, 70], [58, 30]],
      [[100, 110], [120, 70], [142, 30]],
    ],
    pivot: [100, 120],
    swoosh: "M30 196 C 60 186, 140 186, 170 196 M40 24 C 70 4, 130 4, 160 24",
  },
};

export type StuntPose = keyof typeof POSES;

function Figure({ p }: { p: Pose }) {
  return (
    <>
      {p.limbs.map((l, i) => <polyline key={i} points={l.map((x) => x.join(",")).join(" ")} />)}
      <circle cx={p.head[0]} cy={p.head[1]} r={12} stroke="none" fill="currentColor" />
    </>
  );
}

export function Stunt({ pose, className, ghosts = 0, swoosh = true, motion }: {
  pose: StuntPose; className?: string; ghosts?: number; swoosh?: boolean; motion?: "spin" | "sway" | "bob";
}) {
  const p = POSES[pose];
  const [px, py] = p.pivot;
  return (
    <svg className={["stunt", motion ? `stunt-${motion}` : "", className].filter(Boolean).join(" ")} viewBox="-10 -10 220 220"
      aria-hidden="true" focusable="false" style={{ ["--px" as string]: `${((px + 10) / 220) * 100}%`, ["--py" as string]: `${((py + 10) / 220) * 100}%` }}>
      <g className="stunt-body" fill="none" stroke="currentColor" strokeWidth={15} strokeLinecap="round" strokeLinejoin="round">
        {swoosh && p.swoosh && <path className="stunt-swoosh" d={p.swoosh} strokeWidth={3} opacity={0.55} strokeDasharray="2 9" />}
        {Array.from({ length: ghosts }, (_, i) => (
          <g key={i} transform={`rotate(${-(i + 1) * 16} ${px} ${py})`} opacity={0.32 / (i + 1)}><Figure p={p} /></g>
        ))}
        <Figure p={p} />
      </g>
    </svg>
  );
}
