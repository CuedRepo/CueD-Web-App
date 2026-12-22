import { describe, expect, it } from "vitest";
import { artistOf, isDnaList, parseDnaEvent, parseDnaList, priceOf, readSlot, tiersOf, type DnaEvent } from "./import-dna";

const card = (slug: string, id: number, name: string, from: string) =>
  `<div class='col-md-4 col-sm-6 col-xs-12 mg-top'><div class='prof event-box'><a href='/Event/${slug}/${id}/0' target='_blank'><div class='profile-box'><img src='https://cdn.yoactiv.com/gallery/evdeft.jpg' alt='Event' /></div><div class='eve-name pad-0'><h5>${name}</h5><p>HSR LAYOUT, Bangalore</p></div><div class='eve-date'><span>${from} To ${from}</span> </div></a></div></div>`;
const LIST = `<form id="form1"><span id="lblData">${card("harsh-kumar_-13th-dec-workshop", 1461, "Harsh Kumar_ 13th Dec Workshop", "13-Dec-2026")}${card("jeevitha-workshop_-20th-dec", 1465, "Jeevitha Workshop_ 20th Dec", "20-Dec-2026")}</span></form>`;

const DESC = "<div><u><strong>Bangalore Dance Workshop with Harsh Kumar</strong></u></div><div><strong>Date - 13th Dec, Sunday</strong></div><div><strong>Fees - single class </strong></div><div>First 10 - 900/- + 28 convenience fees</div><div>After that - 1000/- + 32 convenience fees</div><div>Both class combo - 1600/- + 50 convenience fees</div>";
const detail = (over: Record<string, unknown> = {}) => ({
  Result: [{
    evntname: "Harsh Kumar_ 13th Dec Workshop", fee: 0, img: "https://cdn.yoactiv.com/gallery/evdeft.jpg", desc: DESC,
    session: [{ sedte: "13 Dec", sename: "Jhalla Wallah", stime: "05:00 PM - 07:00 PM" }, { sedte: "13 Dec", sename: "Touch Me", stime: "07:00 PM - 09:00 PM" }],
    ...over,
  }],
});

describe("DNA list", () => {
  it("reads the event cards", () => {
    expect(isDnaList(LIST)).toBe(true);
    expect(parseDnaList(LIST)).toEqual([
      { id: "1461", slug: "harsh-kumar_-13th-dec-workshop", name: "Harsh Kumar_ 13th Dec Workshop", url: "https://www.yoactiv.com/Event/harsh-kumar_-13th-dec-workshop/1461/0", year: 2026, month: 11 },
      { id: "1465", slug: "jeevitha-workshop_-20th-dec", name: "Jeevitha Workshop_ 20th Dec", url: "https://www.yoactiv.com/Event/jeevitha-workshop_-20th-dec/1465/0", year: 2026, month: 11 },
    ]);
  });
  it("tells an empty list from an error page", () => {
    expect(isDnaList(`<span id="lblData"></span>`)).toBe(true);
    expect(parseDnaList(`<span id="lblData"></span>`)).toEqual([]);
    expect(isDnaList("<h1>Server Error</h1>")).toBe(false);
  });
});

describe("DNA helpers", () => {
  it("reads time slots", () => {
    expect(readSlot("05:00 PM - 07:00 PM")).toEqual([1020, 1140]);
    expect(readSlot("11:30 AM - 01:00 PM")).toEqual([690, 780]);
    expect(readSlot("12:00 AM - 12:00 AM")).toBeNull();
    expect(readSlot("")).toBeNull();
  });
  it("finds the artist", () => {
    expect(artistOf("Harsh Kumar_ 13th Dec Workshop", DESC)).toBe("Harsh Kumar");
    expect(artistOf("Jeevitha Workshop_ 20th Dec", "")).toBe("Jeevitha");
    expect(artistOf("Harsh Kumar_ 13th Dec Workshop", "")).toBe("Harsh Kumar");
  });
  it("finds the early-bird single-class price", () => {
    expect(priceOf(DESC, 0)).toBe(900);
    expect(priceOf("<div>First 10- 850 + 27 convenience fees</div>", 877)).toBe(850);
    expect(priceOf("", 877)).toBe(877);
    expect(priceOf("", 0)).toBeNull();
  });
});

