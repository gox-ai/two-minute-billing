/**
 * The "<product> alternative" pages: one entry per page, rendered by pages/compare/[slug].vue,
 * and the hub on pages/compare/index.vue.
 *
 * This file, utils/compare/*.ts (one file per product, each allowlisted by path) and
 * pages/compare/** are the only site files allowed to name another billing product
 * (user decision 2026-10-22; the publish guard allowlists them by path).
 * Every statement about another product has a row, with its source URL, in
 * docs/references/COMPARISON_SOURCES.md, and the page links the same URL next to it.
 * Never say a product lacks something: say which of its pages does not list it.
 *
 * Running text may carry `[words](/path)` links; MkProse renders them. FAQ answers stay plain
 * (FAQPage markup reads them) and link through `link`.
 */
import type { FaqItem } from "../types/seo";
import type { SiteLink } from "./site";
import { chargebee } from "./compare/chargebee";
import { stripeBilling } from "./compare/stripe-billing";
import { paddle } from "./compare/paddle";
import { recurly } from "./compare/recurly";
import { chargify } from "./compare/chargify";
import { zuora } from "./compare/zuora";
import { lemonSqueezy } from "./compare/lemon-squeezy";

/** The day every feature, tax and gateway fact below was last checked on the vendor's pages. */
export const COMPARE_CHECKED = "2026-12-13";
export const COMPARE_CHECKED_LABEL = "December 13, 2026";
/** The day every price, fee and cost-at-size row was last read on the vendor's pages. */
export const COMPARE_PRICES_CHECKED = "2026-12-13";
export const COMPARE_PRICES_CHECKED_LABEL = "December 13, 2026";

/** The monthly billing volumes (USD) every cost-at-size table uses, unless a page adds one. */
export const COMPARE_SIZES = [10_000, 50_000, 250_000];

/** Where each matrix row's topic is explained on our own site. */
export const COMPARE_ROW_LINKS: Record<string, string> = {
  Price: "/pricing",
  "Fee on your revenue": "/pricing",
  "Other costs": "/pricing",
  "Getting started": "/help/getting-started",
  "Who is the seller": "/product/payments",
  "Payment gateways": "/integrations",
  "Sales tax and VAT": "/product/tax",
  "India GST": "/solutions/india",
  "Self-hosting and open source": "/open-source",
  "Subscription analytics": "/product/reporting",
};

/** A short row for the header menu. `label` "Price", "Self-hosting" and "Gateway" feed it. */
export interface CompareRow {
  label: string;
  us: string;
  them: string;
}

/** One matrix row. `sources` are the vendor pages the `them` cell comes from. */
export interface CompareFact extends CompareRow {
  sources: string[];
}

/** One cost line for the other product, with the page it comes from. */
export interface CostItem {
  text: string;
  source: string;
}

/**
 * What the other product costs at a monthly billing volume, worked out only from its published
 * rates (COMPARISON_SOURCES.md, "Computed figures"). Ours is read from the catalogue.
 */
export interface CostAtSize {
  /** The row's name, with the plan or line the figures use. */
  label: string;
  /** Whole US dollars a month at `usd` billed a month; null when the vendor publishes no price. */
  at: (usd: number) => number | null;
  /** What a null shows. */
  none: string;
  /** How each figure is worked out, from the vendor's own page. */
  basis: string;
  /** A second figure set, said under the table (a promotion, another average payment). */
  also?: string;
  /** What the vendor's fee covers that ours does not, said beside the figures. */
  covers?: string;
  source: string;
}

/** A short block of plain questions, each with its answer (build or buy, three questions). */
export interface CompareBlock {
  kicker: string;
  title: string;
  lead: string;
  items: { q: string; a: string }[];
}

/**
 * The page's own hero: its illustration, how it enters, and the one block beside the answer that
 * carries this page's story (a figure strip, ticks, a before and after, a callout).
 */
export interface CompareHero {
  ill: string;
  alt: string;
  /** The picture's entrance, one per page. */
  motion: "slide" | "zoom" | "float" | "reveal" | "assemble" | "draw" | "stagger";
  /** The block under the answer. `figures` and `fee` are worked out at render time. */
  block:
    | { kind: "figures"; size: number }
    | { kind: "fee"; size: number }
    | { kind: "ticks"; items: string[] }
    | { kind: "callout"; text: string }
    | { kind: "quote"; text: string }
    | { kind: "none" };
}

