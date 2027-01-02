import { describe, expect, it } from "vitest";
import { artistFromTitle, eventLinks, parseEventPage, posterFromPage, readTime } from "./import-vins";
import { ticketRows } from "./import-vins";

// Shaped like Vins's Wix pages as seen on 2026-12-11 (facts and the event image; no descriptions are kept).
const NOW = Date.parse("2026-12-11T08:00:00Z");
const ADDRESS = `<p>Vin's Dance Company, 4th Block, Koramangala, Bengaluru, Karnataka 560034, India</p>`;
const ticket = (name: string, price: string, fee: string) =>
  `<div><span>${name}</span><div><span>Price</span><span>&#x20B9;${price}</span><span>+&#x20B9;${fee} service fee</span></div></div>`;

const sahil = `<html><head><title>Sahil-dec | Vins Dance Co</title>
<meta property="og:title" content="Sahil-dec | Vins Dance Co"/>
<meta property="og:description" content="12th dec 4pm - mithe ras se 6pm - jiya jale 8pm - vadhaavo re"/>
<script>window.x = {"name":"Not a row, 12th, 9pm"}</script></head><body>
<h1>Sahil-dec</h1><p>12 Dec 2026, 12:00 am – 12:59 pm</p>${ADDRESS}
${ticket("Mithe ras se, 12th,4pm", "850.00", "21.25")}
${ticket("Vadhaavo re, 12th,8pm", "850.00", "21.25")}
${ticket("Jiya jale, 12th,6pm", "850.00", "21.25")}
</body></html>`;

const abhi = `<html><head><meta property="og:title" content="Abhi dec | Vins Dance Co"/>
<meta property="og:description" content="12th dec 1pm - sawarloon 3pm - alfaaz 13th dec 12pm - Mahiya 2pm - arz kiya hain"/></head><body>
${ADDRESS}
${ticket("Sawarloon, 12th dec, 1pm", "950.00", "23.75")}
${ticket("Alfaaz, 12th dec, 3pm", "950.00", "23.75")}
${ticket("Mahiya, sunday, 12pm", "950.00", "23.75")}
${ticket("arz kiya hain, sunday, 2pm", "1,000.00", "25.00")}
</body></html>`;

describe("eventLinks", () => {
  it("lists each event slug once, relative or absolute", () => {
    const html = `<a href="https://www.vinsdanceco.com/events/sahil-dec">Buy Tickets</a>
      <a href="/events/abhi-dec?lang=en">x</a><a href="https://www.vinsdanceco.com/events/sahil-dec">Details</a><a href="/book-online">no</a>`;
    expect(eventLinks(html)).toEqual(["sahil-dec", "abhi-dec"]);
  });
});

describe("artistFromTitle", () => {
  it("drops months, years and event words", () => {
    expect(artistFromTitle("Sahil-dec | Vins Dance Co")).toBe("Sahil");
    expect(artistFromTitle("nandini pillai dec")).toBe("Nandini Pillai");
    expect(artistFromTitle("DMK DEC")).toBe("DMK");
    expect(artistFromTitle("Pravin agawane intensive march")).toBe("Pravin Agawane");
    expect(artistFromTitle("simran jat nov")).toBe("Simran Jat");
  });
});

describe("readTime", () => {
  it("reads 12-hour times", () => {
    expect(readTime("4pm")).toBe(16 * 60);
    expect(readTime("12pm")).toBe(12 * 60);
    expect(readTime("12 am")).toBe(0);
    expect(readTime("4.30 p.m.")).toBe(16 * 60 + 30);
    expect(readTime("16:00")).toBeNull();
  });
});

