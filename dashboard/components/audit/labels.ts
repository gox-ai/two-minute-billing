/**
 * P4 — shared vocabulary for the audit drill-in: what an `action` means in
 * English, and which event a given audit row is the operator-side of.
 *
 * Kept in one file because the Activity Log card and the audit detail page must
 * agree: if the card pairs `invoice.void` with `invoice_voided` but the page calls
 * it something else, the same act reads as two different things.
 */
// Relative, so the root typecheck can follow test/unit/audit-action-labels.test.ts here.
import { ASSISTANT_NAME } from "../../lib/assistant";
import { enumLabel, sourcePhrase } from "../../lib/labels";
import { fmtDate, fmtDateTime } from "../../lib/format-date";
import { money } from "../../lib/format";

/**
 * `action` → the verb phrase for the prose summary. Only actions we actually write
 * are listed (grep `writeAuditLog` in src/); an unknown action falls back to a
 * humanised form of the action string rather than a made-up sentence.
 */
const ACTION_PHRASE: Record<string, string> = {
  "business.settings_update": "updated the business settings",
  "invoice.update": "edited invoice details",
  "invoice.void": "voided the invoice",
  "invoice.close": "closed the pending invoice",
  "invoice.collect": "attempted collection on the invoice",
  "invoice.write_off": "wrote the invoice off as bad debt",
  "invoice.record_payment": "recorded an offline payment on the invoice",
  "invoice.regenerate": "regenerated the voided invoice",
  "invoice.stop_dunning": "stopped dunning the invoice",
  "invoice.pause_dunning": "paused dunning on the invoice",
  "credit_note.create": "issued a credit note",
  "credit_note.refund": "refunded the credit note",
  "credit_note.record_refund": "recorded an offline refund on the credit note",
  "credit_note.void": "voided the credit note",
  "subscription.cancel": "cancelled the subscription",
  "subscription.change": "changed the subscription",
  "subscription.change_reverted": "reverted the plan change because the payment failed",
  "subscription.pending_change_created": "held a change until its invoice is paid",
  "subscription.pending_change_applied": "applied a change when its invoice was paid",
  "subscription.pending_change_expired": "ended a change that was not paid",
  "subscription.pending_change_money_kept":
    "kept the payment for a change that did not apply as credit",
  "subscription.pause": "paused the subscription",
  "subscription.resume": "resumed the subscription",
  "price.create": "created the price",
  "price.update": "updated the price",
  "price.archive": "archived the price",
  "price.restore": "restored the price",
  "product.create": "created the product",
  "product.update": "updated the product",
  "product.archive": "archived the product",
  "product.restore": "restored the product",
  "product_group.create": "created the product group",
  "product_group.update": "updated the product group",
  "product_group.archive": "archived the product group",
  "product_group.restore": "restored the product group",
  "coupon.create": "created the coupon",
  "coupon.update": "updated the coupon",
  "coupon.archive": "archived the coupon",
  "coupon.restore": "restored the coupon",
  "coupon_set.create": "created the coupon set",
  "coupon_set.rename": "renamed the coupon set",
  "coupon_set.update": "updated the coupon set",
  "coupon_set.archive": "archived the coupon set",
  "coupon_set.add_codes": "added codes to the coupon set",
  "coupon_set.archive_code": "archived a code in the coupon set",
  "coupon_set.delete_unused_codes": "deleted the unused codes in the coupon set",
  "transfer.run": "ran a data transfer",
  // Team / RBAC (2026-08-30). Operator-privilege changes, and the reason they are audited at
  // all: who can reach the org is the one fact nobody should have to reconstruct.
  "team.invite": "invited a teammate",
  "team.role_change": "changed a teammate's role",
  "team.remove": "removed a teammate from the organization",
  "team.resend_invite": "resent a teammate's invite",
  "team.accept_invite": "accepted an invite to the organization",
  "team.decline_invite": "declined an invite to the organization",
};

