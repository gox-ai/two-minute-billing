"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/session";
import { actionError, actionOk, type ActionResult } from "@/lib/action-result";
import { runCommentThemes } from "@/lib/api/retention-report";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Group the period's cancel flow comments into themes. One model call; the API shows its own refusal text. */
export async function groupCommentsAction(
  _prev: ActionResult | null,
  fd: FormData,
): Promise<ActionResult> {
  await requirePermission("reports:view", "ops");
  const biz = String(fd.get("biz") ?? "");
  const start = String(fd.get("start") ?? "");
  const end = String(fd.get("end") ?? "");
  if (!biz || !DAY.test(start) || !DAY.test(end))
    return actionError("We could not group the comments. The period is missing. Reload the page.");
  const res = await runCommentThemes(biz, { start, end });
  if (!res.ok)
    return actionError(res.error ?? "We could not group the comments. Try again later.", {
      ...(res.requestId ? { requestId: res.requestId } : {}),
    });
  revalidatePath(`/businesses/${biz}/reports/retention`);
  return actionOk("Comments grouped.");
}
