import { describe, expect, it } from "vitest";
import { matchPrice, parseDanceInnPage, photoFromImg, priceItems, readClassLine } from "./import-danceinn";

// Shaped like danceinn.studio/workshops/bangalore/ and its Razorpay pages as seen on 2026-12-13.
const NOW = Date.parse("2026-12-11T08:00:00Z");
const img = (name: string) =>
  `<a href="https://rzp.io/rzp/x"><img decoding="async" class="attachment-medium" src="https://danceinn.studio/wp-content/uploads/2026/12/${name}-200x300.jpeg" srcset="https://danceinn.studio/wp-content/uploads/2026/12/${name}-200x300.jpeg 200w, https://danceinn.studio/wp-content/uploads/2026/12/${name}-683x1024.jpeg 683w, https://danceinn.studio/wp-content/uploads/2026/12/${name}-1365x2048.jpeg 1365w" width="200"></a>`;
const heading = (name: string, href: string) => `<h2 class="elementor-heading-title elementor-size-default"><a href="${href}">${name}</a></h2>`;
const line = (t: string) => `<li class="elementor-icon-list-item"><a href="x"><span class="elementor-icon-list-icon"><svg></svg></span> <span class="elementor-icon-list-text">${t}</span></a></li>`;

const page = `<html><body>
<h2 class="elementor-heading-title elementor-size-default">Bangalore | Upcoming Workshops</h2>
${img("Shreyas-Amin")}${heading("Shreyas Amin", "https://rzp.io/rzp/Dec-ShreyasAmin")}
<a class="elementor-button" href="https://rzp.io/rzp/Dec-ShreyasAmin"><span class="elementor-button-text">Book your Slots</span></a>
${line("Dec 13 Sun | 11 am - 1 pm | Dil Dooba")}
${img("Enette")}${heading("Enette D'Souza", "https://rzp.io/rzp/December-EnetteD&#039;Souza")}
${line("Dec 12 Sat | 5 pm - 7 pm | Darmiyaan")}
${line("Dec 13 Sun | 3 pm - 5:30 pm | Man Kunto Maula")}
${img("Shazeb")}${heading("Shazeb Sheikh", "https://rzp.io/rzp/Dec-ShazebSheikh")}
${line("Dec 20 Sunday | 7:30 pm - 9:30 pm | TBA")}
${line("Not a class line")}
</body></html>`;

describe("readClassLine", () => {
  it("reads date, start, end and song", () => {
    expect(readClassLine("Dec 13 Sun | 11 am - 1 pm | Dil Dooba")).toEqual({ month: 11, day: 13, start: 660, end: 780, song: "Dil Dooba" });
    expect(readClassLine("Dec 18 Friday | 7:30 pm - 9:30 pm | Aga Bai")).toMatchObject({ day: 18, start: 1170, end: 1290 });
    expect(readClassLine("Dec 13 Sun | 3 pm - 5:30 pm | Man Kunto Maula")).toMatchObject({ start: 900, end: 1050 });
    expect(readClassLine("Book your Slots")).toBeNull();
  });
});

describe("photoFromImg", () => {
  it("takes the biggest srcset size up to 1100 px", () => {
    expect(photoFromImg(img("Shreyas-Amin"))).toBe("https://danceinn.studio/wp-content/uploads/2026/12/Shreyas-Amin-683x1024.jpeg");
  });
});

describe("parseDanceInnPage", () => {
  const artists = parseDanceInnPage(page, NOW);
  it("finds each artist with their photo and booking link, skipping plain headings", () => {
    expect(artists.map((a) => a.name)).toEqual(["Shreyas Amin", "Enette D'Souza", "Shazeb Sheikh"]);
    expect(artists[0].photo_url).toBe("https://danceinn.studio/wp-content/uploads/2026/12/Shreyas-Amin-683x1024.jpeg");
    expect(artists[1].book_url).toBe("https://rzp.io/rzp/December-EnetteD%27Souza");
  });
  it("turns each class line into a session in Bengaluru time, with the artist's photo as the poster", () => {
    const [s] = artists[0].sessions;
    expect(s).toMatchObject({ artist: "Shreyas Amin", song: "Dil Dooba", starts_at: "2026-12-13T05:30:00.000Z", duration_minutes: 120,
      price_inr: null, url: "https://rzp.io/rzp/Dec-ShreyasAmin", poster_url: artists[0].photo_url });
    expect(artists[1].sessions.map((x) => x.duration_minutes)).toEqual([120, 150]);
    expect(artists[2].sessions[0].song).toBe("TBA");
  });
  it("keys a session by artist and start time, so a TBA song can be named later", () => {
    expect(artists[2].sessions[0].key).toBe("danceinn:shazeb-sheikh:2026-12-20T14:00");
  });
});

describe("prices", () => {
  const rzp = `{"payment_page_items":[{"id":"ppi_1","item":{"id":"item_1","active":true,"name":"Dil Dooba By Shreyas Amin On Dec 13 At 11am","description":"","amount":110000,"unit_amount":110000,"currency":"INR"},"quantity_available":60},{"id":"ppi_2","item":{"id":"item_2","active":true,"name":"Service Fee","description":"","amount":10000,"unit_amount":10000,"currency":"INR"}}]}`;
  it("reads item prices in rupees and leaves out fees", () => {
    expect(priceItems(rzp)).toEqual([{ name: "Dil Dooba By Shreyas Amin On Dec 13 At 11am", price_inr: 1100 }]);
  });
  it("matches by song, else a single or shared price, else none", () => {
    const two = [{ name: "Darmiyaan By Enette On Dec 12", price_inr: 1200 }, { name: "Alfaaz By Enette On Dec 13", price_inr: 1000 }];
    expect(matchPrice("Alfaaz", two)).toBe(1000);
    expect(matchPrice("TBA", two)).toBeNull();
    expect(matchPrice("TBA", [{ name: "Combo", price_inr: 900 }])).toBe(900);
    expect(matchPrice("Something", [{ name: "A", price_inr: 800 }, { name: "B", price_inr: 800 }])).toBe(800);
    expect(matchPrice("Dil Dooba", [])).toBeNull();
  });
});
