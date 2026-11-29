"use client";

import { useState } from "react";
import { POLICY_MAX, POLICY_PRESETS, PRESET_LABEL, policyText } from "@/lib/policy";

/**
 * Refund policy fields for a studio form: a preset picker, a text box for "Write my own", and a live preview of
 * exactly what dancers will see at checkout. Posts `refund_policy_preset` and `refund_policy`.
 */
export function PolicyEditor({ idPrefix, preset, text }: { idPrefix: string; preset: string | null | undefined; text: string | null | undefined }) {
  const [p, setP] = useState(preset ?? "");
  const [t, setT] = useState(text ?? "");
  const preview = policyText({ refund_policy_preset: p || null, refund_policy: t });
  return (
    <>
      <label className="field w2">Refund policy
        <select id={`${idPrefix}-preset`} name="refund_policy_preset" value={p} onChange={(e) => setP(e.target.value)}>
          <option value="">cueD default (no refunds)</option>
          {POLICY_PRESETS.map((k) => <option key={k} value={k}>{PRESET_LABEL[k]}</option>)}
        </select>
      </label>
      {p === "custom" && (
        <label className="field w4">Your policy
          <textarea id={`${idPrefix}-text`} name="refund_policy" value={t} onChange={(e) => setT(e.target.value)} maxLength={POLICY_MAX} required
            placeholder="For example: Cancel up to 12 hours before for a full refund. Late cancellations can move to another workshop once." />
          <span className="fine">{t.length} / {POLICY_MAX}</span>
        </label>
      )}
      <div className="w4">
        <p className="fine" style={{ marginBottom: 6 }}>Dancers see this at checkout and must tick &quot;I agree&quot;:</p>
        <div className="policy"><p>{preview}</p></div>
      </div>
    </>
  );
}
