import { describe, expect, it } from "vitest";
import { ADMIN_TABS, ANCHOR_TAB, adminTab } from "./admin-tabs";

describe("adminTab", () => {
  it("opens Overview by default", () => {
    expect(adminTab({})).toBe("overview");
  });

  it("uses ?tab= when it names a tab", () => {
    expect(adminTab({ tab: "coupons" })).toBe("coupons");
    expect(adminTab({ tab: "settings" })).toBe("settings");
  });

  it("ignores an unknown ?tab=", () => {
    expect(adminTab({ tab: "nope" })).toBe("overview");
    expect(adminTab({ tab: "nope", coupon: "added" })).toBe("coupons");
  });

  it("sends action results back to their own tab", () => {
    expect(adminTab({ coupon: "added" })).toBe("coupons");
    expect(adminTab({ artist: "saved" })).toBe("artists");
    expect(adminTab({ digest: "2.10" })).toBe("alerts");
    expect(adminTab({ imp_err: "boom" })).toBe("imports");
    expect(adminTab({ listing: "failed" })).toBe("listings");
    expect(adminTab({ studio: "added", login: "Vins" })).toBe("studios");
    expect(adminTab({ teacher: "saved" })).toBe("studios");
    expect(adminTab({ phone: "on" })).toBe("settings");
    expect(adminTab({ about: "saved" })).toBe("about");
    expect(adminTab({ rqs: "pending" })).toBe("requests");
    expect(adminTab({ aq: "" })).toBe("artists");
  });

  it("prefers ?tab= over a result flag", () => {
    expect(adminTab({ tab: "listings", coupon: "added" })).toBe("listings");
  });

  it("maps every old anchor to a real tab", () => {
    const ids = ADMIN_TABS.map(([id]) => id as string);
    for (const tab of Object.values(ANCHOR_TAB)) expect(ids).toContain(tab);
  });
});
