"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/session";
import { actionOk, actionError, type ActionResult } from "@/lib/action-result";
import {
  createWinbackOffer,
  deleteWinbackOffer,
  reorderWinbackOffers,
  updateWinbackOffer,
  type WinbackBody,
} from "@/lib/api/winback-offers";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const page = (biz: string) => `/businesses/${biz}/settings/winback`;
const sentence = (msg: string | undefined) => (msg ? ` ${msg.replace(/\.?$/, ".")}` : "");
const whole = (n: unknown, lo: number, hi: number) =>
  Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;

/** Create (no `id`) or edit (`id`) one offer. The editor posts the whole offer as JSON. */
export async function saveWinbackOfferAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  if (!biz) return actionError("The business ID is missing. Reload the page.");
  const id = str(fd, "id");
  let p: WinbackBody;
  try {
    p = JSON.parse(String(fd.get("payload") ?? "")) as WinbackBody;
  } catch {
    return actionError("We could not read the offer. Reload the page and try again.");
  }
  const name = String(p?.name ?? "").trim();
  if (!name) return actionError("Enter a name.", { errors: { name: "Required" } });
  if (name.length > 200)
    return actionError("The name is too long. Use 200 characters or fewer.", {
      errors: { name: "Max 200 characters" },
    });
  if (!p.coupon) return actionError("Select a coupon.", { errors: { wb_coupon: "Required" } });
  if (!whole(p.valid_days, 3, 90))
    return actionError(
      "The offer length is not valid. Enter a whole number of days from 3 to 90.",
      {
        errors: { wb_valid_days: "From 3 to 90" },
      },
    );
  if (!whole(p.wait_months, 1, 36))
    return actionError("The wait is not valid. Enter a whole number of months from 1 to 36.", {
      errors: { wb_wait_months: "From 1 to 36" },
    });
  if (
    p.email_days !== null &&
    (p.email_days.length < 1 ||
      p.email_days.length > 5 ||
      !p.email_days.every((n) => whole(n, 1, 90)))
  )
    return actionError(
      "The email days are not valid. Enter up to 5 whole numbers of days from 1 to 90, separated by commas.",
      { errors: { wb_email_days: "Up to 5 days, from 1 to 90" } },
    );
  const c = p.conditions ?? {};
  for (const [label, r] of [
    ["days", c.days_since],
    ["months", c.months_subscribed],
  ] as const) {
    if (r && r.gte !== undefined && r.lt !== undefined && r.gte >= r.lt)
      return actionError(`The ${label} range is not valid. “At least” must be below “Fewer than”.`);
  }
  const body: WinbackBody = { ...p, name, conditions: c, enabled: p.enabled !== false };
  const res = id ? await updateWinbackOffer(biz, id, body) : await createWinbackOffer(biz, body);
  if (!res.ok)
    return actionError(`We could not save the offer.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk(id ? "Win-back offer saved." : "Win-back offer created.");
}

export async function setWinbackOfferEnabledAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const id = str(fd, "id");
  if (!biz || !id)
    return actionError("The business ID or the offer ID is missing. Reload the page.");
  const enabled = str(fd, "enabled") === "true";
  const res = await updateWinbackOffer(biz, id, { enabled });
  if (!res.ok)
    return actionError(`We could not change the offer.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk(enabled ? "Win-back offer enabled." : "Win-back offer disabled.");
}

export async function deleteWinbackOfferAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const id = str(fd, "id");
  if (!biz || !id)
    return actionError("The business ID or the offer ID is missing. Reload the page.");
  const res = await deleteWinbackOffer(biz, id);
  if (!res.ok)
    return actionError(`We could not delete the offer.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk("Win-back offer deleted.");
}

/** `ids` lists every offer of the business, first checked first. */
export async function reorderWinbackOffersAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const ids = str(fd, "ids").split(",").filter(Boolean);
  if (!biz || ids.length === 0) return actionError("The business ID is missing. Reload the page.");
  const res = await reorderWinbackOffers(biz, ids);
  if (!res.ok)
    return actionError(`We could not change the order.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk("Order saved.");
}
