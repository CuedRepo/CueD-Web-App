"use client";

import { useState } from "react";
import { AGE_GROUPS, classWhen, planOptions } from "@/lib/regulars";
import { fmtDay, fmtINR } from "@/lib/format";
import { WEEKDAYS, WEEKDAY_NAMES, fmtClock } from "@/lib/venues";
import type { PublicClass } from "@/lib/regulars-public";
import { JoinSheet, type JoinClass } from "./JoinSheet";

/** Prices other than monthly, e.g. "Drop-in ₹450 · 8-class pack ₹4,000". */
function extras(c: PublicClass) {
  return planOptions(c).filter((p) => p.plan === "dropin" || p.plan === "pack").map((p) => `${p.label.replace(" (one class)", "")} ${fmtINR(p.amount_inr)}`).join(" · ");
}

/**
 * One studio's regular classes, as cards or a Mon–Sun timetable, with Join (the payment sheet) and Enquire on
 * WhatsApp. Join shows only on open classes with a plan that can be taken: a free trial, or any plan once the studio
 * has payment details. Studio logins see the page but can't join.
 */
export function RegularsStudio({ classes, studio, payments, whatsapp, canJoin }: {
  classes: PublicClass[]; studio: string; payments: boolean; /** The studio's WhatsApp number (digits), for Enquire. */ whatsapp: string | null; canJoin: boolean;
}) {
  const [view, setView] = useState<"class" | "week">("class");
  const [open, setOpen] = useState<PublicClass | null>(null);
  const joinable = (c: PublicClass) => canJoin && c.status === "active" && planOptions(c).some((p) => p.amount_inr === 0 || payments);
  const enquire = (c: PublicClass) => whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hi ${studio}, I found ${c.title} (${classWhen(c)}) on cueD and would like to know more.`)}` : null;
  const asJoin = (c: PublicClass): JoinClass => ({ ...c, when: classWhen(c), next: c.next });

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginTop: 24 }}>
        <nav className="seg small" aria-label="View" style={{ minWidth: 240 }}>
          <a href="#classes" role="tab" aria-selected={view === "class"} onClick={(e) => { e.preventDefault(); setView("class"); }}>By class</a>
          <a href="#classes" role="tab" aria-selected={view === "week"} onClick={(e) => { e.preventDefault(); setView("week"); }}>Week view</a>
        </nav>
        <span className="fine">You pay {studio} directly. They confirm within a day.</span>
      </div>
      {!payments && <p className="fine" style={{ color: "var(--warm)" }}>{studio} hasn&apos;t added payment details yet, so for now you can book free trials or enquire on WhatsApp.</p>}

      {view === "class" ? (
        <div className="regclasses" id="classes">
          {classes.map((c) => {
            const trial = c.trial_price_inr;
            const ask = enquire(c);
            return (
              <article key={c.id} className="panel regclass">
                <div className="regtop">
                  <div><h3>{c.title}</h3><p className="fine">{[c.style, AGE_GROUPS[c.age_group], c.hall_name].filter(Boolean).join(" · ")}</p></div>
                  <span className="pill off">{c.level}</span>
                </div>
                {c.teacher && <p className="regteacher"><b>{c.teacher.name}</b>{c.teacher.instagram && <> <a href={`https://instagram.com/${c.teacher.instagram}`} target="_blank" rel="noopener noreferrer">@{c.teacher.instagram}</a></>}</p>}
                <dl className="regfacts">
                  <div><dt>When</dt><dd>{classWhen(c)}</dd></div>
                  <div><dt>Price</dt><dd><b>{fmtINR(c.price_monthly_inr)}/month</b>{extras(c) && <small>{extras(c)}</small>}</dd></div>
                </dl>
                {c.description && <p className="fine">{c.description}</p>}
                <p className="row" style={{ margin: 0 }}>
                  <span className={`pill ${c.status === "full" ? "due" : "live"}`}>{c.status === "full" ? "Batch full" : "Open"}</span>
                  {trial != null && <span className="pill live">{trial === 0 ? "Free trial" : `Trial ${fmtINR(trial)}`}</span>}
                  {c.starts_on && c.starts_on >= new Date().toISOString().slice(0, 10) && <span className="pill off">New batch from {fmtDay(c.starts_on)}</span>}
                  {c.next && <span className="fine">Next: {fmtDay(c.next.day)}, {fmtClock(c.next.starts)}</span>}
                </p>
                <div className="row">
                  {joinable(c) && <button type="button" className="btn" onClick={() => setOpen(c)}>{trial === 0 && !payments ? "Book free trial" : "Join this class"}</button>}
                  {ask && <a className="btn ghost" href={ask} target="_blank" rel="noopener noreferrer">Enquire on WhatsApp</a>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="regweek" id="classes" role="table" aria-label={`${studio} weekly timetable`}>
          {WEEKDAYS.map((d, i) => {
            const day = classes.flatMap((c) => c.slots.filter((s) => s.weekday === i).map((s) => ({ c, s }))).sort((a, b) => a.s.starts.localeCompare(b.s.starts));
            return (
              <div key={d} role="row" className="regday">
                <b role="rowheader"><abbr title={WEEKDAY_NAMES[i]}>{d}</abbr></b>
                <div role="cell">
                  {day.length === 0 && <span className="fine">–</span>}
                  {day.map(({ c, s }) => joinable(c)
                    ? <button key={c.id + s.starts} type="button" className="regslot" onClick={() => setOpen(c)}><b>{fmtClock(s.starts)}</b>{c.title}<small>{c.teacher?.name ?? c.level}</small></button>
                    : <span key={c.id + s.starts} className="regslot"><b>{fmtClock(s.starts)}</b>{c.title}<small>{c.status === "full" ? "Batch full" : c.teacher?.name ?? c.level}</small></span>)}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {open && <JoinSheet c={asJoin(open)} studio={studio} payments={payments} onClose={() => setOpen(null)} />}
    </>
  );
}
