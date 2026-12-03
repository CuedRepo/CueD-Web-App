import { describe, expect, it } from "vitest";
import { parseTicketCode } from "./tickets";

describe("parseTicketCode", () => {
  it("reads the code from the QR's URL", () => {
    expect(parseTicketCode("https://www.getcued.in/t/ABCDEFGH23")).toBe("ABCDEFGH23");
    expect(parseTicketCode("http://getcued.in/t/ABCDEFGH23/")).toBe("ABCDEFGH23");
  });
  it("ignores a query string or hash", () => {
    expect(parseTicketCode("https://www.getcued.in/t/ABCDEFGH23?ci=ok&undo=1")).toBe("ABCDEFGH23");
    expect(parseTicketCode("https://www.getcued.in/t/ABCDEFGH23#top")).toBe("ABCDEFGH23");
    expect(parseTicketCode("https://www.getcued.in/t/ABCDEFGH23/qr.png")).toBe("ABCDEFGH23");
  });
  it("accepts a bare code, in any case and with spaces or dashes", () => {
    expect(parseTicketCode("ABCDEFGH23")).toBe("ABCDEFGH23");
    expect(parseTicketCode("  abcdefgh23 ")).toBe("ABCDEFGH23");
    expect(parseTicketCode("abcde-fgh23")).toBe("ABCDEFGH23");
    expect(parseTicketCode("HTTPS://WWW.GETCUED.IN/T/abcdefgh23")).toBe("ABCDEFGH23");
  });
  it("rejects anything that isn't a cueD ticket", () => {
    for (const junk of ["", "   ", null, undefined, 42, "hello", "https://example.com/page", "https://www.getcued.in/studios/dna",
      "ABCDEFGH2", "ABCDEFGH234", "ABCDEFGH10", "OOOOOOOOOO", "WIFI:S:studio;T:WPA;P:secret;;", "x".repeat(400)]) {
      expect(parseTicketCode(junk)).toBeNull();
    }
  });
});

describe("check-in closes when the workshop ends", async () => {
  const { checkInClosed } = await import("./tickets");
  const w = { starts_at: "2030-01-05T11:00:00+05:30", duration_minutes: 120 };
  it("stays open until the end time, including while the class is on", () => {
    expect(checkInClosed(w, Date.parse("2030-01-05T11:30:00+05:30"))).toBe(false);
    expect(checkInClosed(w, Date.parse("2030-01-05T12:59:00+05:30"))).toBe(false);
  });
  it("closes at the end time and after", () => {
    expect(checkInClosed(w, Date.parse("2030-01-05T13:00:00+05:30"))).toBe(true);
    expect(checkInClosed(w, Date.parse("2030-01-06T09:00:00+05:30"))).toBe(true);
  });
});
