import { describe, expect, it } from "vitest";
import { artistOf, goodMoveList, goodMovePrice, otherVenue, parseGoodMove, songOf } from "./import-goodmove";

// Shaped like https://goodmovestudios.in/api/getWorkshop?city=bangalore on 27 Dec 2026 (trimmed).
const ORE_PIYA = {
  id: "d8c9f700-63f7-4fe9-9120-564290484532", type: "Workshop", title: "Ore Piya Masterclass Workshop",
  image_portrait: "https://storage.googleapis.com/cityvibe/51c49c85-b601-4013-b2e9-9ac2e30c5576.png",
  start_time: "2027-01-09T09:30:00Z", duration_min: "180", video_url: null, enabled: true, booking_status: "open",
  description: "Beginner friendly Ore Piya Masterclass with Sanchali Gupta", location_name: "Good Move Studios, Koramangala", city_slug: "bangalore",
  tickets: [
    { name: "Offer Fee (first 10 slots)", price: 999, discounted_price: 899, enabled: true, capacity: 15, passes_sold: 0 },
    { name: "Regular Fee", price: 999, discounted_price: null, enabled: true, capacity: 10, passes_sold: 0 },
    { name: "Combo (Ore Piya & Alfaaz)", price: 1900, discounted_price: 1499, enabled: true, capacity: 10, passes_sold: 0 },
  ],
};
const BINDAAS = {
  ...ORE_PIYA, id: "0c1d2e3f-4a5b-4c6d-8e7f-901234567890", title: "Bindaas Dance Workshop", description: "Daniel bringing Bindaas to BLR!!",
  location_name: "Dhurii Academy of Art, Domlur", duration_min: "120", start_time: "2027-01-09T10:30:00Z",
  video_url: "https://storage.googleapis.com/cityvibe/9d707c36-a43d-4c46-96ad-39b265ee9073.mp4",
  tickets: [
    { name: "Combo (Bindaas & Appadi Podu)", price: 1800, discounted_price: 1499, enabled: true, capacity: 10, passes_sold: 1 },
    { name: "Offer Fee (first 10 slots)", price: 899, discounted_price: 799, enabled: true, capacity: 10, passes_sold: 2 },
    { name: "Regular Fee", price: 899, discounted_price: null, enabled: true, capacity: 15, passes_sold: 0 },
  ],
};

describe("Good Move import", () => {
  it("reads the list out of the API answer", () => {
    expect(goodMoveList({ success: true, data: { data: [ORE_PIYA] } })).toHaveLength(1);
    expect(goodMoveList({ success: false })).toBeNull();
  });
  it("takes the song from the title and the artist from the description", () => {
    expect(songOf("Ore Piya Masterclass Workshop")).toBe("Ore Piya");
    expect(songOf("Thaalam Trip Bharatanatyam Workshop")).toBe("Thaalam Trip");
    expect(songOf("Alfaaz Semiclassical Workshop")).toBe("Alfaaz");
    expect(songOf("Appadi Podu Dance Workshop")).toBe("Appadi Podu");
    expect(artistOf("Beginner friendly Ore Piya Masterclass with Sanchali Gupta")).toBe("Sanchali Gupta");
    expect(artistOf("Daniel bringing Bindaas to BLR!!")).toBe("Daniel");
    expect(artistOf("Aiswarya Rashmi bringing a Bharatanatyam Choreo on Thaalam Trip!")).toBe("Aiswarya Rashmi");
    expect(artistOf("Beginner friendly Semiclassical Workshop on Alfaaz with Sanchali!")).toBe("Sanchali");
    expect(artistOf("A fun evening of dance")).toBeNull();
  });
  it("prices from the regular ticket, early bird from the offer, spots from the single tickets", () => {
    expect(goodMovePrice(ORE_PIYA.tickets)).toEqual({ price_inr: 999, price_tiers: [{ label: "Early bird", price_inr: 899, seats: 10 }], capacity: 25, seats_filled: 0 });
    expect(goodMovePrice(BINDAAS.tickets)).toEqual({ price_inr: 899, price_tiers: [{ label: "Early bird", price_inr: 799, seats: 10 }], capacity: 25, seats_filled: 3 });
    expect(goodMovePrice([{ name: "Regular Fee", price: 500, enabled: true, capacity: 20, passes_sold: 25 }])).toEqual({ price_inr: 500, price_tiers: null, capacity: 20, seats_filled: 20 });
    expect(goodMovePrice([])).toEqual({ price_inr: null, price_tiers: null, capacity: null, seats_filled: 0 });
  });
  it("names a venue that isn't Good Move's own", () => {
    expect(otherVenue("Good Move Studios, Koramangala")).toBeNull();
    expect(otherVenue("Dhurii Academy of Art, Domlur")).toBe("Dhurii Academy of Art, Domlur");
  });
  it("turns open workshops into sessions", () => {
    const [a, b] = parseGoodMove([ORE_PIYA, BINDAAS, { ...ORE_PIYA, booking_status: "closed" }, { ...ORE_PIYA, enabled: false }, { ...ORE_PIYA, id: "x" }]);
    expect(parseGoodMove([ORE_PIYA, BINDAAS, { ...ORE_PIYA, booking_status: "closed" }])).toHaveLength(2);
    expect(a).toMatchObject({
      key: "goodmove:d8c9f700-63f7-4fe9-9120-564290484532", artist: "Sanchali Gupta", song: "Ore Piya", starts_at: "2027-01-09T09:30:00.000Z",
      duration_minutes: 180, price_inr: 999, capacity: 25, seats_filled: 0,
      url: "https://goodmovestudios.in/workshop/d8c9f700-63f7-4fe9-9120-564290484532",
      poster_url: "https://storage.googleapis.com/cityvibe/51c49c85-b601-4013-b2e9-9ac2e30c5576.png", video_url: null,
    });
    expect(b).toMatchObject({ artist: "Daniel", song: "Bindaas (at Dhurii Academy of Art, Domlur)", duration_minutes: 120, video_url: BINDAAS.video_url });
    expect(parseGoodMove("nope")).toEqual([]);
    const alfaaz = { ...ORE_PIYA, id: "1c1d2e3f-4a5b-4c6d-8e7f-901234567890", title: "Alfaaz Semiclassical Workshop", description: "Beginner friendly Semiclassical Workshop on Alfaaz with Sanchali!" };
    expect(parseGoodMove([ORE_PIYA, alfaaz])[1].artist).toBe("Sanchali Gupta");
  });
});
