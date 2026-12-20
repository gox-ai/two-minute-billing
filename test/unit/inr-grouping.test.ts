import { describe, expect, it } from "vitest";
import { formatMoney, groupWhole, moneyLocale } from "../../src/platform/currency";
import { formatMoney as docMoney } from "../../src/modules/invoicing/document";
import { shortMoney } from "../../src/modules/notifications/text";
import { money, moneyCompact } from "../../dashboard/lib/format";

// INR is shown with Indian grouping and lakh/crore; every other currency keeps threes.
describe("INR uses Indian grouping on every money formatter", () => {
  it("groups the whole part in twos after the last three digits", () => {
    expect(groupWhole("999", "INR")).toBe("999");
    expect(groupWhole("100000", "INR")).toBe("1,00,000");
    expect(groupWhole("50000000", "INR")).toBe("5,00,00,000");
    expect(groupWhole("50000000", "USD")).toBe("50,000,000");
    expect(moneyLocale("inr")).toBe("en-IN");
    expect(moneyLocale("EUR")).toBe("en");
  });

  it("engine, invoice, notification and dashboard agree", () => {
    expect(formatMoney(10_000_000, "INR")).toBe("₹1,00,000.00");
    expect(docMoney(5_000_000_000n, "INR")).toBe("₹5,00,00,000.00");
    expect(shortMoney(10_000_000, "INR")).toBe("₹1,00,000");
    expect(money(10_000_000, "INR")).toBe("₹1,00,000.00");
    expect(formatMoney(100_000_000, "USD")).toBe("$1,000,000.00");
    expect(money(100_000_000, "USD")).toBe("$1,000,000.00");
  });

  it("compact INR is lakh or crore, and in full under a lakh", () => {
    expect(moneyCompact(25_000_000, "INR")).toBe("₹2.50L");
    expect(moneyCompact(5_000_000_000, "INR")).toBe("₹5.00Cr");
    expect(moneyCompact(4_957_000, "INR")).toBe("₹49,570.00");
    expect(moneyCompact(4_957_000, "USD")).toBe("$49.57K");
  });
});
