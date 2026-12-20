"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/session";
import { actionOk, actionError, type ActionResult } from "@/lib/action-result";
import {
  createReasonCode,
  updateReasonCode,
  deleteReasonCode,
  REASON_CODE_APPLIES_TO,
  type ReasonCodeAppliesTo,
  type ReasonQuestion,
} from "@/lib/api/reason-codes";
import { isReasonCategory, type ReasonCategory } from "@/lib/reason-categories";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** "" = no category. A value outside the list is a refusal, never a silent "none". */
function category(fd: FormData): { value: ReasonCategory | null } | null {
  const v = str(fd, "category");
  if (!v) return { value: null };
  return isReasonCategory(v) ? { value: v } : null;
}

/** Reads the editor's JSON. A key left empty is made from the label; a repeat gets a number. */
function questions(fd: FormData): { value: ReasonQuestion[] } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(str(fd, "questions"));
  } catch {
    return { error: "We could not read the questions. Reload the page." };
  }
  if (!Array.isArray(raw)) return { error: "We could not read the questions. Reload the page." };
  if (raw.length > 3) return { error: "Use 3 questions or fewer." };
  const used = new Set<string>();
  const out: ReasonQuestion[] = [];
  for (const [i, q] of raw.entries()) {
    const label = String(q?.label ?? "").trim();
    if (!label) return { error: `Enter the text of question ${i + 1}.` };
    if (label.length > 200)
      return { error: `Question ${i + 1} is too long. Use 200 characters or fewer.` };
    const given = String(q?.key ?? "").trim();
    const base =
      (given || label)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "_")
        .replace(/^[^a-z0-9]+|_+$/g, "")
        .slice(0, 36) || `question_${i + 1}`;
    if (given && !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(given))
      return {
        error: `The key of question ${i + 1} must use lowercase letters, numbers, - and _ (40 characters or fewer).`,
      };
    let key = given || base;
    for (let n = 2; used.has(key); n++) {
      if (given) return { error: `Two questions use the key ${given}. Use a different key.` };
      key = `${base}_${n}`;
    }
    used.add(key);
    out.push({
      key,
      label,
      kind: q?.kind === "yes_no" ? "yes_no" : "text",
      required: q?.required === true,
    });
  }
  return { value: out };
}

function revalidate(biz: string) {
  revalidatePath(`/businesses/${biz}/settings/reason-codes`);
  // The cancel dialog reads the offered list, so any subscription page showing
  // it must re-render too.
  revalidatePath(`/businesses/${biz}/subscriptions`, "layout");
}

function appliesTo(fd: FormData): ReasonCodeAppliesTo | null {
  const v = str(fd, "applies_to");
  return (REASON_CODE_APPLIES_TO as readonly string[]).includes(v)
    ? (v as ReasonCodeAppliesTo)
    : null;
}

export async function createReasonCodeAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  if (!biz) return actionError("The business ID is missing. Reload the page.");
  const scope = appliesTo(fd);
  if (!scope) return actionError("Select what this reason applies to.");

  const label = str(fd, "label");
  if (!label) return actionError("Enter a label.", { errors: { label: "Required" } });
  if (label.length > 200)
    return actionError("The label is too long. Use 200 characters or fewer.", {
      errors: { label: "Max 200 characters" },
    });
  const code = str(fd, "code");
  if (code.length > 64)
    return actionError("The code is too long. Use 64 characters or fewer.", {
      errors: { code: "Max 64 characters" },
    });
  const cat = fd.has("category") ? category(fd) : { value: null };
  if (!cat) return actionError("Select a category from the list.");
  // Blank code → derive from the label, so the common case is one field.
  const finalCode = code || label;

  const res = await createReasonCode(biz, {
    applies_to: scope,
    code: finalCode,
    label,
    ...(cat.value ? { category: cat.value } : {}),
  });
  if (!res.ok) {
    if (res.status === 409)
      return actionError(res.error ?? "That code already exists", { code: "conflict" });
    return actionError(res.error ?? "We could not create the reason code.");
  }
  revalidate(biz);
  return actionOk("Reason code created");
}

export async function updateReasonCodeAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const id = str(fd, "id");
  if (!biz || !id)
    return actionError("The business ID or the reason code ID is missing. Reload the page.");

  const body: {
    questions?: ReasonQuestion[];
    label?: string;
    enabled?: boolean;
    category?: ReasonCategory | null;
    staff_only?: boolean;
  } = {};
  if (fd.has("category")) {
    const cat = category(fd);
    if (!cat) return actionError("Select a category from the list.");
    body.category = cat.value;
  }
  if (fd.has("questions")) {
    const qs = questions(fd);
    if ("error" in qs) return actionError(qs.error);
    body.questions = qs.value;
  }
  const label = str(fd, "label");
  if (label) {
    if (label.length > 200)
      return actionError("The label is too long. Use 200 characters or fewer.", {
        errors: { label: "Max 200 characters" },
      });
    body.label = label;
  }
  // Only sent by the enable/disable control, so its absence must not read as false.
  if (fd.has("enabled")) body.enabled = str(fd, "enabled") === "true";
  // Only sent by the staff-only control.
  if (fd.has("staff_only")) body.staff_only = str(fd, "staff_only") === "true";

  const res = await updateReasonCode(biz, id, body);
  if (!res.ok) return actionError(res.error ?? "We could not save the reason code.");
  revalidate(biz);
  return actionOk("Reason code saved");
}

export async function deleteReasonCodeAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("settings:manage", "admin");
  const biz = str(fd, "biz");
  const id = str(fd, "id");
  if (!biz || !id)
    return actionError("The business ID or the reason code ID is missing. Reload the page.");

  const res = await deleteReasonCode(biz, id);
  if (!res.ok) return actionError(res.error ?? "We could not delete the reason code.");
  revalidate(biz);
  // Records already carrying this code keep it — it's stored as text, not a FK.
  return actionOk("Reason code deleted");
}
