import { moveTeacher, removeTeacher, saveTeacher } from "@/app/teacher-actions";
import type { Teacher } from "@/lib/types";
import { KeepForm } from "@/components/KeepForm";
import { PendingButton } from "@/components/PendingButton";

/** Add, edit, remove and reorder the teachers shown on a studio's page. `back` is where to return after saving. */
export function TeachersEditor({ studioId, teachers, back }: { studioId: string; teachers: Teacher[]; back: "/studio" | "/admin" }) {
  const hidden = (t?: Teacher) => (
    <>
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="studio_id" value={studioId} />
      {t && <input type="hidden" name="teacher_id" value={t.id} />}
    </>
  );
  return (
    <div className="teachedit">
      {teachers.map((t, i) => (
        <div key={t.id} className="teachrow">
          <KeepForm action={saveTeacher} className="teachfields">
            {hidden(t)}
            <label className="field">Name<input id={`tn-${t.id}`} name="name" required maxLength={80} defaultValue={t.name} /></label>
            <label className="field">Instagram<input id={`ti-${t.id}`} name="instagram" defaultValue={t.instagram ?? ""} placeholder="@handle" /></label>
            <label className="field">Photo link<input id={`tp-${t.id}`} name="photo_url" type="url" defaultValue={t.photo_url ?? ""} placeholder="https://…" /></label>
            <PendingButton className="btn ghost">Save</PendingButton>
          </KeepForm>
          <div className="row">
            <form action={moveTeacher}>{hidden(t)}<input type="hidden" name="dir" value="up" /><button className="btn ghost" type="submit" disabled={i === 0} aria-label={`Move ${t.name} up`}>↑</button></form>
            <form action={moveTeacher}>{hidden(t)}<input type="hidden" name="dir" value="down" /><button className="btn ghost" type="submit" disabled={i === teachers.length - 1} aria-label={`Move ${t.name} down`}>↓</button></form>
            <form action={removeTeacher}>{hidden(t)}<button className="btn ghost" type="submit" aria-label={`Remove ${t.name}`}>Remove</button></form>
          </div>
        </div>
      ))}
      <KeepForm action={saveTeacher} className="teachrow teachfields add">
        {hidden()}
        <label className="field">Name<input id={`tn-new-${studioId}`} name="name" required maxLength={80} placeholder="Teacher's name" /></label>
        <label className="field">Instagram<input id={`ti-new-${studioId}`} name="instagram" placeholder="@handle" /></label>
        <label className="field">Photo link<input id={`tp-new-${studioId}`} name="photo_url" type="url" placeholder="https://…" /></label>
        <PendingButton>+ Add teacher</PendingButton>
      </KeepForm>
    </div>
  );
}