/**
 * Actors that are not a person and not a credential, and so have a name instead of an
 * identifier. Anything else is shown as-is — an operator's email is already their name.
 *
 *  - `dashboard`     — a request from this UI that arrived without a resolvable
 *                      session, so we know WHERE it came from but not WHO. The
 *                      ordinary case names the person; this is the honest fallback,
 *                      never a placeholder human.
 *  - `system`        — no human and no request: seeds, verify runs.
 *  - `billing_clock` — the durable clock's own passes (renewals, dunning, retries).
 */
const NAMED_ACTORS: Record<string, string> = {
  dashboard: "Dashboard",
  system: "System",
  billing_clock: "Billing clock",
};

/**
 * How to render an `actor`. `mono` is true only for opaque identifiers — an api key
 * id is a token you may need to match character-for-character, whereas "System" and a
 * person's email are words and read worse in a monospace face.
 */
export function actorLabel(actor: string | null | undefined): { text: string; mono: boolean } {
  if (!actor) return { text: "—", mono: false };
  const named = NAMED_ACTORS[actor];
  if (named) return { text: named, mono: false };
  return { text: actor, mono: actor.startsWith("key_") };
}

/** Event sources as a label. A code we do not know reads as plain words, never snake_case. */
const NAMED_SOURCES: Record<string, string> = {
  assistant: ASSISTANT_NAME,
  api: "API",
  dashboard: "Dashboard",
  portal: "Customer portal",
  checkout: "Checkout",
  webhook: "Gateway notification",
  mcp: "AI agent (MCP)",
  billing_clock: "Billing clock",
  scheduled_job: "Billing clock",
  migration: "Migration",
  system: "System",
  hubspot: "HubSpot",
  // Gateway request log only: a refusal the buyer's browser reported.
  customer_browser: "Customer's browser",
};

/** How an event's `source` reads: "assistant" → "Billy", "scheduled_job" → "Billing clock". */
export function sourceLabel(source: string): string {
  return NAMED_SOURCES[source] ?? source.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** The "who caused it" phrase for a log row: "by the billing clock", "through the API". */
export function sourceByPhrase(source: string, actor?: string | null): string {
  if (source === "assistant") return `by ${ASSISTANT_NAME}`;
  return sourcePhrase(source, actor) ?? `from ${sourceLabel(source).toLowerCase()}`;
}

/** `invoice.void` → "Invoice void" (the title when we have no better name). */
export function humaniseAction(action: string): string {
  return action.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** The verb phrase for the prose summary, or a humanised fallback. */
export function actionPhrase(action: string): string {
  return ACTION_PHRASE[action] ?? `performed ${humaniseAction(action).toLowerCase()}`;
}

/** Columns whose name is not the word the screens use for them. */
const FIELD_ALIAS: Record<string, string> = {
  current_period_start: "Current term start",
  current_period_end: "Current term end",
  currentPeriodStart: "Current term start",
  currentPeriodEnd: "Current term end",
};

/** Initialisms that must not read as words ("PO number", not "Po number"). */
const ACRONYMS = new Set([
  "po",
  "id",
  "ip",
  "url",
  "cn",
  "tds",
  "api",
  "ses",
  "smtp",
  "gdpr",
  "mrr",
]);

/**
 * `amount_due_minor` → "Amount due (minor units)"; `poNumber` → "PO number".
 *
 * Both cases are real: the ops added in P4 build snake_case diffs, while
 * `invoice.update` spreads the Drizzle patch object and so carries camelCase
 * column keys. Neither should reach the reader raw.
 *
 * Money is left as an integer with the unit named, deliberately: a diff carries no
 * reliable currency (only some actions include one), and rendering `9000` as
 * "$90.00" when the invoice is in JPY would be a lie. See CLAUDE.md — minor units,
 * never a guessed exponent.
 */
export function fieldLabel(field: string): string {
  const alias = FIELD_ALIAS[field];
  if (alias) return alias;
  const isMinor = field.endsWith("_minor") || /Minor$/.test(field);
  const words = field
    .replace(/_minor$/, "")
    .replace(/Minor$/, "")
    // camelCase / PascalCase → separate words, then normalise both spellings.
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.toLowerCase()));
  const label = words.join(" ").replace(/^[a-z]/, (c) => c.toUpperCase());
  return isMinor ? `${label} (minor units)` : label;
}

