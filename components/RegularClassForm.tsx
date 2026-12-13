"use client";

import { useState } from "react";
import { saveClass } from "@/app/dashboard/regulars/actions";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { AGE_GROUPS, REGULAR_LEVELS, SLOT_MAX, parseSlots, slotClashes, type RegularClass, type RegularSlot } from "@/lib/regulars";
import { WEEKDAY_NAMES, fmtClock, fromMinutes } from "@/lib/venues";

const STYLES = ["Hip-hop", "Bollywood", "Contemporary", "K-pop", "Salsa", "Bachata", "Popping", "Locking", "House", "Krumping", "Semi-classical", "Bharatanatyam", "Kathak", "Zumba", "Ballet", "Jazz"];
/** 6 AM to 11:45 PM in 15-minute steps. */
const STARTS = Array.from({ length: 72 }, (_, i) => fromMinutes(360 + i * 15));
const LENGTHS = Array.from({ length: 15 }, (_, i) => 30 + i * 15);
const lengthLabel = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

type Pick = { id: string; name: string };

/**
 * Add or edit a regular class: details, weekly times (sent as JSON, saved in one go by set_regular_slots), prices and
 * batch dates. Warns when a time uses a hall another class is already in; the studio may still save.
 */
export function RegularClassForm({ c, teachers, halls, others, prefix }: {
  c?: RegularClass; teachers: Pick[]; halls: Pick[]; others: RegularClass[]; prefix: string;
}) {
  const [slots, setSlots] = useState<RegularSlot[]>(c?.slots.length ? c.slots : [{ weekday: 0, starts: "19:00", duration_minutes: 60 }]);
  const [teacher, setTeacher] = useState(c?.teacher_id ? `t:${c.teacher_id}` : c?.teacher_name ? "other" : teachers[0] ? `t:${teachers[0].id}` : "other");
  const [hall, setHall] = useState(c?.hall_id ?? "");
  const [trial, setTrial] = useState(c ? (c.trial_price_inr == null ? "none" : c.trial_price_inr === 0 ? "free" : "paid") : "free");
  const check = parseSlots(slots);
  const problem = "error" in check ? check.error : "";
  const clashes = slotClashes(slots, hall || null, others, c?.id);
  const id = (k: string) => `${prefix}-${k}`;

  const setAt = (i: number, patch: Partial<RegularSlot>) => setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const add = () => {
    const last = slots[slots.length - 1];
    setSlots([...slots, { weekday: last ? (last.weekday + 2) % 7 : 0, starts: last?.starts ?? "19:00", duration_minutes: last?.duration_minutes ?? 60 }]);
  };

  return (
    <KeepForm action={saveClass} className="grid" errorClassName="err w4">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input type="hidden" name="slots_json" value={JSON.stringify(slots)} />
      <label className="field w2">Class name<input id={id("title")} name="title" required maxLength={80} placeholder="Hip-hop Foundations" defaultValue={c?.title ?? ""} /></label>
      <label className="field">Style<input id={id("style")} name="style" required maxLength={40} list={id("styles")} placeholder="Hip-hop" defaultValue={c?.style ?? ""} /></label>
      <datalist id={id("styles")}>{STYLES.map((s) => <option key={s} value={s} />)}</datalist>
      <label className="field">Level<select id={id("level")} name="level" defaultValue={c?.level ?? "Beginner"}>{REGULAR_LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
      <label className="field">Who it&apos;s for<select id={id("age")} name="age_group" defaultValue={c?.age_group ?? "adults"}>
        {Object.entries(AGE_GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="field">Teacher<select id={id("teacher")} name="teacher" value={teacher} onChange={(e) => setTeacher(e.target.value)}>
        {teachers.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.name}</option>)}
        <option value="other">Someone else (type the name)</option></select></label>
      {teacher === "other"
        ? <label className="field">Teacher&apos;s name<input id={id("tname")} name="teacher_name" maxLength={80} defaultValue={c?.teacher_name ?? ""} placeholder="Guest teacher" /></label>
        : <p className="fine" style={{ alignSelf: "end" }}>Add teachers under My studio → Teachers.</p>}
      <label className="field">Hall<select id={id("hall")} name="hall_id" value={hall} onChange={(e) => setHall(e.target.value)}>
        <option value="">No specific hall</option>{halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
      <label className="field">Spots per batch<input id={id("cap")} name="capacity" type="number" min={1} max={500} inputMode="numeric" placeholder="No limit" defaultValue={c?.capacity ?? ""} /></label>
      <label className="field w4">Description (optional)<textarea id={id("desc")} name="description" rows={2} maxLength={600} placeholder="What you'll learn, what to wear, who it's for" defaultValue={c?.description ?? ""} /></label>

      <fieldset className="w4 panel" style={{ margin: 0 }}>
        <legend className="formhead" style={{ padding: "0 6px" }}>Weekly times</legend>
        {slots.map((s, i) => {
          const clash = clashes.find((x) => x.slot === i);
          return (
            <div key={i} className="row" style={{ marginBottom: 8 }}>
              <select aria-label={`Time ${i + 1} day`} value={s.weekday} onChange={(e) => setAt(i, { weekday: Number(e.target.value) })}>
                {WEEKDAY_NAMES.map((d, n) => <option key={d} value={n}>{d}</option>)}</select>
              <select aria-label={`Time ${i + 1} starts`} value={s.starts} onChange={(e) => setAt(i, { starts: e.target.value })}>
                {STARTS.map((t) => <option key={t} value={t}>{fmtClock(t)}</option>)}</select>
              <select aria-label={`Time ${i + 1} length`} value={s.duration_minutes} onChange={(e) => setAt(i, { duration_minutes: Number(e.target.value) })}>
                {LENGTHS.map((m) => <option key={m} value={m}>{lengthLabel(m)}</option>)}</select>
              <button type="button" className="btn ghost sm" onClick={() => setSlots(slots.filter((_, j) => j !== i))} disabled={slots.length === 1}
                aria-label={`Remove ${WEEKDAY_NAMES[s.weekday]} ${fmtClock(s.starts)}`}>Remove</button>
              {clash && <span className="fine" style={{ color: "var(--warm)" }}>{hall ? "This hall" : "Your studio"} is already used by {clash.title} then.</span>}
            </div>
          );
        })}
        {slots.length < SLOT_MAX && <button type="button" className="btn ghost sm" onClick={add}>+ Add a time</button>}
        {problem && <p className="err" role="alert">{problem}</p>}
        <p className="fine">These times also show as busy on your halls, so artists can&apos;t request a hall during a class.</p>
      </fieldset>

      <label className="field">Monthly fee (₹)<input id={id("monthly")} name="price_monthly_inr" type="number" min={0} max={100000} required inputMode="numeric" defaultValue={c?.price_monthly_inr ?? ""} /></label>
      <label className="field">Drop-in, one class (₹)<input id={id("dropin")} name="price_dropin_inr" type="number" min={0} max={100000} inputMode="numeric" placeholder="No drop-ins" defaultValue={c?.price_dropin_inr ?? ""} /></label>
      <label className="field">Trial class<select id={id("trial")} name="trial" value={trial} onChange={(e) => setTrial(e.target.value)}>
        <option value="free">Free trial</option><option value="paid">Paid trial</option><option value="none">No trial</option></select></label>
      {trial === "paid"
        ? <label className="field">Trial price (₹)<input id={id("trialp")} name="trial_price_inr" type="number" min={1} max={100000} required inputMode="numeric" defaultValue={c?.trial_price_inr || ""} /></label>
        : <span />}
      <label className="field">Class pack: classes<input id={id("packn")} name="pack_classes" type="number" min={2} max={100} inputMode="numeric" placeholder="Optional, e.g. 8" defaultValue={c?.pack_classes ?? ""} /></label>
      <label className="field">Class pack: price (₹)<input id={id("packp")} name="pack_price_inr" type="number" min={0} max={500000} inputMode="numeric" defaultValue={c?.pack_price_inr ?? ""} /></label>
      <label className="field">New batch starts<input id={id("start")} name="starts_on" type="date" defaultValue={c?.starts_on ?? ""} /></label>
      <label className="field">Batch ends<input id={id("end")} name="ends_on" type="date" defaultValue={c?.ends_on ?? ""} /></label>
      {!c && <label className="field w2">Show on cueD<select id={id("status")} name="status" defaultValue="active">
        <option value="active">Yes, dancers can join</option><option value="paused">Not yet (paused)</option></select></label>}
      <p className="fine w4">Leave the batch dates empty for an ongoing class. Dancers pay you directly; set your UPI or bank details under My studio → Payment details.</p>
      <div className="row w4"><PendingButton disabled={!!problem}>{c ? "Save class" : "Add class"}</PendingButton></div>
    </KeepForm>
  );
}
