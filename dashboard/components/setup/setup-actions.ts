"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { apiGetOrNull, apiPost, apiPut } from "@/lib/api";
import { requirePermission, requireUser } from "@/lib/session";
import { TRY_CHECKOUT_PERMS } from "./try-checkout";
const SAMPLE_PRICE = "sample-plan-monthly";

/** Hide or show "Get started" for the signed-in member (test and live mode together). */
export async function setSetupHiddenAction(
  biz: string,
  hidden: boolean,
): Promise<{ ok: boolean; error?: string }> {
  await requireUser();
  if (!/^biz_[A-Za-z0-9]+$/.test(biz)) return { ok: false };
  const res = await apiPut(`/v1/businesses/${biz}/setup/hidden`, { hidden });
  if (!res.ok) return { ok: false, error: res.error ?? "We could not save this. Try again." };
  revalidatePath(`/businesses/${biz}`, "layout");
  return { ok: true };
}

/**
 * "See it work", test businesses only: load the sample catalog when it is missing, then open
 * a hosted checkout for the sample plan. The buyer comes back to Get started.
 */
export async function startTestCheckoutAction(
  biz: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  await requirePermission([...TRY_CHECKOUT_PERMS], "admin");
  if (!/^biz_[A-Za-z0-9]+$/.test(biz)) return { ok: false, error: "Reload the page." };
  // Re-creating would first delete the sample rows, which a past test checkout may use.
  const price = await apiGetOrNull(`/v1/businesses/${biz}/prices/${SAMPLE_PRICE}`).catch(
    () => null,
  );
  if (!price) {
    const seeded = await apiPost(`/v1/businesses/${biz}/sample_data`, {});
    if (!seeded.ok)
      return { ok: false, error: seeded.error ?? "We could not create the sample data." };
  }
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  const res = await apiPost(`/v1/businesses/${biz}/checkout_sessions`, {
    price: SAMPLE_PRICE,
    mode: "create",
    redirect_url: `${origin}/businesses/${biz}/get-started?tried=1`,
    cancel_url: `${origin}/businesses/${biz}/get-started`,
  });
  if (!res.ok) return { ok: false, error: res.error ?? "We could not open the test checkout." };
  const data = res.data as { token: string; url?: string };
  revalidatePath(`/businesses/${biz}/get-started`);
  return { ok: true, url: data.url ?? `${origin}/checkout/s/${data.token}` };
}
