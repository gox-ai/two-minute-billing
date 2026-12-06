import { describe, expect, it } from "vitest";
import type { AccountBrand } from "@/modules/emails/account-brand";
import { greet, renderOperatorEmail } from "@/modules/emails/templates";
import { renderMemberSummary, renderDestinationSummary } from "@/modules/notifications/digest-text";
import type { DigestParts } from "@/modules/notifications/digest";
import { renderNotification, renderList } from "@/modules/notifications/text";
import { renderModelPriceNotice } from "@/modules/model-prices/notices";
import { teamAlertsNoticeMail } from "@/modules/notifications/notice";

const cloud: AccountBrand = {
  name: "Two Minute Billing",
  logoUrl: "https://dash.example.com/brand/email-logo.png",
  supportEmail: "help@example.com",
};
const selfHosted: AccountBrand = { name: "Orchard Billing", logoUrl: null, supportEmail: null };

const money = (count: number, totals: Record<string, number> = {}) => ({ count, totals });
const parts = (name: string, failed = 0): DigestParts => ({
  version: 1,
  business: { id: "b1", name, timezone: "UTC" },
  period: "daily",
  start: "2026-12-01",
  end: "2026-12-02",
  needs_action: [],
  figures: {
    collected: { ...money(3, { USD: 12000 }), previous: money(0) },
    failed: { ...money(failed, failed ? { USD: 500 } : {}), previous: money(0) },
    refunded: { ...money(0), previous: money(0) },
    new_subscriptions: { count: 1, previous: 0 },
    cancelled: { count: 0, previous: 0, reasons: {} },
    mrr: { change: {}, by_reason: {} },
  },
  coming_up: { renewals: 0, trials_ending: 0, invoices_due: money(0), cards_expiring: 0 },
  active: true,
});

