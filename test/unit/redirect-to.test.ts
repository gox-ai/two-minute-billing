import { describe, expect, it } from "vitest";
import { safeRedirectTo } from "../../dashboard/lib/redirect-to";

describe("safeRedirectTo", () => {
  it("keeps a same-origin path with its query and hash", () => {
    expect(safeRedirectTo("/businesses/biz_1/invoices?status=paid#top")).toBe(
      "/businesses/biz_1/invoices?status=paid#top",
    );
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "https://evil.example",
    "/..//evil.example",
    "/.//evil.example",
    "/%2e%2e//evil.example",
    "/%2E%2E//evil.example",
    "/a/../..//evil.example",
    "/a/./..//evil.example",
  ])("refuses %s, which resolves off-site", (raw) => {
    expect(safeRedirectTo(raw)).toBeNull();
  });

  it("refuses auth routes, also reached through dot segments", () => {
    expect(safeRedirectTo("/login")).toBeNull();
    expect(safeRedirectTo("/a/../login")).toBeNull();
  });

  it("returns the resolved path, never the raw string", () => {
    expect(safeRedirectTo("/a/../customers")).toBe("/customers");
  });
});
