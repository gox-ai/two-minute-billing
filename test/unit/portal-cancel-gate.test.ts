import { describe, expect, it } from "vitest";
import {
  actionEnabled,
  actionForwardUrl,
  cancelFlowSub,
  isPortalForwardUrl,
  mayCancelHere,
} from "@/modules/customer-portal/actions";
import { resolveStorefrontConfig } from "@/modules/checkout/storefront-config";

const cfg = (sc: Record<string, unknown>) => resolveStorefrontConfig({ storefrontConfig: sc });

describe("cancel only in the business's app", () => {
  it("reads the subscription from a cancel-flow link only", () => {
    expect(cancelFlowSub("/portal/cancel?sub=sub_AB12")).toBe("sub_AB12");
    expect(cancelFlowSub("/portal?tab=plan&cancel=sub_AB12")).toBeNull();
    expect(cancelFlowSub("/portal/cancel?sub=sub_AB12&x=1")).toBeNull();
    expect(cancelFlowSub(null)).toBeNull();
  });

  it("accepts an imported subscription id without the sub_ prefix", () => {
    for (const id of ["AzZTq8UXXXXXXX01", "16XXXXXX-01", "old.id_9"]) {
      const url = actionForwardUrl("cancel_flow", id);
      expect(isPortalForwardUrl(url)).toBe(true);
      expect(cancelFlowSub(url)).toBe(id);
      expect(isPortalForwardUrl(actionForwardUrl("change_plan", id))).toBe(true);
      expect(isPortalForwardUrl(actionForwardUrl("pay_invoice", id))).toBe(true);
    }
    const odd = actionForwardUrl("cancel_flow", "a b&c=d");
    expect(odd).toBe("/portal/cancel?sub=a%20b%26c%3Dd");
    expect(cancelFlowSub(odd)).toBe("a b&c=d");
    expect(isPortalForwardUrl("/portal/cancel?sub=x&y=1")).toBe(false);
    expect(isPortalForwardUrl("/portal/cancel?sub=")).toBe(false);
  });

  it("lets the portal cancel by default", () => {
    const c = cfg({ allow_cancel_subscription: true });
    expect(c.cancelInPortal).toBe(true);
    expect(mayCancelHere(c, "sub_A", null)).toBe(true);
  });

  it("with cancel_in_portal off, only the link's own subscription may cancel", () => {
    const c = cfg({ allow_cancel_subscription: true, cancel_in_portal: false });
    expect(mayCancelHere(c, "sub_A", null)).toBe(false);
    expect(mayCancelHere(c, "sub_A", "sub_B")).toBe(false);
    expect(mayCancelHere(c, "sub_A", "sub_A")).toBe(true);
    expect(actionEnabled(c, "cancel_subscription")).toBe(false);
    expect(actionEnabled(c, "cancel_flow")).toBe(true);
  });

  it("the cancel switch still wins", () => {
    const c = cfg({ allow_cancel_subscription: false, cancel_in_portal: false });
    expect(mayCancelHere(c, "sub_A", "sub_A")).toBe(false);
  });
});