/**
 * How the same act appears in the two streams. Used to MERGE the Activity Log:
 * an audit row and its event describe one action, so showing both would double
 * every void.
 *
 * Not every audit action has an event (`invoice.update` is audited-not-evented on
 * purpose — no webhook subscriber can act on a PO-number change) and not every
 * event has an audit row (a scheduled renewal has no actor). Both cases render as
 * a single row; only the pairs collapse.
 */
export const EVENT_TYPE_FOR_ACTION: Record<string, string> = {
  "invoice.void": "invoice_voided",
  "invoice.close": "invoice_closed",
  "invoice.write_off": "invoice_written_off",
  "invoice.stop_dunning": "invoice_dunning_stopped",
  "invoice.pause_dunning": "invoice_dunning_stopped",
  "credit_note.create": "credit_note_created",
  "credit_note.refund": "credit_note_refunded",
  "credit_note.record_refund": "credit_note_refunded",
  "credit_note.void": "credit_note_voided",
  "subscription.cancel": "subscription_canceled",
};

/**
 * Render one diff value for display. Objects/arrays are JSON — an address snapshot
 * genuinely is a structure — but scalars stay scalars so a status transition reads
 * as `posted → voided` and not as two quoted blobs.
 */
export function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (typeof value === "string") return value.length === 0 ? "(empty)" : value;
  return JSON.stringify(value, null, 2);
}

export interface DiffField {
  field: string;
  before: unknown;
  after: unknown;
  /** true when only one side carries the field (a set or a clear, not a change). */
  oneSided: boolean;
}

/**
 * The field-by-field diff, in a stable order: `before`'s keys first (so a status
 * transition leads), then fields only `after` has.
 *
 * UNCHANGED FIELDS ARE DROPPED. `writeAuditLog` receives changed-field diffs, but
 * some call sites include a stable field for context (`invoice.record_payment`
 * carries the method); showing "status: paid → paid" would train the reader to
 * skim past the row that matters.
 */
export function diffFields(before: unknown, after: unknown): DiffField[] {
  const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === "object" ? after : {}) as Record<string, unknown>;
  const keys = [...Object.keys(b), ...Object.keys(a).filter((k) => !(k in b))];
  const out: DiffField[] = [];
  for (const field of keys) {
    const inB = field in b;
    const inA = field in a;
    if (inB && inA && JSON.stringify(b[field]) === JSON.stringify(a[field])) continue;
    out.push({ field, before: b[field] ?? null, after: a[field] ?? null, oneSided: !inB || !inA });
  }
  return out;
}

// ── 0149: the prose layer ─────────────────────────────────────────────────────
// The audit detail leads with a sentence naming the resource ("Subscription
// activated.") and then lists each field change as its own sentence, choosing the
// verb from the SHAPE of the change:
//
//   trial_end changed from 17-Aug-2026 23:59:59 to 04-Aug-2026 00:00:00
//   status modified from in trial to active
//   current_term_start set as 04-Aug-2026 00:00:00
//   subscription_items modified
//   Increased due_invoices_count from 0 to 1
//
// The value of doing it this way rather than shipping only a table: a reader
// scanning "what happened" reads sentences far faster than they read a grid, and
// the verb itself carries information the grid has to be decoded to yield (a SET is
// not a CHANGE, an increase is not a decrease). The table stays — it is better for
// reconciling numbers — so the page offers both.

