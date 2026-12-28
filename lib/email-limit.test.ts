import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./admin", () => ({ getAdminSupabase: () => null }));
const { allowEmail, limitKeys, overLimit, visitorKey } = await import("./email-limit");

describe("email limits", () => {
  it("keys a visitor by a hash of their IP, never the IP itself", () => {
    const k = visitorKey(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }));
    expect(k).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(k).not.toContain("203");
    expect(visitorKey(new Headers({ "x-forwarded-for": "203.0.113.7" }))).toBe(k);
    expect(visitorKey(new Headers())).toBeNull();
  });
  it("counts each send against the visitor and the address", () => {
    expect(limitKeys("signin", "abc", " A@B.in ")).toEqual(["signin:ip:abc", "signin:to:a@b.in"]);
    expect(limitKeys("welcome", null, "a@b.in")).toEqual(["welcome:to:a@b.in"]);
  });
  it("stops one visitor using many addresses, and one address being hit again and again", () => {
    expect(overLimit("welcome", { "welcome:ip:v": 5, "welcome:to:a@b.in": 0 })).toBe(false);
    expect(overLimit("welcome", { "welcome:ip:v": 6, "welcome:to:new@b.in": 0 })).toBe(true); // many addresses, one visitor
    expect(overLimit("signin", { "signin:ip:other": 0, "signin:to:a@b.in": 3 })).toBe(true); // one address, many visitors
    expect(overLimit("signin", { "signin:ip:v": 4, "signin:to:a@b.in": 2 })).toBe(false);
  });
  it("lets the email through when it can't check", async () => {
    expect(await allowEmail("signin", new Headers(), "a@b.in")).toBe(true);
  });
});
