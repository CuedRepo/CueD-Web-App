import { FACILITIES } from "@/lib/facilities";
import { ABOUT_MAX } from "@/lib/studio-profile";
import { fmtDay } from "@/lib/format";
import type { Studio } from "@/lib/types";

/** Profile fields for a studio form (My studio and admin Studio setup). Goes inside a `form.grid`. */
export function StudioProfileFields({ s, idPrefix }: { s: Partial<Studio>; idPrefix: string }) {
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <>
      <label className="field w4">About the studio
        <textarea id={id("about")} name="about" defaultValue={s.about ?? ""} maxLength={ABOUT_MAX} rows={3}
          placeholder="A line or two dancers should know: the vibe, the space, who it's for." />
      </label>
      <label className="field">Phone<input id={id("phone")} name="phone" type="tel" inputMode="tel" defaultValue={s.phone ?? ""} placeholder="+91 98765 43210" /></label>
      <label className="field">WhatsApp<input id={id("whatsapp")} name="whatsapp" type="tel" inputMode="tel" defaultValue={s.whatsapp ?? ""} placeholder="98765 43210" /></label>
      <label className="field w2">Hours<input id={id("hours")} name="hours" maxLength={120} defaultValue={s.hours ?? ""} placeholder="Mon to Sat, 7am to 10pm" /></label>
      <label className="field w2">Google Maps link<input id={id("gmaps")} name="google_maps_url" type="url" defaultValue={s.google_maps_url ?? ""} placeholder="https://maps.app.goo.gl/…" /></label>
      <label className="field">Google rating<input id={id("rating")} name="google_rating" type="number" min="1" max="5" step="0.1" inputMode="decimal" defaultValue={s.google_rating ?? ""} placeholder="4.8" /></label>
      <label className="field">Google reviews<input id={id("reviews")} name="google_review_count" type="number" min="0" inputMode="numeric" defaultValue={s.google_review_count ?? ""} placeholder="34" /></label>
      <p className="fine w4">Copy the rating and review count from your Google Maps listing.{s.rating_updated_at ? ` Last updated ${fmtDay(s.rating_updated_at)}.` : ""} Leave the rating empty to hide it.</p>
      <label className="field w4">Cover photo link<input id={id("cover")} name="cover_image_url" type="url" defaultValue={s.cover_image_url ?? ""} placeholder="https://… (a wide photo of the studio)" /></label>
      {/* TODO: upload cover and teacher photos to Supabase Storage instead of pasting links. */}
      <fieldset className="field w4" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ marginBottom: 6 }}>Facilities</legend>
        <div className="facpick">
          {FACILITIES.map((f) => (
            <label key={f.key}><input type="checkbox" name="facilities" value={f.key} defaultChecked={s.facilities?.includes(f.key)} /><span aria-hidden="true">{f.icon}</span>{f.label}</label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
