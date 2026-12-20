/**
 * A card the gateway takes once but cannot save for automatic payments (Razorpay: amex),
 * after it paid an invoice once outside checkout (the customer portal, an invoice link).
 *
 * The subscription that invoice bills moves to "pay each invoice" (`auto_collection: off`,
 * `autopay_unavailable_brand`), as a checkout pay-once signup does, so its next invoice is
 * sent to be paid instead of failing a charge with no card. Only when the customer has no
 * other working method, and only at a business that takes such cards (`pay_each_invoice`).
 * Saving any method later turns automatic collection back on (`restoreAutopay`).
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { withTenant } from "@/platform/db";
import { createLogger } from "@/platform/logger";
import { resolveAdapter } from "@/providers/registry";
import { getBusinessById } from "@/modules/tenancy/service";
import { resolveStorefrontConfig } from "@/modules/checkout/storefront-config";
import { isAutoCollectOn } from "@/modules/invoicing/service";
import { gatewayAccounts, paymentMethods, subscriptions } from "@db/schema";

const log = createLogger("payment-methods.cards-without-autopay");

/** Subscription states that still bill. */
const BILLING = ["active", "in_trial", "non_renewing", "paused"];

export async function payEachInvoiceAfterOneTimeCard(args: {
  organizationId: string;
  businessId: string;
  subscriptionId: string | null;
  customer: { id: string; autoCollection: string | null } | null;
  account: typeof gatewayAccounts.$inferSelect;
  /** The gateway's payment id, to read the card brand. */
  providerChargeId: string;
  /** The intent's id at the gateway: the payment must belong to it. */
  intentAtGateway: string | null;
}): Promise<string | null> {
  const { organizationId, businessId, subscriptionId, customer } = args;
  if (!subscriptionId || !customer) return null;
  const adapter = resolveAdapter(args.account);
  const brands = adapter.capabilities.cardBrandsWithoutAutopay ?? [];
  if (brands.length === 0 || !adapter.paymentCardBrand) return null;
  // The database first: most one-time payments never need the gateway asked.
  const sub = await withTenant(organizationId, async (tx) => {
    const working = await tx
      .select({ id: paymentMethods.id })
      .from(paymentMethods)
      .where(
        and(
          eq(paymentMethods.customerId, customer.id),
          inArray(paymentMethods.status, ["valid", "expiring"]),
        ),
      )
      .limit(1);
    if (working.length > 0) return null;
    const [row] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .limit(1);
    if (!row || row.autopayUnavailableBrand || !BILLING.includes(row.status)) return null;
    return isAutoCollectOn(row.autoCollection, customer.autoCollection) ? row : null;
  });
  if (!sub) return null;
  const biz = await getBusinessById(organizationId, businessId);
  if (resolveStorefrontConfig(biz).cardsWithoutAutopay !== "pay_each_invoice") return null;
  const found = await adapter.paymentCardBrand(args.providerChargeId).catch(() => null);
  if (!found?.brand || !brands.includes(found.brand)) return null;
  const at = found.intentAtGateway;
  if (args.intentAtGateway && at && at !== args.intentAtGateway) return null;
  const brand = found.brand;
  const moved = await withTenant(organizationId, async (tx) => {
    const [row] = await tx
      .update(subscriptions)
      .set({ autoCollection: "off", autopayUnavailableBrand: brand, updatedAt: new Date() })
      .where(and(eq(subscriptions.id, sub.id), isNull(subscriptions.autopayUnavailableBrand)))
      .returning({ publicId: subscriptions.publicId });
    return row?.publicId ?? null;
  });
  if (moved)
    log.log("a card that cannot pay automatically paid once: the subscription pays each invoice", {
      event: "autopay_unavailable_after_one_time_card",
      subscription: moved,
      brand,
    });
  return moved;
}
