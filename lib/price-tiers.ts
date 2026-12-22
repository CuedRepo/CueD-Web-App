// Price tiers: early bird, phase 1, phase 2… (migration 0044, workshops.price_tiers). Pure, so it's safe to unit test.
//
// A workshop's price_inr is its regular price, the one that applies once every tier has run out. price_tiers lists
// the cheaper phases before it, in order. A tier holds while both of its limits hold:
//   seats  the first N spots in total (counting every spot filled, not only this tier's), e.g. "first 10"
//   until  its last day (YYYY-MM-DD, Bengaluru), e.g. early bird till 5 Jan
// A tier with neither limit holds until the studio takes it off (imports do that when the studio's site changes).
// The price dancers pay now is the first tier that still holds, else price_inr.

export type PriceTier = { label: string; price_inr: number; seats?: number | null; until?: string | null };

export const MAX_TIERS = 4;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Clean tiers from the database or a JSON body; anything malformed is dropped. Null when there are none. */
export function parseTiers(v: unknown): PriceTier[] | null {
  if (!Array.isArray(v)) return null;
  const out: PriceTier[] = [];
  for (const t of v.slice(0, MAX_TIERS)) {
    if (!t || typeof t !== "object") continue;
    const r = t as Record<string, unknown>;
    const price = Number(r.price_inr);
    if (!Number.isFinite(price) || price < 0) continue;
    const seats = r.seats == null || r.seats === "" ? null : Math.round(Number(r.seats));
    const until = typeof r.until === "string" && DAY.test(r.until) ? r.until : null;
    out.push({
      label: (typeof r.label === "string" && r.label.trim() ? r.label.trim() : out.length ? `Phase ${out.length + 1}` : "Early bird").slice(0, 40),
      price_inr: Math.round(price),
      ...(seats != null && Number.isFinite(seats) && seats > 0 ? { seats } : {}),
      ...(until ? { until } : {}),
    });
  }
  return out.length ? out : null;
}

/** When a tier's last day ends: midnight after it, Bengaluru time. */
const untilEnd = (day: string) => Date.parse(`${day}T23:59:59.999+05:30`);

const holds = (t: PriceTier, filled: number, now: number) =>
  (t.seats == null || filled < t.seats) && (t.until == null || now <= untilEnd(t.until));

export type PriceNow = {
  /** What a dancer pays now (before the convenience fee), or null for "TBA". */
  price: number | null;
  /** The tier that sets it, or null when the regular price applies. */
  tier: PriceTier | null;
  /** Spots left at this tier's price, when it has a spot limit. */
  seatsLeft: number | null;
  /** The price after this tier, when it's different. */
  next: { label: string; price: number } | null;
};

type Priced = { price_inr: number | null; price_tiers?: unknown; seats_filled?: number | null };

export function priceNow(w: Priced, now = Date.now()): PriceNow {
  const tiers = parseTiers(w.price_tiers) ?? [];
  const filled = Math.max(0, w.seats_filled ?? 0);
  const i = tiers.findIndex((t) => holds(t, filled, now));
  if (i < 0) return { price: w.price_inr, tier: null, seatsLeft: null, next: null };
  const tier = tiers[i];
  // The next price: the next tier that can still apply (a later date or more spots), else the regular price.
  const later = tiers.slice(i + 1).find((t) => (t.seats == null || t.seats > filled) && (t.until == null || now <= untilEnd(t.until)));
  const nextPrice = later ? { label: later.label, price: later.price_inr } : w.price_inr != null ? { label: "Regular", price: w.price_inr } : null;
  return {
    price: tier.price_inr,
    tier,
    seatsLeft: tier.seats != null ? tier.seats - filled : null,
    next: nextPrice && nextPrice.price !== tier.price_inr ? nextPrice : null,
  };
}

const SHORT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/**
 * Whether the tier price is about to go: 5 or fewer spots left at it (once some are taken), or its last day is
 * today or tomorrow. The card then shows the line in the accent colour as a nudge.
 */
