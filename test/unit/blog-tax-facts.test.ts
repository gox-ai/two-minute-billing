import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// State tax facts that changed by law. Each guard pins the corrected wording in the sales-tax post.
const post = readFileSync(
  join(__dirname, "../../docs-site/content/blog/saas-sales-tax-by-state.md"),
  "utf8",
);
const row = (state: string) => post.split("\n").find((l) => l.startsWith(`| ${state} |`)) ?? "";

describe("sales-tax post: Colorado (HB26-1223)", () => {
  it("taxes SaaS from January 1, 2027", () => {
    expect(row("Colorado")).toContain("Yes from January 1, 2027");
    expect(row("Colorado")).not.toContain("| No (state tax) |");
  });

  it("does not say the law leaves SaaS out", () => {
    expect(post).not.toMatch(/does not mention SaaS/i);
  });
});
