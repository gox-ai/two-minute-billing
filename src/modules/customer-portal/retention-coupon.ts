/**
 * The cancel flow's discount coupons (`storefront_config.retention_coupon` and every retention
 * rule's discount) are applied only by an accepted retention offer. Buyer-facing coupon boxes
 * (portal, checkout) refuse them, by coupon id, so another code of the same coupon (a
 * coupon-set code) is refused too. Staff may still apply them from the dashboard or the API.
 */
import { findCouponByCode } from "@/modules/coupons/service";
import { resolveStorefrontConfig } from "@/modules/checkout/storefront-config";
import { getBusinessById } from "@/modules/tenancy/service";
import { listRetentionRules, parseRule } from "@/modules/retention/rules";

export const RETENTION_COUPON_REFUSAL = "We could not apply this coupon. It is not available here.";

export async function isRetentionCouponCode(input: {
  organizationId: string;
  businessId: string;
  code: string;
}): Promise<boolean> {
  const cfg = resolveStorefrontConfig(
    await getBusinessById(input.organizationId, input.businessId),
  );
  const rules = await listRetentionRules(input.organizationId, input.businessId);
  const codes = new Set<string>();
  if (cfg.retentionCoupon) codes.add(cfg.retentionCoupon);
  for (const r of rules) {
    const c = parseRule(r).offers.discount?.coupon;
    if (c) codes.add(c);
  }
  if (codes.size === 0) return false;
  const typed = await findCouponByCode(input);
  if (!typed) return false;
  for (const code of codes) {
    const offer = await findCouponByCode({ ...input, code });
    if (offer && offer.id === typed.id) return true;
  }
  return false;
}
