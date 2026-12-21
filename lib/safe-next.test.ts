import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/me")).toBe("/me");
    expect(safeNextPath("/w/abc?book=1")).toBe("/w/abc?book=1");
  });
  it("refuses other sites", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "evil.com", ""]) {
      expect(safeNextPath(bad, "/me")).toBe("/me");
    }
  });
  it("uses the fallback when there is no next", () => {
    expect(safeNextPath(null, "/artist")).toBe("/artist");
  });
});
