import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

// The link preview for every page that doesn't set its own (a shared workshop has its own, app/w/[id]/card.jpg).
// Drawn once at build time. Same static Inter files as the workshop picture (next.config.ts ships them).
export const alt = "cueD: every dance workshop in Bengaluru, one platform";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (weight: 500 | 800) => readFile(path.join(process.cwd(), `node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff`));

export default async function Image() {
  const [regular, bold] = await Promise.all([font(500), font(800)]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#0B0A0A", color: "#F2ECE4", fontFamily: "Inter" }}>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 500, letterSpacing: 3, textTransform: "uppercase", color: "#9C948B" }}>Bengaluru · getcued.in</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 230, fontWeight: 800, letterSpacing: -12, lineHeight: 0.9 }}>
            cue<span style={{ color: "#F2352A" }}>D</span>
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 52, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1.1, maxWidth: 1000 }}>
            Every dance workshop in Bengaluru, one platform.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 30, fontWeight: 500, color: "#9C948B" }}>Artists, songs, studios and how full each class is. Book in one tap.</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Inter", data: regular, weight: 500, style: "normal" }, { name: "Inter", data: bold, weight: 800, style: "normal" }] },
  );
}
