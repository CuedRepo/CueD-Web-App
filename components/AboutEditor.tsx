"use client";

import { useState } from "react";
import { KeepForm } from "@/components/KeepForm";
import { PendingButton } from "@/components/PendingButton";
import { saveAboutPage } from "@/app/admin/about-actions";
import { founderInitials, MAX_FOUNDERS, type AboutContent } from "@/lib/about";
import { gradient } from "@/lib/styles";

type Row = { id: string; name: string; role: string; instagram: string; photo: string; preview: string };

// Row ids name the form fields. Saved founders get f0, f1… (the same on the server and in the browser); rows added
// here get n0, n1…
let added = 0;
const newId = () => `n${(added++).toString(36)}`;

/**
 * Shrinks a chosen photo in the browser (longest side 1600px, JPEG) before it's sent, so phone photos fit in one save.
 * The server then crops it to the card's 4:5 shape. Falls back to the original file if the browser can't do it.
 */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Admin → About page: every part of /about in one form. */
export function AboutEditor({ content }: { content: AboutContent }) {
  const [rows, setRows] = useState<Row[]>(() => content.founders.map((f, i) => ({ ...f, id: `f${i}`, preview: f.photo })));
  const move = (i: number, by: number) => setRows((r) => {
    const j = i + by;
    if (j < 0 || j >= r.length) return r;
    const n = [...r];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });

  const pickPhoto = async (id: string, input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    const small = await shrink(file);
    if (small !== file) {
      const dt = new DataTransfer();
      dt.items.add(small);
      input.files = dt.files;
    }
    const url = URL.createObjectURL(small);
    setRows((r) => r.map((x) => (x.id === id ? { ...x, preview: url } : x)));
  };

  return (
    <KeepForm action={saveAboutPage} className="grid abouted" errorClassName="err w4">
      <h2 className="w4">Top of the page</h2>
      <label className="field w2">Heading<input name="heading" defaultValue={content.heading} maxLength={80} required /></label>
      <label className="field w2">Heading, in red<input name="headingRed" defaultValue={content.headingRed} maxLength={80} /></label>
      <label className="field w4">Story<textarea name="story" defaultValue={content.story} maxLength={2000} rows={4} required />
        <span className="fine">Leave an empty line between paragraphs.</span></label>

      <h2 className="w4">Founders</h2>
      <label className="field w2">Section title<input name="foundersTitle" defaultValue={content.foundersTitle} maxLength={60} /></label>
      <input type="hidden" name="f_keys" value={rows.map((r) => r.id).join(",")} />
      <ul className="w4 aboutrows">
        {rows.map((r, i) => (
          <li key={r.id} className="aboutrow">
            <div className="aboutthumb">
              {r.preview
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={r.preview} alt="" />
                : <span style={{ background: gradient(r.name || "?") }}>{founderInitials(r.name || "?")}</span>}
            </div>
            <div className="aboutfields">
              <label className="field">Name<input name={`name_${r.id}`} defaultValue={r.name} maxLength={80} required
                onChange={(e) => { const name = e.target.value; setRows((x) => x.map((y) => (y.id === r.id ? { ...y, name } : y))); }} /></label>
              <label className="field">Role<input name={`role_${r.id}`} defaultValue={r.role} maxLength={60} placeholder="Co-founder" /></label>
              <label className="field">Instagram<input name={`ig_${r.id}`} defaultValue={r.instagram} maxLength={200} placeholder="handle, without @" autoCapitalize="none" spellCheck={false} /></label>
              <label className="field">{r.photo || r.preview ? "Change photo" : "Photo"}
                <input type="file" name={`photo_${r.id}`} accept="image/jpeg,image/png,image/webp" onChange={(e) => pickPhoto(r.id, e.currentTarget)} /></label>
              <input type="hidden" name={`keep_${r.id}`} value={r.photo} />
            </div>
            <div className="aboutrowbtns">
              <button type="button" className="btn ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${r.name || "founder"} up`}>↑</button>
              <button type="button" className="btn ghost" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move ${r.name || "founder"} down`}>↓</button>
              {r.photo && <button type="button" className="btn ghost" onClick={() => setRows((x) => x.map((y) => (y.id === r.id ? { ...y, photo: "", preview: "" } : y)))}>Remove photo</button>}
              <button type="button" className="btn ghost" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}>Remove founder</button>
            </div>
          </li>
        ))}
      </ul>
      {rows.length < MAX_FOUNDERS && (
        <div className="w4"><button type="button" className="btn ghost" onClick={() => setRows((x) => [...x, { id: newId(), name: "", role: "Co-founder", instagram: "", photo: "", preview: "" }])}>+ Add founder</button></div>
      )}
      <p className="fine w4">Photos are cropped to a 4:5 portrait around the person automatically. Changes show on the page after you save.</p>

      <h2 className="w4">Get in touch</h2>
      <label className="field w2">Section title<input name="contactTitle" defaultValue={content.contactTitle} maxLength={60} /></label>
      <label className="field w2">Contact email<input type="email" name="contactEmail" defaultValue={content.contactEmail} maxLength={120} placeholder="Leave empty to hide" /></label>
      <label className="field w4">Text<textarea name="contactText" defaultValue={content.contactText} maxLength={600} rows={2} />
        <span className="fine">The email is shown right after this text.</span></label>

      <div className="w4 row" style={{ gap: 10 }}>
        <PendingButton>Save About page</PendingButton>
        <a className="btn ghost" href="/about" target="_blank" rel="noopener">Open the page</a>
      </div>
    </KeepForm>
  );
}
