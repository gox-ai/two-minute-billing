import { apiGet } from "@/lib/api";
import { signupGatewayKey, signupGatewayName } from "@/lib/signup-gateway";
import type { BillingModelId } from "@/lib/billing-models";
import type { OnboardingTrack } from "@/lib/setup-answers";

/**
 * The first-run steps, from the engine (`GET /v1/businesses/:biz/setup`). The engine decides
 * which steps apply (from the business's billing models) and whether each is done, with the
 * router's own currency rule; this file owns only the words and the links.
 */
export type SetupStepId =
  | "gateway"
  | "gateway_default"
  | "price"
  | "plan"
  | "one_time_price"
  | "meter"
  | "usage_price"
  | "credit_unit"
  | "credit_pack"
  | "customer"
  | "first_bill"
  | "subscription"
  | "sale"
  | "usage_event"
  | "credit_grant";

/** Stage 3, read from the live business. Guides only. */
export type GoLiveStepId = "live_gateway" | "live_price" | "tax_id" | "sender" | "brand" | "team";
export type ApiStepId = "api_key" | "api_call" | "webhook";

export interface SetupStep {
  id: SetupStepId | GoLiveStepId | ApiStepId | "import";
  label: string;
  /** Why it blocks, in the operator's words. Only shown while the step is outstanding. */
  detail: string;
  href: string;
  cta: string;
  /** A second way to finish the step, shown as a quieter button. */
  alt?: { href: string; cta: string };
  done: boolean;
}

export interface BusinessSetup {
  currency: string;
  matching_gateway_accounts: number;
  steps: Array<{ id: SetupStepId; done: boolean }>;
  billing_models: BillingModelId[] | null;
  onboarding_tracks: OnboardingTrack[] | null;
  completed: number;
  total: number;
  ready: boolean;
  /** The signed-in member hid "Get started" for this business. */
  hidden: boolean | null;
  /** Null when the business has no live business. */
  go_live: {
    business: string;
    country: string | null;
    steps: Array<{ id: GoLiveStepId; done: boolean }>;
    completed: number;
    total: number;
  } | null;
  api_steps: Array<{ id: ApiStepId; done: boolean }>;
  imported: boolean;
  /** Test businesses only: the latest completed checkout; null when none has completed. */
  test_checkout?: {
    session: string;
    customer: string | null;
    subscription: string | null;
    invoice: string | null;
    invoice_number: string | null;
    invoice_status: string | null;
    total_minor: number | null;
    currency: string | null;
  } | null;
}

/** The raw setup reading; null when it could not be read. */
export const getBusinessSetup = (biz: string) =>
  apiGet<BusinessSetup>(`/v1/businesses/${biz}/setup`).catch(() => null);

type Copy = Omit<SetupStep, "id" | "done">;

function copyFor(
  id: SetupStepId,
  ctx: {
    base: string;
    currency: string;
    matching: number;
    test: boolean;
    gateway: string | null;
    gatewayKey: string | null;
  },
): Copy {
  const { base, currency, test } = ctx;
  const realCustomer = test
    ? " Nothing here bills a real customer."
    : " This bills a real customer. To try it first, switch to test mode.";
  switch (id) {
    case "gateway":
      return {
        label: ctx.gateway
          ? `Connect ${ctx.gateway} to charge in ${currency}`
          : `Connect a gateway that charges ${currency}`,
        detail: `Nothing can be charged until an active gateway account settles in ${currency}.`,
        href: `${base}/settings/gateways/new${ctx.gatewayKey ? `?gateway=${ctx.gatewayKey}` : ""}`,
        cta: ctx.gateway ? `Connect ${ctx.gateway}` : "Add gateway",
      };
    case "gateway_default":
      return {
        label: "Select the default gateway account",
        detail: `${ctx.matching} accounts can charge ${currency}. We refuse every charge as ambiguous until one account is the default.`,
        href: `${base}/settings/gateways`,
        cta: "Select default",
      };
    case "price":
      return {
        label: "Create a price",
        detail:
          "A plan bills a subscription. A charge bills a one-time sale. You need one of them.",
        href: `${base}/catalog/plans/new`,
        cta: "Create plan",
        alt: { href: `${base}/catalog/charges/new`, cta: "Create charge" },
      };
    case "plan":
      return {
        label: "Create a monthly or yearly plan",
        detail: "A plan bills a subscription.",
        href: `${base}/catalog/plans/new`,
        cta: "Create plan",
      };
    case "one_time_price":
      return {
        label: "Create a one-time charge",
        detail: "A charge bills a single sale.",
        href: `${base}/catalog/charges/new`,
        cta: "Create charge",
      };
    case "meter":
      return {
        label: "Create a meter",
        detail: "A meter counts the usage events that your app sends, such as API calls.",
        href: `${base}/catalog/meters/new`,
        cta: "Create meter",
      };
    case "usage_price":
      return {
        label: "Add a usage price to a plan",
        detail: "A usage price charges for what a meter counts.",
        href: `${base}/catalog/plans`,
        cta: "View plans",
      };
    case "credit_unit":
      return {
        label: "Create a credit unit",
        detail: "A credit unit is what your customers buy and use, such as AI credits.",
        href: `${base}/settings/credit-units/new`,
        cta: "Create credit unit",
      };
    case "credit_pack":
      return {
        label: "Create a credit pack",
        detail: "A credit pack is a one-time charge that gives a number of credits.",
        href: `${base}/catalog/charges/new`,
        cta: "Create charge",
      };
    case "customer":
      return {
        label: "Create a customer",
        detail: "Create a customer to bill.",
        href: `${base}/customers/new`,
        cta: "Create customer",
      };
    case "first_bill":
      return {
        label: test ? "Bill a test customer" : "Bill your first customer",
        detail: `Create a subscription, or send a payment link for a one-time sale.${realCustomer}`,
        href: `${base}/subscriptions/new`,
        cta: "Create subscription",
        alt: { href: `${base}/catalog/payment_links`, cta: "View payment links" },
      };
    case "subscription":
      return {
        label: test ? "Bill a test customer" : "Bill your first customer",
        detail: `Create a subscription.${realCustomer}`,
        href: `${base}/subscriptions/new`,
        cta: "Create subscription",
      };
    case "sale":
      return {
        label: test ? "Make a test sale" : "Make your first sale",
        detail: `Create a payment link, or send an invoice.${realCustomer}`,
        href: `${base}/catalog/payment_links`,
        cta: "View payment links",
        alt: { href: `${base}/invoices`, cta: "View invoices" },
      };
    case "usage_event":
      return {
        label: "Send a usage event",
        detail: "This step is done when we receive the first usage event from your app.",
        href: `${base}/catalog/meters`,
        cta: "View meters",
      };
    case "credit_grant":
      return {
        label: "Give credits to a customer",
        detail: "Grant credits from a customer's Credits tab, or sell a pack.",
        href: `${base}/customers`,
        cta: "View customers",
      };
  }
}