describe("tiersOf", () => {
  it("reads first-N tiers and the price after them, without combos", () => {
    expect(tiersOf(DESC)).toEqual({ tiers: [{ label: "Early bird", price_inr: 900, seats: 10 }], regular: 1000 });
    expect(tiersOf("<div>First 10 - 800/-</div><div>Next 10 - 900/-</div><div>On spot - 1100/-</div>")).toEqual({
      tiers: [{ label: "Early bird", price_inr: 800, seats: 10 }, { label: "Phase 2", price_inr: 900, seats: 20 }], regular: 1100,
    });
    expect(tiersOf("<div>First 10- 850 + 27 convenience fees</div>")).toBeNull();
    // Raghav Nevatia, 9-10 Jan 2027 (YoActiv event 1474, read 21 Dec): on-the-spot and combo prices are left out.
    expect(tiersOf("<div>\r\n\t\t\tFirst 10 - 899/- + 28 convenience fees</div>\r\n<div>\r\n\t\t\tAfter that - 999/- + 32 convenience fees</div><div>OTS - 1200/-&nbsp;</div><div>Saturday / Sunday Both class combo - 1600/- + 50 convenience fees</div><div>All 4 classes 2800/-&nbsp;+ 90 convenience fees</div>"))
      .toEqual({ tiers: [{ label: "Early bird", price_inr: 899, seats: 10 }], regular: 999 });
  });
});

describe("parseDnaEvent", () => {
  const ev: DnaEvent = { id: "1461", slug: "harsh-kumar_-13th-dec-workshop", name: "Harsh Kumar_ 13th Dec Workshop", url: "https://www.yoactiv.com/Event/harsh-kumar_-13th-dec-workshop/1461/0", year: 2026, month: 11 };
  it("makes one session per class", () => {
    const s = parseDnaEvent(detail(), ev);
    expect(s).toHaveLength(2);
    expect(s[0]).toEqual({
      key: "dna:1461:2026-12-13T11:30", artist: "Harsh Kumar", song: "Jhalla Wallah", starts_at: "2026-12-13T11:30:00.000Z",
      duration_minutes: 120, price_inr: 1000, price_tiers: [{ label: "Early bird", price_inr: 900, seats: 10 }], url: ev.url, poster_url: null,
    });
    expect(s[1].song).toBe("Touch Me");
  });
  it("uses a real poster but not YoActiv's default image", () => {
    expect(parseDnaEvent(detail({ img: "https://cdn.yoactiv.com/gallery/dna-harsh.jpg" }), ev)[0].poster_url).toBe("https://cdn.yoactiv.com/gallery/dna-harsh.jpg");
    expect(parseDnaEvent(detail({ img: "https://evil.example/x.jpg" }), ev)[0].poster_url).toBeNull();
  });
  it("puts January classes of a December event in the next year", () => {
    const s = parseDnaEvent(detail({ session: [{ sedte: "2 Jan", sename: "X", stime: "06:00 PM - 08:00 PM" }] }), ev);
    expect(s[0].starts_at).toBe("2027-01-02T12:30:00.000Z");
  });
  it("skips classes without a usable date or time, and bad JSON", () => {
    expect(parseDnaEvent(detail({ session: [{ sedte: "", sename: "X", stime: "05:00 PM - 07:00 PM" }, { sedte: "13 Dec", sename: "Y", stime: "TBA" }] }), ev)).toEqual([]);
    expect(parseDnaEvent({}, ev)).toEqual([]);
    expect(parseDnaEvent(null, ev)).toEqual([]);
  });
});
