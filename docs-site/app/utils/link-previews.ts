import { COMPANY, DEVELOPERS, GUIDES, PRODUCT, SOLUTIONS, type SiteLink } from "./site";

/**
 * What the "+" beside an in-text link shows (MkLink): the linked page's kind, name, one line and
 * its illustration. Names and lines come from the site map (utils/site.ts), so a preview never
 * disagrees with the menu. Only the picture is chosen here.
 */
export interface LinkPreview {
  path: string;
  kind: string;
  title: string;
  description: string;
  /** An illustration board in public/illustrations, without extension. */
  art?: string;
}

/** Each page's hero board. A page without one previews with words only. */
const ART: Record<string, string> = {
  "/product": "IllProductHero",
  "/product/subscriptions": "IllSubscriptionsHero",
  "/product/invoicing": "IllInvoicingHero",
  "/product/payments": "IllPaymentsHero",
  "/product/recovery": "IllRecoveryHero",
  "/product/tax": "IllPageVatTax",
  "/product/checkout-portal": "IllCheckoutHero",
  "/product/reporting": "IllReportingHero",
  "/product/ai-assistant": "IllBillyHero",
  "/integrations": "IllPageHubIntegrations",
  "/solutions/europe": "IllEuropeHero",
  "/solutions/us": "IllUsHero",
  "/solutions/india": "IllIndiaHero",
  "/solutions/saas": "IllSaasHero",
  "/solutions/usage": "IllUsageHero",
  "/solutions/ai-billing": "IllAiBillingHero",
  "/solutions/ecommerce": "IllEcomHero",
  "/solutions/developers": "IllDevelopersHero",
  "/help/developers/api-reference": "IllApiHero",
  "/security": "IllSecurityHero",
  "/open-source": "IllPageHubOpenSource",
};

/** Overview pages that are not in a menu list. */
const OVERVIEWS: SiteLink[] = [
  {
    label: "All features",
    to: "/product",
    description: "Every part of the product, from the first plan to the paid invoice.",
  },
];

const groups: [string, SiteLink[]][] = [
  ["Product", [...PRODUCT, ...OVERVIEWS]],
  ["Solution", SOLUTIONS],
  ["Docs", DEVELOPERS],
  ["Page", COMPANY],
  ["Guide", GUIDES],
];

const INDEX = new Map<string, LinkPreview>();
for (const [kind, links] of groups) {
  for (const l of links) {
    if (!l.description || INDEX.has(l.to)) continue;
    INDEX.set(l.to, {
      path: l.to,
      kind,
      title: l.label,
      description: l.description,
      art: ART[l.to],
    });
  }
}

/** The preview for a site path, or undefined when the page has none. */
export function linkPreview(path: string): LinkPreview | undefined {
  return INDEX.get(path.replace(/[?#].*$/, "").replace(/\/+$/, "") || "/");
}