/** Steps with their words and links, from a reading (see `getBusinessSetup`). */
export function setupSteps(
  biz: string,
  setup: BusinessSetup,
  opts: {
    livemode: "live" | "test";
    /** The gateway named at sign-up; the gateway step names it and opens its form. */
    signupGateway?: string | null;
  },
): SetupStep[] {
  const gatewayOpen = !setup.steps.find((s) => s.id === "gateway")?.done;
  const ctx = {
    base: `/businesses/${biz}`,
    currency: setup.currency,
    matching: setup.matching_gateway_accounts,
    test: opts.livemode === "test",
    // Named only while the step is open: once done, a test mode's built-in gateway may be the
    // account that settled it, not the one given at sign-up.
    gateway: gatewayOpen ? signupGatewayName(opts.signupGateway) : null,
    gatewayKey: gatewayOpen ? signupGatewayKey(opts.signupGateway) : null,
  };
  return setup.steps.map((s) => ({ id: s.id, done: s.done, ...copyFor(s.id, ctx) }));
}

/** EU countries; India is the other country whose invoices need the seller's tax ID. */
const EU = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "),
);

/** Stage 3 steps with their words and links. They link to the live business. */
export function goLiveSteps(
  biz: string,
  goLive: NonNullable<BusinessSetup["go_live"]>,
  opts: { livemode: "live" | "test"; signupGateway?: string | null },
): SetupStep[] {
  const live = `/businesses/${goLive.business}`;
  const gateway = signupGatewayName(opts.signupGateway);
  const gatewayKey = signupGatewayKey(opts.signupGateway);
  const taxId =
    goLive.country === "IN" ? "GSTIN" : EU.has(goLive.country ?? "") ? "VAT ID" : "tax ID";
  const copy: Record<GoLiveStepId, Copy> = {
    live_gateway: {
      label: gateway ? `Connect ${gateway} in live mode` : "Connect a gateway in live mode",
      detail: "Live mode charges real cards. It needs its own gateway account with live keys.",
      href: `${live}/settings/gateways/new${gatewayKey ? `?gateway=${gatewayKey}` : ""}`,
      cta: gateway ? `Connect ${gateway}` : "Add gateway",
    },
    live_price:
      opts.livemode === "test"
        ? {
            label: "Copy your catalog to live mode",
            detail: "Plans and charges in test mode are not in live mode. Copy them in one step.",
            href: `/businesses/${biz}/transfer?tab=copy`,
            cta: "Copy catalog",
          }
        : {
            label: "Create your catalog in live mode",
            detail: "Live mode needs at least one active plan or charge.",
            href: `${live}/catalog/plans/new`,
            cta: "Create plan",
          },
    tax_id: {
      label: `Add your ${taxId}`,
      detail: `Your invoices must show your ${taxId}.`,
      href: `${live}/settings/business-profile`,
      cta: `Add ${taxId}`,
    },
    sender: {
      label: "Send billing emails from your name",
      detail:
        "Set a From name and a reply-to address. Then customers see your name, and their replies come to you.",
      href: `${live}/settings/emails/sender`,
      cta: "Set sender",
    },
    brand: {
      label: "Add your logo",
      detail: "Your logo shows on checkout, invoices and the customer portal.",
      href: `${live}/settings/brand`,
      cta: "Add logo",
    },
    team: {
      label: "Invite your team (optional)",
      detail: "Give finance or support their own sign-in and role.",
      href: "/team",
      cta: "View team",
    },
  };
  return goLive.steps.map((s) => ({ id: s.id, done: s.done, ...copy[s.id] }));
}

const API_COPY: Record<ApiStepId, Copy> = {
  api_key: {
    label: "Create an API key",
    detail: "Your app uses the key to call the API. Start with a test key.",
    href: "/developer",
    cta: "Create API key",
  },
  api_call: {
    label: "Make your first API call",
    detail: "This step is done when we receive the first request made with an API key.",
    href: "/developer/logs",
    cta: "View request log",
  },
  webhook: {
    label: "Receive a webhook",
    detail:
      "Add your endpoint, then send a test event. This step is done when your endpoint accepts a delivery.",
    href: "/developer/webhooks",
    cta: "Add endpoint",
  },
};

export function apiSteps(setup: BusinessSetup): SetupStep[] {
  return setup.api_steps.map((s) => ({ id: s.id, done: s.done, ...API_COPY[s.id] }));
}
