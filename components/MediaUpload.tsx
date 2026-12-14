"use client";

import { useEffect, useRef, useState } from "react";
import { MEDIA_MAX_BYTES, MEDIA_TYPES, type MediaKind } from "@/lib/media";

const POSTER_MAX_WIDTH = 1600;

/** Shrinks a poster to at most 1600px wide and re-encodes it as WebP (JPEG where the browser can't make WebP). */
export async function preparePoster(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, POSTER_MAX_WIDTH / bmp.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
    const webp = await encode("image/webp");
    if (webp && webp.type === "image/webp") return webp;
    return (await encode("image/jpeg")) ?? file;
  } catch {
    return file; // e.g. a format the browser can't decode: send it as it is and let the server's type check decide
  }
}

/** PUTs the file to the one-time signed Storage URL, the same request supabase-js's uploadToSignedUrl makes. */
export function putFile(url: string, body: Blob, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("cacheControl", "3600");
    fd.append("", body);
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("x-upsert", "false");
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (anon) { xhr.setRequestHeader("apikey", anon); xhr.setRequestHeader("authorization", `Bearer ${anon}`); }
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "That file is too big." : "The upload didn't go through. Try again.")));
    xhr.onerror = () => reject(new Error("The upload didn't go through. Check your connection and try again."));
    xhr.send(fd);
  });
}

type Saved = { url: string; label: string | null };

/**
 * "Choose from saved posters": the studio's posters (imported copies and ones its workshops have used, from
 * GET /api/v1/studio/posters) as a grid of thumbnails. Picking one sets it as the poster.
 */
function SavedPosters({ studioField, current, onPick, onClose }: { studioField?: string; current: string; onPick: (url: string) => void; onClose: () => void }) {
  const [list, setList] = useState<Saved[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    const studio = studioField ? (document.getElementById(studioField) as HTMLSelectElement | null)?.value : "";
    if (studioField && !studio) { setErr("Pick the studio first."); return; }
    fetch(`/api/v1/studio/posters${studio ? `?studio_id=${encodeURIComponent(studio)}` : ""}`)
      .then(async (r) => {
        const data = (await r.json().catch(() => ({}))) as { posters?: Saved[]; error?: { message?: string } };
        if (!r.ok || !data.posters) throw new Error(data.error?.message ?? "Couldn't load saved posters. Try again.");
        if (live) setList(data.posters);
      })
      .catch((e: Error) => live && setErr(e.message));
    return () => { live = false; };
  }, [studioField]);
  return (
    <div className="savedposters" role="group" aria-label="Saved posters">
      <div className="row savedposters-head">
        <b>Saved posters</b>
        <button type="button" className="btn ghost" onClick={onClose}>Close</button>
      </div>
      {err && <small className="err" role="alert">{err}</small>}
      {!err && !list && <small className="fine">Loading…</small>}
      {list && list.length === 0 && <small className="fine">No saved posters yet. Posters you upload, and ones brought in from the studio&apos;s site, show up here.</small>}
      {list && list.length > 0 && (
        <ul>
          {list.map((p) => (
            <li key={p.url}>
              <button type="button" onClick={() => onPick(p.url)} aria-pressed={p.url === current} title={p.label ?? undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element -- thumbnails from our own bucket */}
                <img src={p.url} alt={p.label ? `Poster: ${p.label}` : "Saved poster"} loading="lazy" />
                {p.label && <span>{p.label}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * File picker that uploads straight to Supabase Storage (POST /api/v1/studio/uploads gives a signed URL) and keeps
 * the file's public URL in a hidden field called `name`. Shows progress, a preview, and Remove.
 * `studioField` is the id of the admin's studio picker, so the admin's upload lands in that studio's folder.
 */
export function MediaUpload({ kind, name, defaultUrl, studioField, label, hint, scope }: {
  kind: MediaKind; name: string; defaultUrl?: string | null; studioField?: string; label: string; hint?: string;
  /** "artist": an artist's own photo, stored in their artists/{user_id}/ folder (any signed-in non-studio account). */
  scope?: "artist";
}) {
  const [url, setUrl] = useState(defaultUrl ?? "");
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [browse, setBrowse] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const types = Object.keys(MEDIA_TYPES[kind]);
  const image = kind !== "video"; // posters and photos are images: resized before upload, shown as a picture
  const max = MEDIA_MAX_BYTES[kind];

  async function pick(file: File | undefined) {
    setErr("");
    if (!file) return;
    if (!types.includes(file.type)) { setErr(image ? "Pick a JPG, PNG or WebP image." : "Pick an MP4, WebM or MOV video."); return; }
    setPct(0);
    try {
      const body = image ? await preparePoster(file) : file;
      if (body.size > max) throw new Error(image ? "That image is over 5 MB even after resizing." : "That video is over 50 MB. Trim it or export it at a lower quality.");
      const studio_id = studioField ? (document.getElementById(studioField) as HTMLSelectElement | null)?.value : undefined;
      const res = await fetch("/api/v1/studio/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, content_type: body.type || file.type, size: body.size, studio_id, scope }),
      });
      const data = (await res.json().catch(() => ({}))) as { upload_url?: string; public_url?: string; error?: { message?: string } };
      if (!res.ok || !data.upload_url || !data.public_url) throw new Error(data.error?.message ?? "Couldn't start the upload. Try again.");
      await putFile(data.upload_url, body, setPct);
      setUrl(data.public_url);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPct(null);
      if (input.current) input.current.value = "";
    }
  }

  const busy = pct !== null;
  return (
    <div className="media field">
      <span>{label}</span>
      <input type="hidden" name={name} value={url} />
      {url ? (
        <div className={`media-preview ${kind}`}>
          {image
            // eslint-disable-next-line @next/next/no-img-element -- a just-uploaded file from our own bucket
            ? <img src={url} alt={`${label} preview`} />
            : <video src={url} muted playsInline controls preload="metadata" aria-label="Video preview" />}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => input.current?.click()} disabled={busy}>Replace</button>
            {kind === "poster" && scope !== "artist" && <button type="button" className="btn ghost" onClick={() => setBrowse((b) => !b)} disabled={busy} aria-expanded={browse}>Saved posters</button>}
            <button type="button" className="btn ghost" onClick={() => { setUrl(""); setErr(""); }} disabled={busy}>Remove</button>
          </div>
        </div>
      ) : (
        <button type="button" className="media-drop" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? `Uploading… ${pct}%` : kind === "poster" ? "+ Upload poster" : kind === "photo" ? "+ Upload photo" : "+ Upload video"}
        </button>
      )}
      {!url && kind === "poster" && scope !== "artist" && !busy && (
        <button type="button" className="linkbtn" onClick={() => setBrowse((b) => !b)} aria-expanded={browse}>or choose from saved posters</button>
      )}
      {browse && <SavedPosters studioField={studioField} current={url} onPick={(u) => { setUrl(u); setErr(""); setBrowse(false); }} onClose={() => setBrowse(false)} />}
      {busy && <span className="bar media-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? 0} aria-label="Upload progress"><i style={{ width: `${pct}%` }} /></span>}
      <input ref={input} type="file" accept={types.join(",")} hidden onChange={(e) => pick(e.target.files?.[0])} aria-label={label} />
      {hint && <small className="fine">{hint}</small>}
      {err && <small className="err" role="alert">{err}</small>}
    </div>
  );
}
