import "server-only";
import path from "node:path";
import { getAdminSupabase } from "./admin";
import { focusFromFaces } from "./poster-focus";

// Finds the faces on workshop posters and saves where cards should centre them (lib/poster-focus.ts). Runs after the
// daily imports and from /admin, on upcoming workshops whose poster hasn't been looked at yet (poster_focus_for is the
// poster it was worked out for, so a changed poster is looked at again and a poster without faces isn't retried).
// The face model (face-api's SSD MobileNet, 5.6 MB, MIT) runs on TensorFlow.js's WebAssembly backend: about a second
// to load, then about 1.3 s a poster. next.config.ts ships the model and .wasm files with the routes that use it.

const UA = "cueD-listings/1.0 (+https://www.getcued.in; admin@getcued.in)";
const MAX_BYTES = 12 * 1024 * 1024;
/** Detection looks at the poster at about this size; plenty for a face and much faster than full size. */
const SIDE = 384;

type FaceApi = typeof import("@vladmandic/face-api/dist/face-api.node-wasm.js");
type Tf = typeof import("@tensorflow/tfjs");
let loading: Promise<{ faceapi: FaceApi; tf: Tf }> | null = null;

/** Loads TensorFlow.js (WebAssembly) and the face model once per server instance. */
function model(): Promise<{ faceapi: FaceApi; tf: Tf }> {
  loading ??= (async () => {
    const faceapi = await import("@vladmandic/face-api/dist/face-api.node-wasm.js");
    // The TensorFlow.js face-api itself loaded (one copy, one backend).
    const tf = (faceapi as unknown as { tf: Tf }).tf;
    await tf.setBackend("wasm");
    await tf.ready();
    await faceapi.nets.ssdMobilenetv1.loadFromDisk(path.join(process.cwd(), "node_modules/@vladmandic/face-api/model"));
    return { faceapi, tf };
  })().catch((err) => { loading = null; throw err; });
  return loading;
}

/** The focus ("x% y%") for an image, or null when it has no faces. Throws if the image can't be read. */
export async function findFocus(image: Buffer): Promise<string | null> {
  const [{ faceapi, tf }, { default: sharp }] = await Promise.all([model(), import("sharp")]);
  const { data, info } = await sharp(image, { failOn: "none" })
    .rotate()
    .resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const input = tf.tensor3d(new Uint8Array(data.buffer, data.byteOffset, data.length), [info.height, info.width, 3], "int32");
  try {
    const found = await faceapi.detectAllFaces(input as never, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 }));
    return focusFromFaces(found.map(({ box: b, score }) => ({ x: b.x, y: b.y, width: b.width, height: b.height, score })), info.width, info.height);
  } finally {
    input.dispose();
  }
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "image/*" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("image too big");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error("image too big");
  return buf;
}

export type FocusResult = { looked: number; faces: number; left: number; notes: string[]; error?: string };

/**
 * Looks at the posters of upcoming workshops that haven't been looked at, until `stopAt` (a Date.now() time), and saves
 * their focus. Whatever is left is done on the next run. Never throws.
 */
export async function focusPosters(stopAt: number): Promise<FocusResult> {
  const out: FocusResult = { looked: 0, faces: 0, left: 0, notes: [] };
  const db = getAdminSupabase();
  if (!db) return { ...out, error: "No database (SUPABASE_SERVICE_ROLE_KEY missing)." };
  const { data, error } = await db
    .from("workshops")
    .select("id, poster_url, poster_focus_for")
    .not("poster_url", "is", null)
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(400);
  if (error) return { ...out, error: error.code === "42703" ? "Run migration 0034 first (poster_focus)." : error.message };
  const todo = (data ?? []).filter((w) => /^https:\/\//.test(w.poster_url ?? "") && w.poster_focus_for !== w.poster_url);
  for (const [i, w] of todo.entries()) {
    // About 2 s a poster (download + detect), plus loading the model before the first; stop with time to spare.
    if (Date.now() > stopAt - (i ? 2_500 : 4_000)) { out.left = todo.length - i; break; }
    let focus: string | null;
    try {
      focus = await findFocus(await download(w.poster_url as string));
    } catch (err) {
      // Not saved, so it's tried again next run (the card stays centred meanwhile).
      out.notes.push(`${w.poster_url}: ${(err as Error).message}`);
      continue;
    }
    out.looked++;
    if (focus) out.faces++;
    const { error: e } = await db.from("workshops").update({ poster_focus: focus, poster_focus_for: w.poster_url }).eq("id", w.id);
    if (e) out.notes.push(`${w.id}: ${e.message}`);
  }
  return out;
}
