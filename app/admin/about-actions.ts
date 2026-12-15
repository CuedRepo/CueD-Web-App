"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/supabase";
import { cleanHandle, MAX_FOUNDERS, normalizeAbout, validEmail, type AboutContent, type Founder } from "@/lib/about";
import { getAbout, removeFounderPhotos, saveAbout, uploadFounderPhoto } from "@/lib/about-server";
import type { FormResult } from "@/components/KeepForm";

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").replace(/\r\n/g, "\n").trim();

/**
 * Admin → About page: saves everything on the About page. Founder rows come as f_keys (row ids in order) plus
 * name_{id}, role_{id}, ig_{id}, keep_{id} (the photo it had) and photo_{id} (a new photo file, optional).
 */
export async function saveAboutPage(fd: FormData): Promise<FormResult> {
  const { user, profile } = await getViewer();
  if (!user || profile?.role !== "admin") return { error: "Sign in as admin to save." };

  const before = await getAbout();
  const oldPhotos = new Set(before.founders.map((f) => f.photo).filter(Boolean));

  const heading = text(fd, "heading");
  if (!heading) return { error: "Add a heading." };
  const story = text(fd, "story");
  if (!story) return { error: "Add the story text." };
  const contactEmail = text(fd, "contactEmail");
  if (contactEmail && !validEmail(contactEmail)) return { error: "That contact email doesn't look right." };

  const keys = String(fd.get("f_keys") ?? "").split(",").filter((k) => /^[a-z0-9]{1,20}$/.test(k)).slice(0, MAX_FOUNDERS);
  // Check every row first, so a mistake in a later row doesn't leave earlier photos uploaded for nothing.
  const rows: { f: Founder; file: File | null }[] = [];
  for (const k of keys) {
    const name = text(fd, `name_${k}`);
    if (!name) return { error: "Every founder needs a name (or remove the empty row)." };
    const igRaw = text(fd, `ig_${k}`);
    const instagram = cleanHandle(igRaw);
    if (igRaw && !instagram) return { error: `${name}: that Instagram handle doesn't look right.` };
    // Keep a photo only if it was already on the page, so the form can't point the page at any other address.
    const keep = text(fd, `keep_${k}`);
    const file = fd.get(`photo_${k}`);
    rows.push({
      f: { name: name.slice(0, 80), role: text(fd, `role_${k}`).slice(0, 60), instagram, photo: oldPhotos.has(keep) ? keep : "" },
      file: file instanceof File && file.size > 0 ? file : null,
    });
  }
  const founders: Founder[] = [];
  const uploaded: string[] = [];
  for (const { f, file } of rows) {
    if (file) {
      try {
        f.photo = await uploadFounderPhoto(file);
        uploaded.push(f.photo);
      } catch (e) {
        await removeFounderPhotos(uploaded);
        return { error: `${f.name}: ${(e as Error).message}` };
      }
    }
    founders.push(f);
  }

  const content: AboutContent = normalizeAbout({
    heading, headingRed: text(fd, "headingRed"), story,
    foundersTitle: text(fd, "foundersTitle"), founders,
    contactTitle: text(fd, "contactTitle"), contactText: text(fd, "contactText"), contactEmail,
  });
  if (!(await saveAbout(content, user.id))) {
    await removeFounderPhotos(uploaded);
    return { error: "Couldn't save. Try again." };
  }

  // Photos that were replaced or whose founder was removed.
  const used = new Set(content.founders.map((f) => f.photo));
  await removeFounderPhotos([...oldPhotos].filter((p) => !used.has(p)));

  revalidatePath("/about");
  revalidatePath("/admin");
  return { go: `/admin?tab=about&about=saved&v=${Date.now()}` };
}
