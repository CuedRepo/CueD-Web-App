"use client";

import { useState } from "react";
import { saveHours } from "@/app/dashboard/halls/actions";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { HALF_HOURS, WEEKDAY_NAMES, WEEKDAYS, copyMondayToWeekdays, fmtClock, toMinutes, validateWeek, type HallHours } from "@/lib/venues";

/**
 * A hall's weekly open hours: one row per day, Closed or one or more from–to ranges in 30-minute steps, and a button
 * to copy Monday to Tuesday–Friday. The whole week is sent as JSON and saved in one go (set_hall_hours).
 */
export function HoursEditor({ hallId, initial }: { hallId: string; initial: HallHours[] }) {
  const [week, setWeek] = useState<HallHours[]>(initial);
  const [copied, setCopied] = useState(false);
  const check = validateWeek(week);
  const problem = "error" in check ? check.error : "";

  const update = (next: HallHours[]) => { setWeek(next); setCopied(false); };
  const ofDay = (d: number) => week.map((h, i) => ({ h, i })).filter(({ h }) => h.weekday === d);

  function addRange(d: number) {
    const last = ofDay(d).map(({ h }) => toMinutes(h.closes) ?? 0).sort((a, b) => b - a)[0];
    const opens = last == null ? 600 : Math.min(last, 1380);
    const closes = last == null ? 1200 : Math.min(opens + 120, 1440);
    update([...week, { weekday: d, opens: HALF_HOURS[opens / 30], closes: HALF_HOURS[closes / 30] }]);
  }
  const setAt = (i: number, k: "opens" | "closes", v: string) => update(week.map((h, j) => (j === i ? { ...h, [k]: v } : h)));
  const removeAt = (i: number) => update(week.filter((_, j) => j !== i));
  const setClosed = (d: number, closed: boolean) => (closed ? update(week.filter((h) => h.weekday !== d)) : addRange(d));

  return (
    <KeepForm action={saveHours} className="hoursedit">
      <input type="hidden" name="hall_id" value={hallId} />
      <input type="hidden" name="hours_json" value={JSON.stringify(week)} />
      {WEEKDAYS.map((short, d) => {
        const ranges = ofDay(d);
        return (
          <fieldset key={d} className="hoursrow">
            <legend><abbr title={WEEKDAY_NAMES[d]}>{short}</abbr></legend>
            <label className="hoursclosed"><input type="checkbox" checked={ranges.length === 0} onChange={(e) => setClosed(d, e.target.checked)} /> Closed</label>
            <div className="hoursranges">
              {ranges.map(({ h, i }, n) => (
                <span key={i} className="hoursrange">
                  <select aria-label={`${WEEKDAY_NAMES[d]} range ${n + 1} opens`} value={h.opens} onChange={(e) => setAt(i, "opens", e.target.value)}>
                    {HALF_HOURS.slice(0, -1).map((t) => <option key={t} value={t}>{fmtClock(t)}</option>)}
                  </select>
                  <span aria-hidden="true">–</span>
                  <select aria-label={`${WEEKDAY_NAMES[d]} range ${n + 1} closes`} value={h.closes} onChange={(e) => setAt(i, "closes", e.target.value)}>
                    {HALF_HOURS.slice(1).map((t) => <option key={t} value={t}>{t === "24:00" ? "12 AM (midnight)" : fmtClock(t)}</option>)}
                  </select>
                  <button type="button" className="btn ghost sm" onClick={() => removeAt(i)} aria-label={`Remove ${WEEKDAY_NAMES[d]} ${fmtClock(h.opens)} to ${fmtClock(h.closes)}`}>✕</button>
                </span>
              ))}
              {ranges.length > 0 && ranges.length < 6 && <button type="button" className="btn ghost sm" onClick={() => addRange(d)}>+ Add hours</button>}
            </div>
          </fieldset>
        );
      })}
      {problem && <p className="err" role="alert">{problem}</p>}
      <div className="row">
        <button type="button" className="btn ghost" onClick={() => { update(copyMondayToWeekdays(week)); setCopied(true); }} disabled={!ofDay(0).length}>Copy Monday to all weekdays</button>
        <PendingButton className="btn" disabled={!!problem}>Save hours</PendingButton>
      </div>
      <p className="ok" role="status" aria-live="polite">{copied ? "Copied Monday to Tuesday–Friday. Save to keep it." : ""}</p>
    </KeepForm>
  );
}
