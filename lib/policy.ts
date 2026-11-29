// Refund policy wording, shared by the server, the booking sheet, studio pages and the dashboards.

export const POLICY_PRESETS = ["no_refunds", "24h_full", "48h_full", "custom"] as const;
export type PolicyPreset = (typeof POLICY_PRESETS)[number];
export const POLICY_MAX = 1500;

const fullRefund = (hours: number) =>
  `Cancel at least ${hours} hours before the workshop for a full refund of the workshop price. No refunds after that or for no-shows.`;

export const PRESET_TEXT: Record<Exclude<PolicyPreset, "custom">, string> = {
  no_refunds: "Bookings can't be refunded or transferred once confirmed.",
  "24h_full": fullRefund(24),
  "48h_full": fullRefund(48),
};

export const PRESET_LABEL: Record<PolicyPreset, string> = {
  no_refunds: "No refunds",
  "24h_full": "Full refund up to 24 hours before",
  "48h_full": "Full refund up to 48 hours before",
  custom: "Write my own",
};

/** cueD's default when a studio hasn't set a policy. */
export const DEFAULT_POLICY = `${PRESET_TEXT.no_refunds} The convenience fee isn't refundable.`;

export const isPreset = (v: unknown): v is PolicyPreset => (POLICY_PRESETS as readonly unknown[]).includes(v);

/** The policy text a dancer sees and agrees to for this studio. */
export function policyText(s: { refund_policy_preset?: string | null; refund_policy?: string | null } | null | undefined): string {
  const preset = s?.refund_policy_preset;
  if (preset === "custom") return s?.refund_policy?.trim() || DEFAULT_POLICY;
  if (preset === "no_refunds" || preset === "24h_full" || preset === "48h_full") return PRESET_TEXT[preset];
  return DEFAULT_POLICY;
}

/** Cleans a preset + custom text pair from a form or API body. Unknown presets become null (cueD default). */
export function normalizePolicy(preset: unknown, text: unknown): { refund_policy_preset: PolicyPreset | null; refund_policy: string | null } {
  const p = isPreset(preset) ? preset : null;
  const t = p === "custom" ? String(text ?? "").trim().slice(0, POLICY_MAX) || null : null;
  return { refund_policy_preset: p, refund_policy: t };
}