/**
 * Fields excluded from the PROSE, never from the diff.
 *
 * `resource_version` and `updated_at` move on every single write, so listing them
 * would put two lines nobody reads at the top of every summary and bury the one
 * that matters. They stay in the table and in the contextual diff, where they are
 * legitimately useful for ordering two changes.
 */
const PROSE_NOISE = new Set(["resource_version", "updated_at", "resourceVersion", "updatedAt"]);

/** A number, or a string holding one — money arrives as a minor-unit string. */
function asNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/** `in_trial` → `in trial`, so a status reads as words rather than as a column. */
function readable(v: unknown): string {
  const s = formatDiffValue(v);
  return typeof v === "string" && /^[a-z0-9]+(_[a-z0-9]+)+$/.test(v) ? v.replace(/_/g, " ") : s;
}

export interface ChangeSentence {
  /** The leading word(s) rendered in mono — the field, or the verb for a delta. */
  field: string;
  /** The rest of the sentence. Values are already humanised. */
  rest: string;
  /** Values to render in mono inside `rest`, in order of appearance. */
  values: string[];
  /** 'increase' | 'decrease' for a numeric move — lets the UI mark direction. */
  direction?: "increase" | "decrease";
}

/**
 * One field change as a sentence, the verb chosen from the shape of the change.
 *
 * Returns null for a field that belongs in the diff but not in the summary (see
 * `PROSE_NOISE`), so callers can `.filter(Boolean)` rather than knowing the rule.
 */
export function changeSentence(f: DiffField): ChangeSentence | null {
  if (PROSE_NOISE.has(f.field)) return null;
  const label = fieldLabel(f.field);
  const isStructure = (v: unknown) => v !== null && typeof v === "object";

  // A structure changed: naming it is all a sentence usefully can do — the shape of
  // the change is what the diff below is for.
  if (isStructure(f.before) || isStructure(f.after)) {
    return { field: label, rest: "modified", values: [] };
  }

  // One-sided: a SET or a CLEAR, not a change. Distinguishing them matters — "set as
  // 04-Aug" and "changed from nothing to 04-Aug" read the same but only one is true
  // of a field that never existed.
  const hadBefore = f.before !== null && f.before !== undefined;
  const hasAfter = f.after !== null && f.after !== undefined;
  if (!hadBefore && hasAfter) {
    return { field: label, rest: "set as {0}", values: [readable(f.after)] };
  }
  if (hadBefore && !hasAfter) {
    return { field: label, rest: "cleared (was {0})", values: [readable(f.before)] };
  }
  if (!hadBefore && !hasAfter) return null;

  // Numeric: the DIRECTION is the headline, so it leads the sentence.
  const nb = asNumber(f.before);
  const na = asNumber(f.after);
  if (nb !== null && na !== null && nb !== na) {
    return {
      field: na > nb ? "Increased" : "Decreased",
      rest: `${label} from {0} to {1}`,
      values: [String(f.before), String(f.after)],
      direction: na > nb ? "increase" : "decrease",
    };
  }

  return {
    field: label,
    rest: "changed from {0} to {1}",
    values: [readable(f.before), readable(f.after)],
  };
}

// ── The Activity log's change lines ──────────────────────────────────────────

/** One change under an Activity log row: `field from → to`, or `field changed` for a structure. */
export interface SummaryLine {
  field: string;
  /** Absent when the field had no value: the line reads "set to". */
  from?: string;
  /** Absent when the field lost its value: the line reads "cleared". */
  to?: string;
  /** A structure (items, an address) changed: the line names it and nothing more. */
  changed?: true;
}

