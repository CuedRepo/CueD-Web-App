"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MEDIA_MAX_BYTES, MEDIA_TYPES } from "@/lib/media";
import { GALLERY_MAX, galleryCount, photosThatFit } from "@/lib/gallery";
import type { StudioPhoto } from "@/lib/types";
import { preparePoster, putFile } from "./MediaUpload";

type Upload = { key: string; name: string; pct: number; err?: string };

/**
 * Studio photo gallery editor (My studio, and /admin Studio setup). Picks several photos at once and uploads each
 * straight to Storage with its own progress, then adds it with POST /api/v1/studio/photos. Move and Remove use
 * the same API, so the website and the apps follow one set of rules. `admin` sends the studio's id with each call.
 */
export function GalleryEditor({ studioId, photos, admin = false }: { studioId: string; photos: StudioPhoto[]; admin?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const types = Object.keys(MEDIA_TYPES.photo);
  const count = photos.length;
  const full = count >= GALLERY_MAX;
  const sid = admin ? { studio_id: studioId } : {};
  const qs = admin ? `?studio_id=${encodeURIComponent(studioId)}` : "";

  async function call(path: string, method: string, body?: object) {
    const res = await fetch(`/api/v1/studio/photos${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error?.message ?? "That didn't work. Try again.");
    return d;
  }

  async function uploadOne(file: File, key: string) {
    const set = (u: Partial<Upload>) => setUploads((all) => all.map((x) => (x.key === key ? { ...x, ...u } : x)));
    try {
      if (!types.includes(file.type)) throw new Error("Pick a JPG, PNG or WebP image.");
      const body = await preparePoster(file);
      if (body.size > MEDIA_MAX_BYTES.photo) throw new Error("Over 5 MB even after resizing.");
      const res = await fetch("/api/v1/studio/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "photo", content_type: body.type || file.type, size: body.size, ...sid }),
      });
      const d = (await res.json().catch(() => ({}))) as { upload_url?: string; public_url?: string; error?: { message?: string } };
      if (!res.ok || !d.upload_url || !d.public_url) throw new Error(d.error?.message ?? "Couldn't start the upload. Try again.");
      await putFile(d.upload_url, body, (pct) => set({ pct }));
      await call("", "POST", { url: d.public_url, ...sid });
      setUploads((all) => all.filter((x) => x.key !== key));
      return true;
    } catch (e) {
      set({ err: (e as Error).message });
      return false;
    }
  }

  async function pick(files: FileList | null) {
    setMsg(null);
    const list = [...(files ?? [])];
    if (input.current) input.current.value = "";
    if (!list.length) return;
    const fit = photosThatFit(count, list.length);
    const take = list.slice(0, fit);
    const items = take.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, pct: 0 }));
    setUploads(items);
    setBusy(true);
    const results = await Promise.all(take.map((f, i) => uploadOne(f, items[i].key)));
    setBusy(false);
    const added = results.filter(Boolean).length;
    const skipped = list.length - take.length;
    setMsg({
      ok: added > 0 && added === take.length,
      text: [added ? `${added} photo${added === 1 ? "" : "s"} added.` : "", skipped ? `Only ${fit} more fit, so ${skipped} weren't added.` : ""].filter(Boolean).join(" ") || "Nothing was added.",
    });
    router.refresh();
  }

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text: done }); router.refresh(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  }

  return (
    <div className="panel galleryedit">
      <div className="row galhead">
        <span className="galcount" aria-live="polite">{galleryCount(count)}</span>
        <button type="button" className="btn" onClick={() => input.current?.click()} disabled={busy || full}>+ Add photos</button>
        <input ref={input} type="file" accept={types.join(",")} multiple hidden onChange={(e) => pick(e.target.files)} aria-label="Add photos" />
      </div>
      {full && <p className="fine">That&apos;s {GALLERY_MAX} photos, the most a studio can show. Remove one to add another.</p>}
      {uploads.length > 0 && (
        <ul className="galuploads">
          {uploads.map((u) => (
            <li key={u.key}>
              <span className="fine">{u.name}</span>
              {u.err ? <small className="err" role="alert">{u.err}</small> : (
                <span className="bar media-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={u.pct} aria-label={`Uploading ${u.name}`}><i style={{ width: `${u.pct}%` }} /></span>
              )}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.text}</p>}
      {count === 0 ? (
        <p className="fine">No photos yet. Add a few so dancers know what to expect.</p>
      ) : (
        <ul className="galgrid edit">
          {photos.map((p, i) => (
            <li key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a studio upload from our own bucket */}
              <img src={p.url} alt={`Photo ${i + 1}`} loading="lazy" decoding="async" />
              <div className="row">
                <button type="button" className="btn ghost" disabled={busy || i === 0} aria-label={`Move photo ${i + 1} earlier`} onClick={() => act(() => call(`/${p.id}`, "PATCH", { move: "up", ...sid }), "Order updated")}>←</button>
                <button type="button" className="btn ghost" disabled={busy || i === count - 1} aria-label={`Move photo ${i + 1} later`} onClick={() => act(() => call(`/${p.id}`, "PATCH", { move: "down", ...sid }), "Order updated")}>→</button>
                <button type="button" className="btn ghost" disabled={busy} aria-label={`Remove photo ${i + 1}`} onClick={() => act(() => call(`/${p.id}${qs}`, "DELETE"), "Photo removed")}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
