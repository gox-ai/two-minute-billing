"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/session";
import { actionOk, actionError, type ActionResult } from "@/lib/action-result";
import {
  createRetentionRule,
  updateRetentionRule,
  deleteRetentionRule,
  reorderRetentionRules,
  previewRetention,
  previewSession,
} from "@/lib/api/retention-rules";
import { listSubscriptions } from "@/lib/api";
import type {
  PreviewResult,
  RuleConditions,
  RuleExperiment,
  RuleOffers,
} from "@/lib/retention-rules";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const page = (biz: string) => `/businesses/${biz}/settings/retention`;

const sentence = (msg: string | undefined) => (msg ? ` ${msg.replace(/\.?$/, ".")}` : "");

interface Payload {
  name: string;
  enabled: boolean;
  conditions: RuleConditions;
  offers: RuleOffers;
  experiment?: RuleExperiment | null;
}

/** Create (no `id`) or edit (`id`) one rule. The editor posts the whole rule as JSON. */
export async function saveRetentionRuleAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  if (!biz) return actionError("The business ID is missing. Reload the page.");
  const id = str(fd, "id");

  let p: Payload;
  try {
    p = JSON.parse(String(fd.get("payload") ?? "")) as Payload;
  } catch {
    return actionError("We could not read the rule. Reload the page and try again.");
  }
  const name = String(p?.name ?? "").trim();
  if (!name) return actionError("Enter a name.", { errors: { name: "Required" } });
  if (name.length > 100)
    return actionError("The name is too long. Use 100 characters or fewer.", {
      errors: { name: "Max 100 characters" },
    });

  const c = p.conditions ?? {};
  const m = c.months_subscribed;
  if (m && m.gte !== undefined && m.lt !== undefined && m.gte >= m.lt)
    return actionError("The months range is not valid. “At least” must be below “Fewer than”.");
  for (const [label, r] of [
    ["MRR", c.mrr],
    ["Total paid", c.total_paid],
  ] as const) {
    if (r && r.gte_minor !== undefined && r.lt_minor !== undefined && r.gte_minor >= r.lt_minor)
      return actionError(`The ${label} range is not valid. “At least” must be below “Under”.`);
  }

  const x = p.experiment ?? null;
  if (x) {
    const pct = (n: unknown, lo: number, hi: number) =>
      Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
    if (!pct(x.control_percent, 0, 50))
      return actionError("The control group is not valid. Enter a whole number from 0 to 50.");
    if (x.variant_b && !pct(x.variant_b.percent, 1, 99))
      return actionError("The Variant B share is not valid. Enter a whole number from 1 to 99.");
    if (x.control_percent === 0 && !x.variant_b)
      return actionError("The test has no groups. Set a control group or add a Variant B.");
  }
  const body = {
    name,
    enabled: p.enabled !== false,
    conditions: c,
    offers: p.offers ?? {},
    experiment: x,
  };
  const res = id ? await updateRetentionRule(biz, id, body) : await createRetentionRule(biz, body);
  if (!res.ok)
    return actionError(`We could not save the rule.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk(id ? "Retention rule saved." : "Retention rule created.");
}

export async function setRetentionRuleEnabledAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const id = str(fd, "id");
  if (!biz || !id)
    return actionError("The business ID or the rule ID is missing. Reload the page.");
  const enabled = str(fd, "enabled") === "true";
  const res = await updateRetentionRule(biz, id, { enabled });
  if (!res.ok)
    return actionError(`We could not change the rule.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk(enabled ? "Retention rule enabled." : "Retention rule disabled.");
}

export async function deleteRetentionRuleAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const id = str(fd, "id");
  if (!biz || !id)
    return actionError("The business ID or the rule ID is missing. Reload the page.");
  const res = await deleteRetentionRule(biz, id);
  if (!res.ok)
    return actionError(`We could not delete the rule.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk("Retention rule deleted.");
}

/** `ids` lists every rule of the business, first checked first. */
export async function reorderRetentionRulesAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const ids = str(fd, "ids").split(",").filter(Boolean);
  if (!biz || ids.length === 0) return actionError("The business ID is missing. Reload the page.");
  const res = await reorderRetentionRules(biz, ids);
  if (!res.ok)
    return actionError(`We could not change the order.${sentence(res.error)}`, {
      requestId: res.requestId,
    });
  revalidatePath(page(biz));
  return actionOk("Order saved.");
}

export type PreviewOutcome = { ok: true; result: PreviewResult } | { ok: false; message: string };

/** Which rule, and which offers, a cancel of this subscription would get. Reads only. */
export async function previewRetentionAction(
  biz: string,
  subscription: string,
  reason: string,
): Promise<PreviewOutcome> {
  await requirePermission("settings:manage", "admin");
  const sub = subscription.trim();
  if (!biz) return { ok: false, message: "The business ID is missing. Reload the page." };
  if (!sub) return { ok: false, message: "Enter a subscription ID." };
  const res = await previewRetention(biz, sub, reason.trim() || undefined);
  if (!res.ok)
    return {
      ok: false,
      message: `We could not test the subscription.${sentence(res.error)}`,
    };
  return { ok: true, result: res.data as PreviewResult };
}

export interface SubscriptionChoice {
  id: string;
  label: string;
  hint: string;
}

/** Subscriptions for the test panel's search: by customer name, email or ID. */
export async function searchTestSubscriptionsAction(
  biz: string,
  q: string,
): Promise<SubscriptionChoice[]> {
  await requirePermission("settings:manage", "admin");
  try {
    // Only subscriptions a customer could still cancel: the preview of an ended one is a notice.
    const page = await listSubscriptions(biz, undefined, {
      q: q.trim() || undefined,
      limit: 20,
      filters: [{ field: "status", op: "in", value: "active,in_trial,paused" }],
    });
    return page.data.map((s) => ({
      id: s.id,
      label: s.customer_name || s.customer_email || s.customer || s.id,
      hint: [s.id, s.status.replace(/_/g, " ")].join(" \u00b7 "),
    }));
  } catch {
    return [];
  }
}

/** Opens the real cancel flow of one subscription as a preview that changes nothing. */
export async function openCancelPreviewAction(
  biz: string,
  subscription: string,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  await requirePermission("settings:manage", "admin");
  if (!subscription) return { ok: false, message: "Select a subscription." };
  const res = await previewSession(biz, subscription);
  if (!res.ok || !res.data)
    return { ok: false, message: `We could not open the preview.${sentence(res.error)}` };
  return { ok: true, url: (res.data as { url: string }).url };
}
