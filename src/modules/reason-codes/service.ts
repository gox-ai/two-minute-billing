import { and, asc, eq } from "drizzle-orm";
import { withTenant } from "@/platform/db";
import { reasonCodes, type ReasonQuestion } from "@db/schema";
import { readQuestions, reasonQuestionsSchema } from "./questions";
// Aliased: `publicId` is also a parameter name on the update/delete helpers.
import { publicId as newPublicId } from "@/platform/ids";
import { createLogger } from "@/platform/logger";

const log = createLogger("reason-codes");

/**
 * Reason codes — the merchant-managed list of reasons an
 * operator picks from when cancelling a subscription or issuing a refund.
 *
 * These definitions drive what the UI OFFERS. They never constrain what is
 * stored: the chosen value persists as plain text on the entity, so imported and
 * API-supplied codes outside this list stay valid. See db/schema/reason-codes.ts.
 */

export type ReasonCodeAppliesTo = "subscription_cancellation" | "refund";

export const REASON_CODE_APPLIES_TO: readonly ReasonCodeAppliesTo[] = [
  "subscription_cancellation",
  "refund",
];

/**
 * Offered when a business has defined nothing for `subscription_cancellation`.
 *
 * These seven were previously hard-coded in the dashboard's cancel dialog. Keeping
 * them as a FALLBACK rather than seeding rows means an existing business behaves
 * exactly as before until someone customizes the list, and a business that
 * deliberately deletes every code doesn't get them silently resurrected —
 * `listReasonCodes` reports whether it fell back.
 */
/** Groups reasons so retention rules and reports can act on "pricing" without naming each code. */
export const REASON_CATEGORIES = [
  "pricing",
  "competitor",
  "product",
  "support",
  "not_needed",
  "temporary",
  "other",
] as const;
export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

export const DEFAULT_CANCELLATION_REASONS: ReadonlyArray<{
  code: string;
  label: string;
  category: ReasonCategory;
}> = [
  { code: "pricing_high", label: "Pricing was high", category: "pricing" },
  { code: "switched_competitor", label: "Switched to another product", category: "competitor" },
  { code: "missing_features", label: "Missing features I need", category: "product" },
  { code: "pausing_will_return", label: "Pausing, will come back", category: "temporary" },
  { code: "complicated_to_use", label: "Complicated to use", category: "product" },
  { code: "product_has_issues", label: "Product has issues", category: "product" },
  { code: "product_unsatisfactory", label: "Product was unsatisfactory", category: "product" },
  { code: "trying_out", label: "Was just trying out", category: "not_needed" },
  { code: "other", label: "Other", category: "other" },
];

export function isReasonCategory(v: unknown): v is ReasonCategory {
  return typeof v === "string" && (REASON_CATEGORIES as readonly string[]).includes(v);
}

export class ReasonCodeError extends Error {}
export class ReasonCodeConflictError extends Error {}

/** Machine codes are lowercase snake_case so they read cleanly in reports. */
const CODE_RE = /^[a-z0-9][a-z0-9_]{0,62}[a-z0-9]$|^[a-z0-9]$/;

export function normalizeCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

/** Only a cancellation reason can ask questions; a refund reason cannot. */
function checkQuestions(appliesTo: string, raw: unknown): ReasonQuestion[] {
  if (raw === undefined) return [];
  const r = reasonQuestionsSchema.safeParse(raw);
  if (!r.success)
    throw new ReasonCodeError(
      `Questions are not valid. ${r.error.issues[0]?.message ?? ""}`.trim(),
    );
  if (r.data.length > 0 && appliesTo !== "subscription_cancellation")
    throw new ReasonCodeError("Only a cancellation reason can have follow-up questions.");
  return r.data;
}

export async function listReasonCodes(
  organizationId: string,
  businessId: string,
  appliesTo?: ReasonCodeAppliesTo,
) {
  return withTenant(organizationId, (tx) =>
    tx
      .select()
      .from(reasonCodes)
      .where(
        appliesTo
          ? and(eq(reasonCodes.businessId, businessId), eq(reasonCodes.appliesTo, appliesTo))
          : eq(reasonCodes.businessId, businessId),
      )
      .orderBy(asc(reasonCodes.appliesTo), asc(reasonCodes.position), asc(reasonCodes.code)),
  );
}

/**
 * The list a picker should offer: enabled codes only, in position order, falling
 * back to the built-in defaults when the business has defined none.
 * `isFallback` lets the UI say so instead of pretending these are configured.
 */
export async function resolveOfferedReasons(
  organizationId: string,
  businessId: string,
  appliesTo: ReasonCodeAppliesTo,
  /** `customer`: the customer's own cancel flow, which never offers a staff-only reason. */
  audience: "staff" | "customer" = "staff",
): Promise<{
  reasons: Array<{
    code: string;
    label: string;
    category: ReasonCategory | null;
    staff_only: boolean;
    questions: ReasonQuestion[];
  }>;
  isFallback: boolean;
}> {
  const rows = (await listReasonCodes(organizationId, businessId, appliesTo)).filter(
    (r) => r.enabled,
  );
  if (rows.length > 0) {
    return {
      reasons: rows
        .filter((r) => audience === "staff" || !r.staffOnly)
        .map((r) => ({
          code: r.code,
          label: r.label,
          category: isReasonCategory(r.category) ? r.category : null,
          staff_only: r.staffOnly,
          questions: readQuestions(r.questions),
        })),
      isFallback: false,
    };
  }
  if (appliesTo === "subscription_cancellation") {
    return {
      reasons: DEFAULT_CANCELLATION_REASONS.map((r) => ({
        ...r,
        staff_only: false,
        questions: [] as ReasonQuestion[],
      })),
      isFallback: true,
    };
  }
  return { reasons: [], isFallback: true };
}