export interface ChangeSummary {
  lines: SummaryLine[];
  /** Changes not shown as a line: over the cap, or money without its currency. */
  more: number;
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
// Minor units, by suffix, plus the columns that hold minor units without saying so.
const isMoneyField = (f: string) =>
  /(_minor|Minor|(^|_)mrr|Mrr|_amount_decimal|AmountDecimal)$/.test(f);
const isIdField = (f: string) => f === "id" || /(_id|Id)$/.test(f);

function scalarText(field: string, v: unknown, tz: string | null, withTime: boolean): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "on" : "off";
  if (typeof v === "string") {
    if (ISO_TIME.test(v)) return withTime ? fmtDateTime(v, tz) : fmtDate(v, tz);
    if (ISO_DAY.test(v)) return fmtDate(v, tz);
    if (!isIdField(field) && /^[a-z0-9]+(_[a-z0-9]+)+$/.test(v)) return v.replace(/_/g, " ");
    return v;
  }
  return String(v);
}

/** Money on one side, or null when that side does not carry its currency. */
function moneyText(v: unknown, side: Record<string, unknown>): string | null {
  if (v === null || v === undefined) return "—";
  const minor = asNumber(v);
  const currency = side.currency;
  if (minor === null || typeof currency !== "string" || !currency) return null;
  return money(minor, currency);
}

/** A stored diff's keys come back in jsonb order, which puts `…_end` before `…_start`. */
function startBeforeEnd(fields: DiffField[]): DiffField[] {
  const at = new Map(fields.map((f, i) => [f.field, i]));
  const rank = (f: string, i: number) => {
    const end = f.replace(/_start$/, "_end").replace(/Start$/, "End");
    const j = end !== f ? at.get(end) : undefined;
    return j !== undefined && j < i ? j - 0.5 : i;
  };
  return fields
    .map((f, i) => ({ f, r: rank(f.field, i) }))
    .sort((x, y) => x.r - y.r)
    .map((x) => x.f);
}

/**
 * The first `max` changes of an audit row as short lines, for the Activity log.
 *
 * Dates read in the business timezone (with the time only when both sides fall on the
 * same day), statuses as words, a structure as "changed". Money shows only when its
 * side carries the currency; otherwise it is left out but still counted in `more`, so
 * the reader knows to open Details. A creation has no before-state and shows nothing.
 */
export function changeSummary(
  before: unknown,
  after: unknown,
  tz: string | null,
  max = 2,
): ChangeSummary {
  const isObj = (v: unknown): v is Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  if (!isObj(before) || Object.keys(before).length === 0) return { lines: [], more: 0 };
  const b = before;
  const a = isObj(after) ? after : {};
  const fields = startBeforeEnd(diffFields(b, a).filter((f) => !PROSE_NOISE.has(f.field)));
  const isStructure = (v: unknown) => v !== null && typeof v === "object";
  const lines: SummaryLine[] = [];
  for (const f of fields) {
    if (lines.length >= max) break;
    if (isStructure(f.before) || isStructure(f.after)) {
      lines.push({ field: fieldLabel(f.field), changed: true });
      continue;
    }
    if (isMoneyField(f.field)) {
      const from = moneyText(f.before, b);
      const to = moneyText(f.after, a);
      if (from !== null && to !== null && from !== to) {
        lines.push({ field: fieldLabel(f.field.replace(/_minor$|Minor$/, "")), from, to });
      }
      continue;
    }
    let from = scalarText(f.field, f.before, tz, false);
    let to = scalarText(f.field, f.after, tz, false);
    if (from === to) {
      from = scalarText(f.field, f.before, tz, true);
      to = scalarText(f.field, f.after, tz, true);
    }
    // A side with no value is a set or a clear, not a change; the line says so.
    const empty = (v: unknown) => v === null || v === undefined || v === "";
    if (from !== to) {
      lines.push({
        field: fieldLabel(f.field),
        ...(empty(f.before) ? {} : { from }),
        ...(empty(f.after) ? {} : { to }),
      });
    }
  }
  return { lines, more: fields.length - lines.length };
}