describe("renderOperatorEmail", () => {
  const base = {
    preheader: "p",
    title: "The copy is complete",
    greeting: greet("Ravi <b>"),
    paragraphs: ["The copy is done."],
    facts: [["Copied", "4"]] as Array<[string, string]>,
    action: { label: "View each item", url: "https://dash.example.com/x?a=1&b=2" },
    reason: "You get this email because you started this copy.",
  };

  it("carries the logo, the greeting, the button and the footer", () => {
    const m = renderOperatorEmail(base, cloud);
    expect(m.html).toContain('src="https://dash.example.com/brand/email-logo.png"');
    expect(m.html).toContain("Hi Ravi &lt;b&gt;,");
    expect(m.html).toContain('href="https://dash.example.com/x?a=1&amp;b=2"');
    expect(m.html).toContain("You get this email because you started this copy.");
    expect(m.html).toContain("Two Minute Billing");
    expect(m.html).toContain("mailto:help@example.com");
    expect(m.text).toContain("View each item: https://dash.example.com/x?a=1&b=2");
    expect(m.text).toContain("Copied: 4");
  });

  it("signs a self-hosted deployment with its own name and no logo", () => {
    const m = renderOperatorEmail(base, selfHosted);
    expect(m.html).not.toContain("<img");
    expect(m.html).not.toContain("Two Minute Billing");
    expect(m.html).toContain("Orchard Billing");
  });

  it("renders sections: rule between them, red alert fact, and N more", () => {
    const m = renderOperatorEmail(
      {
        ...base,
        facts: [],
        sections: [
          { heading: "First <Shop>", facts: [["Failed", "2", "alert"]] },
          {
            heading: "Second",
            lists: [
              {
                title: "New · 5",
                items: ["a & b", { text: "c", href: "https://x.example.com" }],
                more: 3,
              },
            ],
          },
        ],
      },
      cloud,
    );
    expect(m.html).toContain("First &lt;Shop&gt;");
    expect(m.html.match(/border-top:1px solid #ECECEF/g)).toHaveLength(1);
    expect(m.html).toContain("color:#B42318");
    expect(m.html).toContain("a &amp; b");
    expect(m.html).toContain("and 3 more");
    expect(m.text).toContain("FIRST <SHOP>");
    expect(m.text).toContain("- a & b");
    expect(m.text).toContain("and 3 more");
  });
});

describe("team notification emails", () => {
  it("greets the member and escapes the customer name", () => {
    const r = renderNotification(
      "payment_failed",
      {
        amountMinor: 5000,
        currency: "USD",
        customerName: "<script>x</script>",
        businessName: "Orchard & Co",
        businessPublicId: "biz_1",
      },
      {
        timezone: "UTC",
        audience: "member",
        baseUrl: "https://dash.example.com",
        recipientName: "Priya",
      },
    );
    expect(r.email.html).toContain("Hi Priya,");
    expect(r.email.html).not.toContain("<script>");
    expect(r.email.html).toContain("Orchard &amp; Co");
    expect(r.email.html).toContain("<h1");
    expect(r.email.text.startsWith("Hi Priya,")).toBe(true);
  });

  it("greets a destination with no name", () => {
    const r = renderNotification(
      "payment_failed",
      { amountMinor: 5000, currency: "USD", businessPublicId: "biz_1" },
      { timezone: "UTC", audience: "destination", baseUrl: "https://dash.example.com" },
    );
    expect(r.email.text.startsWith("Hi,")).toBe(true);
    expect(r.email.html).toContain("added this address");
  });

  it("lists many items with an 'and N more' line", () => {
    const facts = Array.from({ length: 12 }, (_, i) => ({
      amountMinor: 1000 + i,
      currency: "USD",
      invoiceNumber: `INV-${i}`,
      businessPublicId: "biz_1",
    }));
    const r = renderList(
      "invoice_overdue",
      facts,
      { timezone: "UTC", audience: "member", baseUrl: "https://dash.example.com" },
      { count: 12, totals: { USD: 12000 } },
    );
    expect(r.email.html).toContain("and ");
    expect(r.email.html).toContain("<li");
  });
});

describe("summary emails", () => {
  it("makes one section per business and marks Failed red", () => {
    const r = renderMemberSummary(
      [
        { parts: parts("Orchard Shop", 2), items: [], url: "/notifications/summaries/a" },
        { parts: parts("Meadow <Store>"), items: [], url: "/notifications/summaries/b" },
      ],
      {
        period: "daily",
        baseUrl: "https://dash.example.com",
        timezone: "UTC",
        now: new Date("2026-12-02T08:00:00Z"),
        recipientName: "Priya",
      },
    );
    expect(r.email.subject).toBe(r.title);
    expect(r.email.html).toContain("Hi Priya,");
    expect(r.email.html).toContain("Orchard Shop");
    expect(r.email.html).toContain("Meadow &lt;Store&gt;");
    expect(r.email.html).toContain("color:#B42318");
    expect(r.email.html).toContain("Open the dashboard");
    expect(r.email.html).toContain("Change your notifications");
    expect(r.email.text).toContain("ORCHARD SHOP");
    expect(r.email.text).toContain(
      "Open the dashboard: https://dash.example.com/notifications/summaries/a",
    );
  });

  it("renders a destination summary without a greeting name", () => {
    const r = renderDestinationSummary(parts("Orchard Shop"), {
      baseUrl: "https://dash.example.com",
      url: "/notifications/summaries/a",
    });
    expect(r.email.text.startsWith("Hi,")).toBe(true);
    expect(r.email.html).toContain("turned on summaries for this address");
  });
});

describe("other operator emails", () => {
  it("renders the model price notice as one section per model", () => {
    const m = renderModelPriceNotice([
      {
        provider: "provider-a",
        model: "model-<x>",
        token_type: "input",
        currency: "USD",
        model_price_id: "mp_1",
        old_unit_amount_decimal: "1",
        new_unit_amount_decimal: "2",
        quantity_divisor: "1000000",
        effective_from: "2026-12-05T00:00:00Z",
        source_effective_from: null,
        bill_moves: true,
        cost_moves: true,
        source: "list",
        source_version: null,
      } as never,
    ]);
    expect(m.html).toContain("model-&lt;x&gt;");
    expect(m.html).toContain("<h1");
    expect(m.text.startsWith("Hi,")).toBe(true);
  });

  it("renders the team alerts notice with both links", () => {
    const m = teamAlertsNoticeMail(
      new Date("2026-12-01T00:00:00Z"),
      "https://dash.example.com",
      "Priya",
    );
    expect(m.subject).toBe("Team alerts are now notifications");
    expect(m.html).toContain("Hi Priya,");
    expect(m.html).toContain("https://dash.example.com/account/notifications");
    expect(m.text).toContain("Team notifications: https://dash.example.com/settings/notifications");
  });
});
