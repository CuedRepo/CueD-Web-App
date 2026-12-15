import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { artistNames } from "@/lib/collab";
import { getWorkshop } from "@/lib/data";
import { dayParts, fmtINR, fmtRange } from "@/lib/format";
import { coverCrop } from "@/lib/share";
import { cardFocus, cardImage } from "@/lib/studio-profile";
import { gradient, initials } from "@/lib/styles";
import type { Workshop } from "@/lib/types";

export const runtime = "nodejs";

const W = 1200, H = 630;
/** The poster's side of the picture: 4:5, the shape of an Instagram poster. */
const PW = 504;
const MAX_BYTES = 15 * 1024 * 1024;

// The renderer can't read the site's variable WOFF2 font, so these are static WOFF files (@fontsource/inter).
// latin-ext has the ₹ sign. next.config.ts ships them with this route.
let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 800; style: "normal" }[]> | null = null;
const loadFonts = () => (fonts ??= Promise.all(([500, 800] as const).flatMap((weight) => (["latin", "latin-ext"] as const).map(async (set) => ({
  name: set === "latin" ? "Inter" : "Inter Ext", weight, style: "normal" as const,
  data: await readFile(path.join(process.cwd(), `node_modules/@fontsource/inter/files/inter-${set}-${weight}-normal.woff`)),
})))));

/** The card's photo, cropped like on the card, as a JPEG data URL. Null when there's none or it can't be loaded. */
async function photo(w: Workshop): Promise<string | null> {
  const src = cardImage(w);
  if (!src) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(6_000) });
    if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const raw = Buffer.from(await res.arrayBuffer());
    if (raw.length > MAX_BYTES) return null;
    const { data, info } = await sharp(raw, { failOn: "none" }).rotate().toBuffer({ resolveWithObject: true });
    const jpg = await sharp(data).extract(coverCrop(info.width, info.height, PW, H, cardFocus(w))).resize(PW, H).flatten({ background: "#0B0A0A" }).jpeg({ quality: 88 }).toBuffer();
    return `data:image/jpeg;base64,${jpg.toString("base64")}`;
  } catch {
    return null;
  }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * GET /w/{id}/card.jpg: the workshop's card as a picture, shown by chat and social apps under a shared link.
 * A JPEG, not a PNG: WhatsApp leaves out preview images that are too big. Spots filled are left out on purpose, as
 * apps keep the picture long after the numbers change.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const w = await getWorkshop((await params).id);
  if (!w) return new Response("Not found", { status: 404 });
  const [img, fontList] = await Promise.all([photo(w), loadFonts()]);
  const d = dayParts(w.starts_at);
  const names = clip(artistNames(w), 60);
  const song = clip(w.song || w.title, 52);

  const png = await new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", background: "#0B0A0A", color: "#F2ECE4", fontFamily: "Inter, Inter Ext", fontWeight: 500 }}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not a page
          <img src={img} width={PW} height={H} />
        ) : (
          <div style={{ width: PW, height: H, display: "flex", alignItems: "center", justifyContent: "center", backgroundImage: gradient(w.choreographer_name).replace(/, #0B0A0A$/, ""), fontSize: 200, fontWeight: 800 }}>
            {initials(w.choreographer_name)}
          </div>
        )}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "44px 48px 40px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800, letterSpacing: -1.5 }}>cue<span style={{ color: "#F2352A" }}>D</span></div>
            <div style={{ display: "flex", fontSize: 22, color: "#A79F97" }}>Dance workshop · Bengaluru</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", fontSize: names.length > 30 ? 50 : names.length > 16 ? 62 : 76, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05 }}>{names}</div>
            <div style={{ display: "flex", fontSize: 32, color: "#F2352A" }}>{song}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <div style={{ display: "flex", fontSize: 92, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>{d.date}</div>
              <div style={{ display: "flex", flexDirection: "column", fontSize: 28, gap: 4 }}>
                <span>{`${d.month} · ${d.weekday}`}</span>
                <span>{fmtRange(w.starts_at, w.duration_minutes)}</span>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "2px solid #2E2927", paddingTop: 22, fontSize: 28 }}>
              <span style={{ maxWidth: 410 }}>{clip(`${w.studio.name}${w.studio.area ? `, ${w.studio.area}` : ""}`, 50)}</span>
              {w.price_inr != null && <span style={{ fontSize: 38, fontWeight: 800 }}>{fmtINR(w.price_inr)}</span>}
            </div>
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: fontList },
  ).arrayBuffer();

  const jpg = await sharp(Buffer.from(png)).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpg), {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