/**
 * The headline: the resource, then what happened to it.
 *
 * `noun` is rendered as a LINK to the record (the anchor is how you get from the
 * audit entry to the thing it changed), so it is kept separate from the verb
 * rather than baked into one string.
 *
 * Unknown actions fall back to the humanised action and the resource type, never to
 * an invented sentence — an action we forgot to label must read as slightly clumsy,
 * not as something it isn't.
 */
const ACTION_HEADLINE: Record<string, string> = {
  "customer.create": "created.",
  "customer.update": "updated.",
  "customer.archive": "archived.",
  "customer.restore": "restored.",
  "customer.change_billing_date": "billing date changed.",
  "customer.clear_personal_data": "personal data erased (GDPR).",
  "customer.add_payment_method": "payment method added.",
  "customer.remove_payment_method": "payment method removed.",
  "customer.payment_method_role": "payment method role changed.",
  "subscription.create": "created.",
  "subscription.activate": "activated.",
  "subscription.renew": "renewed.",
  "subscription.change": "changed.",
  "subscription.change_reverted": "change reverted.",
  "subscription.pending_change_created": "change held for payment.",
  "subscription.pending_change_applied": "held change applied.",
  "subscription.pending_change_expired": "held change ended.",
  "subscription.pending_change_money_kept": "payment kept as credit.",
  "subscription.update": "updated.",
  "subscription.cancel": "cancelled.",
  "subscription.pause": "paused.",
  "subscription.resume": "resumed.",
  "subscription.reactivate": "reactivated.",
  "subscription.remove_scheduled_cancellation": "scheduled cancellation removed.",
  "subscription.change_term_end": "term end changed.",
  "subscription.change_trial_end": "trial end changed.",
  "subscription.edit_cancelled": "saved while cancelled.",
  "subscription.end_trial": "trial ended.",
  subscription_cancel_scheduled: "cancellation scheduled.",
  "invoice.update": "details changed.",
  "invoice.void": "voided.",
  "invoice.close": "closed.",
  "invoice.collect": "collection attempted.",
  "invoice.write_off": "written off as bad debt.",
  "invoice.record_payment": "offline payment recorded.",
  "invoice.regenerate": "regenerated.",
  "invoice.stop_dunning": "dunning stopped.",
  "invoice.pause_dunning": "dunning paused.",
  "credit_note.create": "issued.",
  "credit_note.refund": "refunded.",
  "credit_note.record_refund": "offline refund recorded.",
  "credit_note.void": "voided.",
  "business.settings_update": "settings updated.",
  "transfer.run": "data transfer run.",
  "mandatory_addon.skipped": "mandatory addon skipped.",
};

/** `api_key` → `API key`; the noun the headline's link wraps. */
export function resourceNoun(resourceType: string | null): string {
  if (!resourceType) return "Record";
  const words = resourceType
    .split(/[._]/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w));
  return words.join(" ").replace(/^./, (c) => c.toUpperCase());
}

/** Plain CRUD verbs an action has no headline for. */
const PAST: Record<string, string> = {
  create: "created",
  update: "updated",
  archive: "archived",
  restore: "restored",
  delete: "deleted",
};

export function actionHeadline(
  action: string,
  resourceType: string | null,
): { noun: string; verb: string } {
  const noun = resourceNoun(resourceType);
  const verb = ACTION_HEADLINE[action];
  if (verb) return { noun, verb };
  // The title already reads "<Noun> <verb>"; keep its verb when it names this noun.
  const title = ACTION_TITLE[action];
  if (title?.startsWith(`${noun} `)) return { noun, verb: `${title.slice(noun.length + 1)}.` };
  // Strip the resource prefix so `coupon.expire` reads "Coupon expire." and not
  // "Coupon coupon expire." — the noun already carries it.
  const tail = action.includes(".") ? action.slice(action.indexOf(".") + 1) : action;
  return { noun, verb: `${PAST[tail] ?? tail.replace(/_/g, " ")}.` };
}

/**
 * Every action the engine writes (`writeAuditLog` and its wrappers in src/), as
 * "<Noun> <past participle>". Tested in test/unit/audit-action-labels.test.ts.
 */