export function tierUrgent(p: PriceNow, now = Date.now()): boolean {
  if (!p.tier || !p.next) return false;
  if (p.seatsLeft != null && p.seatsLeft <= 5 && p.seatsLeft < (p.tier.seats ?? 0)) return true;
  return p.tier.until != null && untilEnd(p.tier.until) - now <= 2 * 86_400_000;
}

const dayWord = (day: string, now: number) => {
  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const tomorrow = new Date(now + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return day === today ? "today" : day === tomorrow ? "tomorrow" : SHORT.format(new Date(`${day}T12:00:00+05:30`));
};

/**
 * The card's line under the price: "Early bird · 4 left · then ₹1,000" or "Early bird till 5 Jan · then ₹1,000".
 * When the price is about to go (tierUrgent): "Only 3 left at this price · then ₹1,000" or "Early bird ends tomorrow".
 */
export function tierNote(p: PriceNow, now = Date.now()): string | null {
  if (!p.tier) return null;
  const then = p.next ? ` · then ₹${p.next.price.toLocaleString("en-IN")}` : "";
  if (tierUrgent(p, now)) {
    if (p.seatsLeft != null && p.seatsLeft <= 5 && p.seatsLeft < (p.tier.seats ?? 0)) return `Only ${p.seatsLeft} left at this price${then}`;
    return `${p.tier.label} ends ${dayWord(p.tier.until!, now)}${then}`;
  }
  const until = p.tier.until ? ` till ${SHORT.format(new Date(`${p.tier.until}T12:00:00+05:30`))}` : "";
  const bits = [`${p.tier.label}${until}`];
  // Nothing filled yet (or a studio site that doesn't say): "first 10" rather than a countdown.
  if (p.seatsLeft != null) bits.push(p.seatsLeft === p.tier.seats ? `first ${p.tier.seats}` : `${p.seatsLeft} left`);
  return bits.join(" · ") + then;
}

/**
 * Tiers from the workshop form: rows tier_label_N, tier_price_N, tier_seats_N, tier_until_N (N = 1…MAX_TIERS).
 * Undefined when the form has no tier fields (older forms, API callers), so saving leaves the column alone.
 */
export function tiersFromForm(raw: Record<string, unknown>): { tiers: PriceTier[] | null } | { error: string } | undefined {
  if (Array.isArray(raw.price_tiers)) return { tiers: parseTiers(raw.price_tiers) };
  if (raw.price_tiers === null) return { tiers: null };
  const s = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : raw[k] == null ? "" : String(raw[k]).trim());
  let seen = raw.had_tiers !== undefined;
  const rows: PriceTier[] = [];
  for (let n = 1; n <= MAX_TIERS; n++) {
    const price = s(`tier_price_${n}`), seats = s(`tier_seats_${n}`), until = s(`tier_until_${n}`), label = s(`tier_label_${n}`);
    if (price || seats || until) seen = true;
    if (!price) {
      if (seats || until) return { error: `Price tier ${n}: add its price, or clear the row.` };
      continue;
    }
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0 || Math.round(p) !== p) return { error: `Price tier ${n}: the price must be a whole number.` };
    const st = seats ? Number(seats) : null;
    if (st != null && (!Number.isInteger(st) || st < 1)) return { error: `Price tier ${n}: spots must be 1 or more.` };
    if (until && !DAY.test(until)) return { error: `Price tier ${n}: pick a last day.` };
    if (st == null && !until) return { error: `Price tier ${n}: give it a limit (first how many spots, or a last day).` };
    rows.push({ label: (label || (rows.length ? `Phase ${rows.length + 1}` : "Early bird")).slice(0, 40), price_inr: p, ...(st != null ? { seats: st } : {}), ...(until ? { until } : {}) });
  }
  if (!seen) return undefined;
  return { tiers: rows.length ? rows : null };
}
