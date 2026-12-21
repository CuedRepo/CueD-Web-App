import { MAX_TIERS, type PriceTier } from "@/lib/price-tiers";

/**
 * Early bird / phase prices on the workshop form (lib/price-tiers.ts tiersFromForm). Each row is one cheaper phase
 * before the regular price, in order; a row holds for the first N spots, until a last day, or both.
 */
export function PriceTiersField({ tiers }: { tiers: PriceTier[] | null }) {
  const rows = Array.from({ length: MAX_TIERS }, (_, i) => tiers?.[i] ?? null);
  return (
    <details className="w4" open={!!tiers?.length}>
      <summary>Early bird and phase prices (optional)</summary>
      {/* Lets a save with every row cleared remove the tiers. */}
      {tiers?.length ? <input type="hidden" name="had_tiers" value="1" /> : null}
      <div className="tiers">
        <p className="fine">Cheaper prices before the regular price above, in order. Each one holds for the first so many spots in total, until its last day, or both. Dancers see the price that holds now, like &ldquo;Early bird · 4 left · then ₹1,000&rdquo;.</p>
        {rows.map((t, i) => {
          const n = i + 1;
          return (
            <div key={n} style={{ display: "contents" }}>
              <label className="field">Name<input name={`tier_label_${n}`} placeholder={n === 1 ? "Early bird" : `Phase ${n}`} maxLength={40} defaultValue={t?.label ?? ""} /></label>
              <label className="field">Price ₹<input name={`tier_price_${n}`} type="number" min="0" defaultValue={t?.price_inr ?? ""} /></label>
              <label className="field">First … spots<input name={`tier_seats_${n}`} type="number" min="1" defaultValue={t?.seats ?? ""} /></label>
              <label className="field">Last day<input name={`tier_until_${n}`} type="date" defaultValue={t?.until ?? ""} /></label>
            </div>
          );
        })}
      </div>
    </details>
  );
}