const ACTION_TITLE: Record<string, string> = {
  "api_key.create": "API key created",
  "api_key.revoke": "API key revoked",
  "api_key.rotate": "API key rotated",
  "api_key.update": "API key updated",
  "business.remove_currency": "Business currency removed",
  "business.set_currency_rate_source": "Exchange rate source changed",
  "business.settings_update": "Business settings updated",
  "coupon.archive": "Coupon archived",
  "coupon.create": "Coupon created",
  "coupon.restore": "Coupon restored",
  "coupon.update": "Coupon updated",
  "coupon_set.add_codes": "Coupon codes added",
  "coupon_set.archive": "Coupon set archived",
  "coupon_set.archive_code": "Coupon code archived",
  "coupon_set.create": "Coupon set created",
  "coupon_set.delete_unused_codes": "Unused coupon codes deleted",
  "coupon_set.rename": "Coupon set renamed",
  "coupon_set.update": "Coupon set updated",
  "credit.large_grant": "Large credit grant recorded",
  "credit_note.create": "Credit note issued",
  "credit_note.record_refund": "Credit note offline refund recorded",
  "credit_note.refund": "Credit note refunded",
  "credit_note.resolve_payout": "Credit note payout resolved",
  "credit_note.void": "Credit note voided",
  "customer.add_payment_method": "Customer payment method added",
  "customer.archive": "Customer archived",
  "customer.change_billing_date": "Customer billing date changed",
  "customer.clear_personal_data": "Customer personal data erased (GDPR)",
  "customer.create": "Customer created",
  "customer.payment_method_orphaned_at_gateway": "Payment method left active at the gateway",
  "customer.payment_method_role": "Customer payment method role changed",
  "customer.remove_payment_method": "Customer payment method removed",
  "customer.restore": "Customer restored",
  "customer.update": "Customer updated",
  "data.export": "Data exported",
  "dispute.mark_lost": "Dispute marked as lost",
  "dispute.mark_won": "Dispute marked as won",
  "dispute.record": "Dispute recorded",
  "dunning_policy.archive": "Dunning policy archived",
  "dunning_policy.create": "Dunning policy created",
  "dunning_policy.update": "Dunning policy updated",
  "gateway_account.create": "Gateway account created",
  "gateway_account.delete": "Gateway account deleted",
  "gateway_account.provision_webhook": "Gateway webhook created",
  "gateway_account.rotate_webhook_secret": "Gateway webhook secret rotated",
  "gateway_account.set_webhook_secret": "Gateway webhook secret set",
  "gateway_account.update": "Gateway account updated",
  "integration.hubspot.connect": "HubSpot connected",
  "integration.hubspot.disconnect": "HubSpot disconnected",
  "invoice.apply_credits": "Invoice credits applied",
  "invoice.close": "Invoice closed",
  "invoice.collect": "Invoice collection attempted",
  "invoice.pause_dunning": "Invoice dunning paused",
  "invoice.record_payment": "Invoice offline payment recorded",
  "invoice.regenerate": "Invoice regenerated",
  "invoice.resume_dunning": "Invoice dunning resumed",
  "invoice.stop_dunning": "Invoice dunning stopped",
  "invoice.update": "Invoice details changed",
  "invoice.void": "Invoice voided",
  "invoice.write_off": "Invoice written off as bad debt",
  "mail_transport.ses.update": "SES email settings updated",
  "mail_transport.smtp.update": "SMTP email settings updated",
  "mandatory_addon.skipped": "Mandatory addon skipped",
  "model_cost_override.create": "Model cost override created",
  "model_cost_override.delete": "Model cost override deleted",
  "model_cost_override.end": "Model cost override ended",
  "organization.session_policy.update": "Session policy updated",
  "organization.two_factor.disable": "Two-factor requirement disabled",
  "organization.two_factor.enable": "Two-factor requirement enabled",
  "payment.cancel_pending_debit": "Pending debit cancelled",
  "price.archive": "Price archived",
  "price.create": "Price created",
  "price.restore": "Price restored",
  "price.update": "Price updated",
  "product.archive": "Product archived",
  "product.create": "Product created",
  "product.restore": "Product restored",
  "product.update": "Product updated",
  "product_group.archive": "Product group archived",
  "product_group.create": "Product group created",
  "product_group.restore": "Product group restored",
  "product_group.update": "Product group updated",
  "role.create": "Role created",
  "role.delete": "Role deleted",
  "role.update": "Role updated",
  "subscription.activate": "Subscription activated",
  "subscription.cancel": "Subscription cancelled",
  "subscription.change": "Subscription changed",
  "subscription.change_reverted": "Subscription change reverted",
  "subscription.pending_change_created": "Change held for payment",
  "subscription.pending_change_applied": "Held change applied",
  "subscription.pending_change_expired": "Held change ended",
  "subscription.pending_change_money_kept": "Payment for a change kept as credit",
  "subscription.change_term_end": "Subscription term end changed",
  "subscription.change_trial_end": "Subscription trial end changed",
  "subscription.edit_cancelled": "Cancelled subscription saved",
  "subscription.commitment_change": "Subscription commitment changed",
  "subscription.create": "Subscription created",
  "subscription.delete": "Subscription deleted",
  "subscription.end_trial": "Subscription trial ended",
  "subscription.pause": "Subscription paused",
  "subscription.reactivate": "Subscription reactivated",
  "subscription.remove_scheduled_cancellation": "Subscription scheduled cancellation removed",
  "subscription.renew": "Subscription renewed",
  "subscription.renewal_skipped": "Subscription renewal skipped",
  "subscription.resume": "Subscription resumed",
  "subscription.selling_price_change": "Subscription selling price changed",
  "subscription.skip_renewal": "Subscription renewal skip scheduled",
  "subscription.unskip_renewal": "Subscription renewal skip removed",
  "subscription.update": "Subscription updated",
  subscription_cancel_scheduled: "Subscription cancellation scheduled",
  "team.accept_invite": "Team invite accepted",
  "team.decline_invite": "Team invite declined",
  "team.invite": "Teammate invited",
  "team.remove": "Teammate removed",
  "team.resend_invite": "Team invite sent again",
  "team.role_change": "Teammate role changed",
  "transfer.apply": "Data transfer applied",
  "transfer.cancel": "Data transfer cancelled",
  "transfer.live_override": "Data transfer run in live mode",
  "transfer.retry": "Data transfer retried",
  "transfer.run": "Data transfer run",
  "webhook_endpoint.create": "Webhook endpoint created",
  "webhook_endpoint.delete": "Webhook endpoint deleted",
  "webhook_endpoint.rotate_secret": "Webhook endpoint secret rotated",
  "webhook_endpoint.update": "Webhook endpoint updated",
};

/**
 * An audit action as a title: `invoice.void` → "Invoice voided". The code stays in a title
 * attribute. An action not in the table reads "<Noun> <verb>" from its own parts.
 */
export function actionTitle(action: string): string {
  const known = ACTION_TITLE[action];
  if (known) return known;
  const cut = action.lastIndexOf(".");
  if (cut < 0) return humaniseAction(action);
  const tail = action.slice(cut + 1);
  const verb = PAST[tail] ?? tail.replace(/_/g, " ");
  return `${resourceNoun(action.slice(0, cut))} ${verb}`;
}

/** Who raised an event: a key id stays mono, a code (`billing_clock`) reads as words. */
export function eventUser(user: string | null | undefined): { text: string; mono: boolean } {
  const { text, mono } = actorLabel(user);
  if (mono || !user || user.includes("@") || text !== user) return { text, mono };
  return { text: enumLabel(user), mono: false };
}
