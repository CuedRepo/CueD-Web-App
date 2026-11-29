import { cleanCode } from "./coupons";

export type CouponInsert = {
  code: string; kind: "percent" | "flat"; value: number; max_discount_inr: number | null; min_order_inr: number | null;
  valid_from: string | null; valid_until: string | null; max_uses: number | null; max_uses_per_email: number | null; workshop_ids: string[] | null;
};

const int = (v: unknown) => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Math.floor(Number(s));
  return Number.isFinite(n) ? n : NaN;
};
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);

/**
 * Reads the "new coupon" form. Dates are Bengaluru days: valid from the start of the first day to the end of
 * the last. `allowedWorkshops` limits picked workshops to the studio's own.
 */
export function parseCouponForm(fd: FormData, allowedWorkshops: string[]): { ok: true; row: CouponInsert } | { ok: false; error: string } {
  const code = cleanCode(fd.get("code"));
  if (code.length < 3) return { ok: false, error: "Codes need 3 to 20 letters or numbers, like DANCE20." };
  const kind = fd.get("kind") === "flat" ? "flat" : "percent";
  const value = int(fd.get("value"));
  if (value == null || Number.isNaN(value)) return { ok: false, error: "Enter how much off." };
  if (kind === "percent" && (value < 1 || value > 90)) return { ok: false, error: "Percent off must be between 1 and 90." };
  if (kind === "flat" && value < 1) return { ok: false, error: "Rupees off must be more than 0." };
  const nums = { max_discount_inr: int(fd.get("max_discount_inr")), min_order_inr: int(fd.get("min_order_inr")), max_uses: int(fd.get("max_uses")), max_uses_per_email: int(fd.get("max_uses_per_email")) };
  for (const [k, n] of Object.entries(nums)) {
    if (Number.isNaN(n) || (n != null && n < (k === "min_order_inr" ? 0 : 1))) return { ok: false, error: "Limits must be whole numbers above 0 (or left empty)." };
  }
  const from = day(fd.get("valid_from")), until = day(fd.get("valid_until"));
  if (from && until && until < from) return { ok: false, error: "The end date is before the start date." };
  const pick = fd.get("scope") === "some";
  const ids = pick ? fd.getAll("workshop_ids").map(String).filter((id) => allowedWorkshops.includes(id)) : [];
  if (pick && ids.length === 0) return { ok: false, error: "Pick at least one workshop, or choose All workshops." };
  return {
    ok: true,
    row: {
      code, kind, value,
      max_discount_inr: kind === "percent" ? nums.max_discount_inr : null,
      min_order_inr: nums.min_order_inr || null,
      valid_from: from ? `${from}T00:00:00+05:30` : null,
      valid_until: until ? `${until}T23:59:59+05:30` : null,
      max_uses: nums.max_uses,
      max_uses_per_email: nums.max_uses_per_email,
      workshop_ids: pick ? ids : null,
    },
  };
}
