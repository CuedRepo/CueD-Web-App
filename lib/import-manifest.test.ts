import { describe, expect, it } from "vitest";
import { isComboSession, manifestList, manifestPrice, manifestSong, parseManifest } from "./import-manifest";

// Shaped like https://manifest.twinmenot.com/api/workshops-public?type=workshop on 27 Dec 2026 (trimmed).
const tiers = [{ price: "850", tier_name: "Phase 1", tier_seats: 10 }, { price: "950", tier_name: "Phase 2", tier_seats: "70" }, { price: "1100", tier_name: "OTS", tier_seats: "20" }];
const PRATEEK = {
  id: 480, title: "3 Workshops", artist_name: "Prateek Aneja", is_active: true, event_type: "workshop",
  image_url: "https://yxtirfimfodossyoexen.supabase.co/storage/v1/object/public/workshop-posters/1.webp", razorpay_link: "https://rzp.io/rzp/abc",
  workshop_sessions: [
    { id: 827, session_title: "Bardaasht Workshop ", date: "2027-01-02T14:00:00+00:00", duration_minutes: 120, total_seats: 100, seats_sold: 3, is_active: true, use_tiered_pricing: true, pricing_tiers: tiers },
    { id: 832, session_title: "Combo - Bardaasht x Shikdum", date: "2027-01-02T14:00:00+00:00", total_seats: 20, seats_sold: 1, is_active: true, cost: "1600", use_tiered_pricing: false, pricing_tiers: null },
    { id: 833, session_title: "All 3 Workshops ", date: "2027-01-02T14:00:00+00:00", total_seats: 10, seats_sold: 0, is_active: true, cost: "2250", use_tiered_pricing: false },
  ],
};
const KIRAN = {
  id: 471, title: "Ji Ji Re Ji Workshop", artist_name: "Kiran J & Team Local", is_active: true, event_type: "workshop", image_url: "", razorpay_link: null,
  workshop_sessions: [{ id: 818, session_title: "Ji Ji Re Ji Workshop", date: "2027-01-10T12:30:00+00:00", duration_minutes: 180, total_seats: 100, seats_sold: 53, is_active: true, use_tiered_pricing: true,
    youtube_link: "https://youtu.be/xyz",
    pricing_tiers: [{ price: "1100", tier_name: "Phase 1", tier_seats: "20" }, { price: "1300", tier_name: "Phase 2", tier_seats: "60" }, { price: "1500", tier_name: "Phase 3", tier_seats: "20" }] }],
};
const QAYDE = (id: number, sid: number) => ({ id, title: "Qayde Se Workshop ", artist_name: "Twin Me Not", is_active: true, event_type: "workshop",
  workshop_sessions: [{ id: sid, session_title: "Qayde Se Workshop", date: "2027-01-16T07:30:00+00:00", duration_minutes: 120, total_seats: 100, seats_sold: 0, is_active: true, pricing_tiers: tiers }] });

describe("Manifest import", () => {
  it("reads the list out of the API answer", () => {
    expect(manifestList({ workshops: [PRATEEK], extraHeroes: [] })).toHaveLength(1);
    expect(manifestList({ error: "x" })).toBeNull();
  });
  it("tidies song names and spots combo passes", () => {
    expect(manifestSong("Bardaasht Workshop ")).toBe("Bardaasht");
    expect(manifestSong("Aaj Jaane Ki (Chair Choreography Workshop)")).toBe("Aaj Jaane Ki (Chair Choreography)");
    expect(isComboSession("Combo - Bardaasht x Shikdum")).toBe(true);
    expect(isComboSession("All 3 Workshops ")).toBe(true);
    expect(isComboSession("Bulleya Workshop")).toBe(false);
  });
  it("makes phases from the tiers, without the on-the-spot price", () => {
    expect(manifestPrice({ pricing_tiers: tiers })).toEqual({ price_inr: 950, price_tiers: [{ label: "Phase 1", price_inr: 850, seats: 10 }] });
    expect(manifestPrice(KIRAN.workshop_sessions[0])).toEqual({ price_inr: 1500, price_tiers: [{ label: "Phase 1", price_inr: 1100, seats: 20 }, { label: "Phase 2", price_inr: 1300, seats: 80 }] });
    expect(manifestPrice({ cost: "1600", use_tiered_pricing: false })).toEqual({ price_inr: 1600, price_tiers: null });
  });
  it("turns each class into a session, once", () => {
    const out = parseManifest([PRATEEK, KIRAN, QAYDE(479, 826), QAYDE(484, 837), { ...KIRAN, id: 1, is_active: false }]);
    expect(out.map((s) => s.key)).toEqual(["manifest:827", "manifest:818", "manifest:826"]);
    expect(out[0]).toMatchObject({ artist: "Prateek Aneja", song: "Bardaasht", starts_at: "2027-01-02T14:00:00.000Z", duration_minutes: 120, price_inr: 950,
      capacity: 100, seats_filled: 3, url: "https://rzp.io/rzp/abc", poster_url: PRATEEK.image_url, video_url: null });
    expect(out[1]).toMatchObject({ artist: "Kiran J & Team Local", song: "Ji Ji Re Ji", seats_filled: 53, url: "https://manifest.twinmenot.com/workshops", poster_url: null, video_url: "https://youtu.be/xyz" });
    expect(parseManifest(null)).toEqual([]);
    const aanchal = (id: number, name: string) => ({ ...QAYDE(id, id), artist_name: name, workshop_sessions: [{ ...QAYDE(id, id).workshop_sessions[0], session_title: `Song ${id}` }] });
    expect(parseManifest([aanchal(1, "Aanchal Chandna"), aanchal(2, "Aanchal")]).map((s) => s.artist)).toEqual(["Aanchal Chandna", "Aanchal Chandna"]);
  });
});