export async function createReasonCode(input: {
  organizationId: string;
  businessId: string;
  appliesTo: ReasonCodeAppliesTo;
  code: string;
  label: string;
  position?: number;
  enabled?: boolean;
  category?: ReasonCategory | null;
  staffOnly?: boolean;
  questions?: ReasonQuestion[];
}) {
  const code = normalizeCode(input.code);
  if (!CODE_RE.test(code)) {
    throw new ReasonCodeError(
      "Code must be lowercase letters, numbers and underscores (2–64 characters)",
    );
  }
  const label = input.label.trim();
  if (!label) throw new ReasonCodeError("Label is required");
  const questions = checkQuestions(input.appliesTo, input.questions);

  return withTenant(input.organizationId, async (tx) => {
    const existing = await tx
      .select({ id: reasonCodes.id })
      .from(reasonCodes)
      .where(
        and(
          eq(reasonCodes.businessId, input.businessId),
          eq(reasonCodes.appliesTo, input.appliesTo),
          eq(reasonCodes.code, code),
        ),
      )
      .limit(1);
    if (existing.length > 0)
      throw new ReasonCodeConflictError(`Reason code already exists: ${code}`);

    // Append to the end unless an explicit position was given.
    let position = input.position;
    if (position == null) {
      const rows = await tx
        .select({ position: reasonCodes.position })
        .from(reasonCodes)
        .where(
          and(
            eq(reasonCodes.businessId, input.businessId),
            eq(reasonCodes.appliesTo, input.appliesTo),
          ),
        );
      position = rows.reduce((max, r) => Math.max(max, r.position), -1) + 1;
    }

    const [row] = await tx
      .insert(reasonCodes)
      .values({
        publicId: newPublicId("rsn"),
        organizationId: input.organizationId,
        businessId: input.businessId,
        appliesTo: input.appliesTo,
        code,
        label,
        position,
        enabled: input.enabled ?? true,
        category: input.category ?? null,
        staffOnly: input.staffOnly ?? false,
        questions,
      })
      .returning();
    return row!;
  });
}

export async function updateReasonCode(
  organizationId: string,
  businessId: string,
  publicId: string,
  patch: {
    label?: string;
    position?: number;
    enabled?: boolean;
    category?: ReasonCategory | null;
    staffOnly?: boolean;
    questions?: ReasonQuestion[];
  },
) {
  const set: Partial<typeof reasonCodes.$inferInsert> = {};
  if (patch.label !== undefined) {
    const label = patch.label.trim();
    if (!label) throw new ReasonCodeError("Label is required");
    set.label = label;
  }
  if (patch.position !== undefined) set.position = patch.position;
  if (patch.enabled !== undefined) set.enabled = patch.enabled;
  if (patch.category !== undefined) set.category = patch.category;
  if (patch.staffOnly !== undefined) set.staffOnly = patch.staffOnly;

  return withTenant(organizationId, async (tx) => {
    if (patch.questions !== undefined) {
      const [cur] = await tx
        .select({ appliesTo: reasonCodes.appliesTo })
        .from(reasonCodes)
        .where(and(eq(reasonCodes.businessId, businessId), eq(reasonCodes.publicId, publicId)))
        .limit(1);
      if (!cur) return null;
      set.questions = checkQuestions(cur.appliesTo, patch.questions);
    }
    if (Object.keys(set).length === 0) {
      const [row] = await tx
        .select()
        .from(reasonCodes)
        .where(and(eq(reasonCodes.businessId, businessId), eq(reasonCodes.publicId, publicId)))
        .limit(1);
      return row ?? null;
    }
    const [row] = await tx
      .update(reasonCodes)
      .set(set)
      .where(and(eq(reasonCodes.businessId, businessId), eq(reasonCodes.publicId, publicId)))
      .returning();
    return row ?? null;
  });
}

/**
 * Hard delete. Safe because the code is stored as text on the entity, not as a
 * foreign key — records already carrying it keep their value, and the picker
 * simply stops offering it. Disable instead when you want to keep the label
 * available for display.
 */
export async function deleteReasonCode(
  organizationId: string,
  businessId: string,
  publicId: string,
): Promise<boolean> {
  return withTenant(organizationId, async (tx) => {
    const rows = await tx
      .delete(reasonCodes)
      .where(and(eq(reasonCodes.businessId, businessId), eq(reasonCodes.publicId, publicId)))
      .returning({ id: reasonCodes.id });
    log.log("reason code deleted", {
      reasonCode: publicId,
      businessId: businessId,
      found: rows.length > 0,
    });
    return rows.length > 0;
  });
}