describe("parseEventPage", () => {
  it("makes one session per ticket row, in time order, in Bengaluru time", () => {
    const e = parseEventPage(sahil, "sahil-dec", NOW);
    expect(e.skipped).toBeUndefined();
    expect(e.sessions.map((s) => [s.song, s.starts_at, s.duration_minutes, s.price_inr])).toEqual([
      ["Mithe Ras Se", "2026-12-12T10:30:00.000Z", 120, 850],
      ["Jiya Jale", "2026-12-12T12:30:00.000Z", 120, 850],
      ["Vadhaavo Re", "2026-12-12T14:30:00.000Z", 120, 850],
    ]);
    expect(e.sessions[0]).toMatchObject({ artist: "Sahil", key: "vins:sahil-dec:mithe-ras-se", url: "https://www.vinsdanceco.com/events/sahil-dec" });
  });

  it("puts weekday rows on the first such day from the dated rows, and reads prices with commas", () => {
    const e = parseEventPage(abhi, "abhi-dec", NOW);
    expect(e.sessions.map((s) => [s.song, s.starts_at, s.price_inr])).toEqual([
      ["Sawarloon", "2026-12-12T07:30:00.000Z", 950],
      ["Alfaaz", "2026-12-12T09:30:00.000Z", 950],
      ["Mahiya", "2026-12-13T06:30:00.000Z", 950], // Sunday 13 Dec, 12 pm
      ["Arz Kiya Hain", "2026-12-13T08:30:00.000Z", 1000],
    ]);
  });

  it("skips Chennai events and events with no tickets on sale", () => {
    const chennai = `<meta property="og:title" content="ronak and harshit | Vins Dance Co"/><p>Chennai, 31, Warren Rd, Mylapore, Chennai</p>${ticket("Desi boys, 2nd nov, 1pm", "800.00", "20.00")}`;
    expect(parseEventPage(chennai, "ronak-and-harshit", NOW)).toMatchObject({ sessions: [], skipped: "not in Bengaluru" });
    const past = `<meta property="og:title" content="nandini pillai dec | Vins Dance Co"/>${ADDRESS}<p>Tickets are not on sale</p>`;
    expect(parseEventPage(past, "nandini-pillai-dec", NOW)).toMatchObject({ sessions: [], skipped: "no tickets on sale" });
  });

  it("turns dashes in song names into spaces", () => {
    const dmk = `<meta property="og:title" content="DMK DEC | Vins Dance Co"/>${ADDRESS}${ticket("Jigar-ka-tukda, 18th dec, 7pm", "1,000.00", "25.00")}`;
    expect(parseEventPage(dmk, "dmk-dec", NOW).sessions[0]).toMatchObject({ artist: "DMK", song: "Jigar Ka Tukda" });
  });

  it("rolls a January date into next year", () => {
    const jan = `<meta property="og:title" content="Kunal jan | Vins Dance Co"/>${ADDRESS}${ticket("Song, 3rd jan, 5pm", "900.00", "22.50")}`;
    expect(parseEventPage(jan, "kunal-jan", NOW).sessions[0].starts_at).toBe("2027-01-03T11:30:00.000Z");
  });
});

describe("posterFromPage", () => {
  it("asks Wix for a card-sized copy of the event image", () => {
    const html = `<meta property="og:image" content="https://static.wixstatic.com/media/ce0fe2_c0cab244dcf34c28a87659d3e5cebf12~mv2.jpeg/v1/fill/w_6000,h_3376,al_c,q_90/ce0fe2_c0cab244dcf34c28a87659d3e5cebf12~mv2.jpeg"/>`;
    expect(posterFromPage(html)).toBe(
      "https://static.wixstatic.com/media/ce0fe2_c0cab244dcf34c28a87659d3e5cebf12~mv2.jpeg/v1/fit/w_1200,h_1200,q_85,enc_auto/ce0fe2_c0cab244dcf34c28a87659d3e5cebf12~mv2.jpeg");
  });
  it("keeps another plain https image, and refuses anything else", () => {
    expect(posterFromPage(`<meta property="og:image" content="https://cdn.example.com/p.jpg"/>`)).toBe("https://cdn.example.com/p.jpg");
    expect(posterFromPage(`<meta property="og:image" content="http://cdn.example.com/p.jpg"/>`)).toBeNull();
    expect(posterFromPage(`<meta property="og:image" content="javascript:alert(1)"/>`)).toBeNull();
    expect(posterFromPage("<title>No image</title>")).toBeNull();
  });
  it("puts the poster on every session of the event, and none when the page has none", () => {
    const withImage = sahil.replace("</head>", `<meta property="og:image" content="https://static.wixstatic.com/media/ab12cd_x~mv2.png/v1/fill/w_10,h_10/ab12cd_x~mv2.png"/></head>`);
    const e = parseEventPage(withImage, "sahil-dec", NOW);
    expect(e.sessions.length).toBe(3);
    expect(new Set(e.sessions.map((s) => s.poster_url))).toEqual(new Set(["https://static.wixstatic.com/media/ab12cd_x~mv2.png/v1/fit/w_1200,h_1200,q_85,enc_auto/ab12cd_x~mv2.png"]));
    expect(parseEventPage(sahil, "sahil-dec", NOW).sessions.every((s) => s.poster_url === null)).toBe(true);
  });
});


describe("ticket rows Vins types differently", () => {
  it("reads rows with no day from the event's own date", () => {
    const lines = ["Sat, 09 Jan", "5pm - dum dum", "09 Jan 2027, 12:00 am – 11:50 pm", "Tickets", "Ticket type", "dum dum, 5pm", "₹950.00", "+₹23.75 ticket service fee", "Ticket type", "jhallah wallah, 7:30pm", "₹950.00"];
    expect(ticketRows(lines).map((r) => [r.song, r.day, r.minutes, r.price])).toEqual([
      ["dum dum", { day: 9, month: 0 }, 17 * 60, 950],
      ["jhallah wallah", { day: 9, month: 0 }, 19 * 60 + 30, 950],
    ]);
  });
  it("skips stray punctuation and never reads the date line as a class", () => {
    const rows = ticketRows(["23 Mar 2027, 7:00 pm – 25 Mar 2027, 11:00 pm", "mere wargi, 10th jan,. 12pm", "₹950.00"]);
    expect(rows.map((r) => [r.song, r.minutes, r.price])).toEqual([["mere wargi", 12 * 60, 950]]);
  });
});