export interface Comparison {
  slug: string;
  hero: CompareHero;
  /** The product as its owner names it. */
  name: string;
  /** The search query this page targets (US). */
  keyword: string;
  /** The page part of the title, at most 39 characters: the template adds " | Two Minute Billing". */
  title: string;
  h1: string;
  eyebrow: string;
  /** Meta description, 140–155 characters. */
  description: string;
  /** The answer under the H1: 40–60 words, naming Two Minute Billing. May carry one link. */
  intro: string;
  /** Who the page is for, said before anything else (when the reader may want another kind of product). */
  audience?: string;
  /** Short card text for the footer and the sitemap. */
  summary: string;
  /** The key difference, one or two sentences, for the /compare hub. */
  difference: string;
  og: { headline: string; title: string; description: string };
  glance: CompareRow[];
  rows: CompareFact[];
  cost: CostAtSize;
  /** Extra volumes for this page's cost table, beside COMPARE_SIZES. */
  sizes?: number[];
  /** Everything this product costs, hidden costs included. */
  costs: CostItem[];
  /** A block the page's readers ask for (build or buy, a three-question decision). */
  block?: CompareBlock;
  /** When we fit, and when this product is the better fit. */
  fit: { us: string[]; them: string[] };
  /** Our weak points against this product, said plainly. */
  cons: string[];
  /** What moving from this product involves. */
  moving: string[];
  /** Short cells for the /compare matrix. */
  hub: { price: string; fee: string; seller: string; gateways: string; source: string };
  /** The kind of product this is, for the hub's "which kind" block. */
  kind: CompareKind;
  /** The closing recommendation, one or two sentences. */
  verdict: string;
  faq: FaqItem[];
  /** A product event the reader must know first (a shutdown, a takeover). Shown in the hero. */
  notice?: { title: string; body: string };
  /** Heading of the "better fit" list when the real alternative is another product. */
  themFitTitle?: string;
  /** Set when this page's feature facts were re-checked on their own, after COMPARE_CHECKED. */
  checked?: { iso: string; label: string };
  /** The trademark note, one sentence. */
  trademark: string;
}

/** The four kinds of billing product on these pages, for the hub's "which kind" block. */
export type CompareKind = "percent" | "flat" | "mor" | "quote";

export const COMPARE_KINDS: { kind: CompareKind; title: string; text: string }[] = [
  {
    kind: "percent",
    title: "Billing with a fee on your revenue",
    text: "You stay the seller on your own payment gateway, and the billing tool takes a percentage of what you bill. The fee grows with your revenue.",
  },
  {
    kind: "flat",
    title: "Billing at a fixed monthly fee",
    text: "You stay the seller on your own payment gateway. With Two Minute Billing, your monthly fee rises only when you move into a higher billing range.",
  },
  {
    kind: "mor",
    title: "A merchant of record",
    text: "The vendor sells to your customer, handles payments and files the sales tax and VAT for you. Its fee on each sale covers that work.",
  },
  {
    kind: "quote",
    title: "Quote-only enterprise billing",
    text: "The pricing page shows no list prices and no self-hosted edition. Prices come after a sales call, and connectors to a gateway outside the supported list are built on request, at extra cost.",
  },
];

/** The cost tables' assumptions, said once under each table. */
export const COMPARE_COST_ASSUMPTIONS =
  "Billing volume is what you bill your customers in a month, in US dollars, on monthly plans. Figures come only from each vendor's published rates. Card processing fees are left out for everyone, except where a merchant of record's fee includes them.";

/** Our side of the cost section. Paid prices come from the catalogue. */
export const COMPARE_OUR_COSTS: string[] = [
  "A Free plan in live mode, with every feature.",
  "After that, you pay a fixed monthly fee for your billing range. We never take a share of revenue.",
  "No fee per transaction to us.",
  "Your payment gateway charges its own processing fees, as it does today.",
  "Billing continues as your volume changes. Your monthly fee adjusts automatically.",
  "The self-hosted edition is free, with every feature. You pay for your own servers.",
];

export const COMPARISONS: Comparison[] = [
  chargebee,
  stripeBilling,
  paddle,
  recurly,
  chargify,
  zuora,
  lemonSqueezy,
];

/** The /compare hub's methodology and the pages' footer use the same words. */
export const COMPARE_METHOD =
  "We read each product's public pricing pages and docs, and note the date we checked them. We do not test their products or use review scores.";

export function findComparison(slug: string): Comparison | undefined {
  return COMPARISONS.find((c) => c.slug === slug);
}

/** The cost table's volumes for one page, smallest first. */
export function compareSizes(c: Pick<Comparison, "sizes">): number[] {
  return [...new Set([...(c.sizes ?? []), ...COMPARE_SIZES])].sort((a, b) => a - b);
}

/** `[words](/path)` links stripped, for text read as plain words (meta, schema). */
export function plainProse(s: string): string {
  return s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

/** The comparison pages as site links: the footer and the sitemap read these. */
export const COMPARE: SiteLink[] = COMPARISONS.map((c) => ({
  label: `${c.name} alternative`,
  to: `/compare/${c.slug}`,
  description: c.summary,
}));
