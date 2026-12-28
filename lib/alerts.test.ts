import { describe, expect, it } from "vitest";
import { chunk, cleanSource, digestHtml, digestSubject, followHtml, followSubject, isToken, maskEmail, normalizeEmail, planDigest, welcomeHtml, type DigestWorkshop } from "./alerts";

const TOKEN = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const SITE = "https://www.getcued.in";
const w = (over: Partial<DigestWorkshop> = {}): DigestWorkshop => ({
  id: "w1", title: "Jiya Jale", choreographer_name: "Sahil", song: "Jiya Jale", starts_at: "2026-12-19T12:30:00Z", price_inr: 850,
  external_source: "vins", studio: { slug: "vins-dance-co", name: "Vins Dance Co", area: "Koramangala" }, ...over,
});

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => expect(normalizeEmail("  Dancer@Gmail.COM ")).toBe("dancer@gmail.com"));
  it("refuses things that aren't emails", () => {
    for (const bad of ["", "dancer", "a@b", "a b@c.com", "<x>@y.com", null, 42, "x".repeat(250) + "@a.com"]) expect(normalizeEmail(bad)).toBeNull();
  });
});

describe("tokens and sources", () => {
  it("accepts only UUID tokens", () => {
    expect(isToken(TOKEN)).toBe(true);
    expect(isToken("abc")).toBe(false);
    expect(isToken(`${TOKEN}' or 1=1`)).toBe(false);
  });
  it("keeps sources short and known", () => {
    expect(cleanSource("studio:vins-dance-co")).toBe("studio:vins-dance-co");
    expect(cleanSource("HOME")).toBe("home");
    expect(cleanSource("studio:<script>")).toBe("home");
    expect(cleanSource(undefined)).toBe("home");
  });
});

describe("helpers", () => {
  it("chunks into batches of 100", () => expect(chunk(Array.from({ length: 250 }, (_, i) => i), 100).map((c) => c.length)).toEqual([100, 100, 50]));
  it("masks emails", () => expect(maskEmail("nikhil@example.com")).toBe("ni****@example.com"));
});

describe("digest email", () => {
  it("has a subject for one and for many", () => {
    expect(digestSubject(1, w())).toBe("New drop: Sahil at Vins Dance Co");
    expect(digestSubject(3, w())).toBe("3 new workshops just dropped on cueD");
  });
  it("lists each workshop with its studio link, time in IST and price, plus the unsubscribe link", () => {
    const html = digestHtml([w(), w({ id: "w2", choreographer_name: "Free <b>class</b>", song: null, price_inr: 0 })], SITE, TOKEN, null);
    expect(html).toContain(`${SITE}/studios/vins-dance-co`);
    expect(html).toContain("₹850");
    expect(html).toContain("Free &lt;b&gt;class&lt;/b&gt;");
    expect(html).toContain("6:00"); // 12:30 UTC is 6:00 pm in Bengaluru
    expect(html).toContain(`${SITE}/unsubscribe?t=${TOKEN}`);
    expect(html).not.toContain("WhatsApp");
  });
  it("shows the WhatsApp Channel only when it's set", () => {
    expect(welcomeHtml(SITE, TOKEN, "https://whatsapp.com/channel/abc")).toContain("https://whatsapp.com/channel/abc");
    expect(welcomeHtml(SITE, TOKEN, null)).not.toContain("WhatsApp");
  });
});

describe("follow emails", () => {
  const fw = { id: "1", title: "Malang", choreographer_name: "Prakhar Shrivastava", song: "Malang", starts_at: "2027-01-10T11:30:00Z", price_inr: 850, external_source: "dna", created_at: "2026-12-21T00:00:00Z", studio: { slug: "dna", name: "DNA", area: "HSR Layout" } };
  it("names the artist and studio, and escapes text", () => {
    expect(followSubject("Prakhar Shrivastava", [fw])).toBe("Prakhar Shrivastava has a new workshop at DNA");
    const html = followHtml([["A <b>", "https://www.getcued.in/artists/a-b", [fw]]], "https://www.getcued.in", "00000000-0000-4000-8000-000000000000");
    expect(html).toContain("A &lt;b&gt;");
    expect(html).toContain("₹850");
    expect(html).toContain("/unsubscribe?t=00000000-0000-4000-8000-000000000000");
  });
  it("keeps artist sign-up sources", () => {
    expect(cleanSource("artist:raghav-nevatia")).toBe("artist:raghav-nevatia");
  });
});

describe("planDigest", () => {
  const H = 3600_000;
  const NOW = Date.parse("2026-12-28T02:30:00Z");
  const since = NOW - 24 * H, floor = NOW - 72 * H;
  const w = (id: string, addedHoursAgo: number) => ({ id, starts_at: new Date(NOW + 100 * H + Number(id.slice(1)) * H).toISOString(), created_at: new Date(NOW - addedHoursAgo * H).toISOString() });
  const ws = [w("w1", 10), w("w2", 30), w("w3", 50)];
  const sub = (email: string, lastHoursAgo: number | null) => ({ email, token: "t", last_sent_at: lastHoursAgo == null ? null : new Date(NOW - lastHoursAgo * H).toISOString() });

  it("sends each person what was added since they were last emailed", () => {
    const plan = planDigest([sub("today@x.in", 24), sub("missed@x.in", 48), sub("new@x.in", null)], ws, since, floor, 70);
    const by = Object.fromEntries(plan.map((p) => [p.sub.email, p.workshops.map((x) => x.id)]));
    expect(by).toEqual({ "today@x.in": ["w1"], "missed@x.in": ["w1", "w2"], "new@x.in": ["w1"] });
    expect(plan[0].sub.email).toBe("missed@x.in"); // waited longest, goes first
  });
  it("stays within the budget, never before the 3-day floor, and skips people with nothing new", () => {
    expect(planDigest([sub("a@x.in", 24), sub("b@x.in", 48)], ws, since, floor, 1).map((p) => p.sub.email)).toEqual(["b@x.in"]);
    expect(planDigest([sub("old@x.in", 500)], ws, since, floor, 5)[0].workshops.map((x) => x.id)).toEqual(["w1", "w2", "w3"]);
    expect(planDigest([sub("fresh@x.in", 1)], ws, since, floor, 5)).toEqual([]);
    expect(planDigest([sub("a@x.in", 24)], ws, since, floor, 0)).toEqual([]);
  });
});
