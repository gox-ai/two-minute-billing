"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ActionForm } from "@/components/form/action-form";
import { Field } from "@/components/form/field";
import { SubmitButton } from "@/components/form/submit-button";
import { Chip } from "@/components/patterns/chip";
import { SettingsCard } from "@/components/settings/settings-layout";
import { MultiPick, Section, type RuleOptions } from "@/components/settings/retention-rule-dialog";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { SortableList } from "@/components/ui/sortable-list";
import { SwitchField } from "@/components/ui/switch";
import { useDefaultState } from "@/lib/use-default-state";
import { REASON_CATEGORIES, REASON_CATEGORY_LABEL } from "@/lib/reason-categories";
import type { ReasonCategory } from "@/lib/reason-categories";
import type { RuleLookups } from "@/lib/retention-rules";
import {
  STATE_LABEL,
  emailDaysOf,
  WINBACK_STATES,
  winbackConditionsSummary,
  winbackOfferSummary,
  type WinbackConditions,
  type WinbackOfferRule,
  type WinbackState,
} from "@/lib/winback-offers";
import {
  deleteWinbackOfferAction,
  reorderWinbackOffersAction,
  saveWinbackOfferAction,
  setWinbackOfferEnabledAction,
} from "@/app/(dashboard)/businesses/[biz]/settings/winback/actions";

function post(
  action: (prev: null, fd: FormData) => Promise<{ ok: boolean; message?: string }>,
  fields: Record<string, string>,
) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return action(null, fd);
}

/** Settings → Win-back offers: the ordered list and the editor. */
export function WinbackOffers({
  biz,
  offers,
  options,
}: {
  biz: string;
  offers: WinbackOfferRule[];
  options: RuleOptions;
}) {
  const router = useRouter();
  const lookups: RuleLookups = React.useMemo(
    () => ({
      reasons: Object.fromEntries(options.reasons.map((o) => [o.value, o.label])),
      plans: Object.fromEntries(options.plans.map((o) => [o.value, o.label])),
      prices: {},
    }),
    [options],
  );
  const byId = new Map(offers.map((r) => [r.id, r]));
  const [order, setOrder] = useDefaultState(
    offers.map((r) => r.id),
    (o) => o.join(","),
  );
  const [editing, setEditing] = React.useState<WinbackOfferRule | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<WinbackOfferRule | null>(null);

  async function reorder(next: string[]) {
    const before = order;
    setOrder(next);
    const res = await post(reorderWinbackOffersAction, { biz, ids: next.join(",") });
    if (!res.ok) {
      setOrder(before);
      toast.error(res.message ?? "We could not change the order.");
    } else router.refresh();
  }

  async function toggle(o: WinbackOfferRule, enabled: boolean) {
    const res = await post(setWinbackOfferEnabledAction, {
      biz,
      id: o.id,
      enabled: String(enabled),
    });
    if (res.ok) toast.success(res.message ?? "Win-back offer saved.");
    else toast.error(res.message ?? "We could not change the offer.");
    router.refresh();
  }

  const enabledCount = offers.filter((r) => r.enabled).length;

  return (
    <>
      <SettingsCard
        title="Offers"
        meta={
          offers.length === 0
            ? "None created"
            : `${enabledCount} enabled${offers.length > enabledCount ? ` · ${offers.length - enabledCount} disabled` : ""}`
        }
        actions={
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="mr-1 size-3.5" aria-hidden />
            Create offer
          </Button>
        }
        footer={
          offers.length > 1 ? (
            <span className="text-muted-foreground">
              We check the offers from top to bottom. Drag an offer to change the order.
            </span>
          ) : undefined
        }
      >
        {offers.length === 0 ? (
          <p className="m-0 px-5 py-4 text-sm text-muted-foreground">
            No offers yet. Create an offer to show a discount to customers who cancelled.
          </p>
        ) : (
          <div className="p-3">
            <SortableList
              items={order.filter((id) => byId.has(id))}
              onReorder={reorder}
              itemLabel={(id) => byId.get(id)?.name ?? id}
              itemClassName="px-3 py-3"
              renderItem={(id, i) => {
                const r = byId.get(id)!;
                return (
                  <>
                    <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                        <span className="text-sm font-medium">{r.name}</span>
                        {!r.enabled ? <Chip tone="gray">Disabled</Chip> : null}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground/80">If: </span>
                        {winbackConditionsSummary(r.conditions, lookups)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground/80">Then: </span>
                        {winbackOfferSummary(r)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <SwitchField
                        checked={r.enabled}
                        onCheckedChange={(v) => void toggle(r, v)}
                        ariaLabel={`${r.enabled ? "Disable" : "Enable"} ${r.name}`}
                      />
                      <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => setDeleting(r)}
                      >
                        Delete
                      </Button>
                    </div>
                  </>
                );
              }}
            />
          </div>
        )}
      </SettingsCard>

      {editing ? (
        <WinbackOfferDialog
          key={editing === "new" ? "new" : editing.id}
          biz={biz}
          offer={editing === "new" ? undefined : editing}
          options={options}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title="Delete this win-back offer?"
        description={
          <>
            Customers stop getting <strong>{deleting?.name}</strong>. An offer already shown stays
            open until it ends. You cannot undo this.
          </>
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const res = await post(deleteWinbackOfferAction, { biz, id: deleting.id });
          if (res.ok) toast.success(res.message ?? "Win-back offer deleted.");
          else toast.error(res.message ?? "We could not delete the offer.");
          router.refresh();
        }}
      />
    </>
  );
}

interface Draft {
  name: string;
  enabled: boolean;
  states: string[];
  daysGte: string;
  daysLt: string;
  reasonCodes: string[];
  categories: string[];
  monthsGte: string;
  monthsLt: string;
  plans: string[];
  coupon: string;
  validDays: string;
  waitMonths: string;
  showInPortal: boolean;
  emailOn: boolean;
  emailDays: string;
  /** Conditions this editor does not show (set through the API): kept as they are. */
  other: WinbackConditions;
}

const num = (n: number | undefined) => (n === undefined ? "" : String(n));

function toDraft(o: WinbackOfferRule | undefined): Draft {
  const c = o?.conditions ?? {};
  const {
    states,
    days_since,
    reason_codes,
    reason_categories,
    months_subscribed,
    plans,
    ...other
  } = c;
  return {
    name: o?.name ?? "",
    enabled: o?.enabled ?? true,
    states: states ?? [],
    daysGte: num(days_since?.gte),
    daysLt: num(days_since?.lt),
    reasonCodes: reason_codes ?? [],
    categories: reason_categories ?? [],
    monthsGte: num(months_subscribed?.gte),
    monthsLt: num(months_subscribed?.lt),
    plans: plans ?? [],
    coupon: o?.coupon ?? "",
    validDays: String(o?.valid_days ?? 14),
    waitMonths: String(o?.wait_months ?? 12),
    showInPortal: o?.show_in_portal ?? true,
    emailOn: o ? o.email_days != null : true,
    emailDays: (o?.email_days ?? [1, 3, 5]).join(", "),
    other,
  };
}

function range(gte: string, lt: string) {
  const r: { gte?: number; lt?: number } = {};
  if (gte.trim() !== "") r.gte = Number(gte);
  if (lt.trim() !== "") r.lt = Number(lt);
  return r.gte === undefined && r.lt === undefined ? undefined : r;
}

function toPayload(d: Draft) {
  const conditions: WinbackConditions = { ...d.other };
  if (d.states.length) conditions.states = d.states as WinbackState[];
  const days = range(d.daysGte, d.daysLt);
  if (days) conditions.days_since = days;
  if (d.reasonCodes.length) conditions.reason_codes = d.reasonCodes;
  if (d.categories.length) conditions.reason_categories = d.categories as ReasonCategory[];
  const months = range(d.monthsGte, d.monthsLt);
  if (months) conditions.months_subscribed = months;
  if (d.plans.length) conditions.plans = d.plans;
  return {
    name: d.name.trim(),
    enabled: d.enabled,
    conditions,
    coupon: d.coupon,
    valid_days: Number(d.validDays),
    wait_months: Number(d.waitMonths),
    show_in_portal: d.showInPortal,
    email_days: d.emailOn ? emailDaysOf(d.emailDays) : null,
  };
}

function RangeFields({
  label,
  unit,
  gte,
  lt,
  onGte,
  onLt,
}: {
  label: string;
  unit: string;
  gte: string;
  lt: string;
  onGte: (v: string) => void;
  onLt: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          type="number"
          min={0}
          step={1}
          value={gte}
          onChange={(e) => onGte(e.target.value)}
          aria-label={`${label}, at least`}
          placeholder={`At least (${unit})`}
        />
        <Input
          type="number"
          min={1}
          step={1}
          value={lt}
          onChange={(e) => onLt(e.target.value)}
          aria-label={`${label}, fewer than`}
          placeholder={`Fewer than (${unit})`}
        />
      </div>
    </div>
  );
}

function WinbackOfferDialog({
  biz,
  offer,
  options,
  onClose,
}: {
  biz: string;
  offer?: WinbackOfferRule;
  options: RuleOptions;
  onClose: () => void;
}) {
  const [d, setD] = React.useState(() => toDraft(offer));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const coupons =
    options.coupons.some((c) => c.value === d.coupon) || !d.coupon
      ? options.coupons
      : [...options.coupons, { value: d.coupon, label: d.coupon }];
  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent size="lg" className="flex max-h-[88vh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{offer ? "Edit win-back offer" : "Create win-back offer"}</DialogTitle>
          <DialogDescription>
            A discount for customers who cancelled. We check the offers from top to bottom, and the
            first enabled offer that applies is shown.
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={saveWinbackOfferAction}
          onSuccess={onClose}
          className="flex min-h-0 flex-1 flex-col gap-4"
        >
          <input type="hidden" name="biz" value={biz} />
          {offer ? <input type="hidden" name="id" value={offer.id} /> : null}
          <input type="hidden" name="payload" value={JSON.stringify(toPayload(d))} />
          <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-1">
            <Section title="Offer">
              <Field name="name" label="Name" required>
                <Input
                  name="name"
                  value={d.name}
                  onChange={(e) => set("name", e.target.value)}
                  maxLength={200}
                  placeholder="Price leavers, plan still running"
                />
              </Field>
              <Field
                name="wb_coupon"
                label="Coupon"
                required
                help="The discount the customer gets. Use a coupon that the cancel flow does not use."
              >
                <SelectField
                  value={d.coupon}
                  onValueChange={(v) => set("coupon", v)}
                  ariaLabel="Coupon"
                  options={[{ value: "", label: "Select a coupon" }, ...coupons]}
                />
              </Field>
              <Field
                name="wb_valid_days"
                label="Offer open for"
                help="Days from when the customer first sees the offer. From 3 to 90."
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={3}
                    max={90}
                    step={1}
                    value={d.validDays}
                    onChange={(e) => set("validDays", e.target.value)}
                    className="w-28 tabular-nums"
                    aria-label="Offer open for, days"
                  />
                  <span className="text-sm text-muted-foreground">days</span>
                </div>
              </Field>
              <Field
                name="wb_wait_months"
                label="Next offer after"
                help="A customer who got a win-back offer gets no other one for this long. From 1 to 36."
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={36}
                    step={1}
                    value={d.waitMonths}
                    onChange={(e) => set("waitMonths", e.target.value)}
                    className="w-28 tabular-nums"
                    aria-label="Next offer after, months"
                  />
                  <span className="text-sm text-muted-foreground">months</span>
                </div>
              </Field>
              <CheckboxField
                label="Show in the customer portal"
                hint="A banner on the portal's plan tab. Your app can always show the offer with TMB.winback."
                checked={d.showInPortal}
                onCheckedChange={(v) => set("showInPortal", v)}
              />
              <CheckboxField
                label="Email the offer after the customer cancels"
                hint="We send one email on each day that you set, also while the plan is still active. The emails stop when the customer takes the offer or the offer ends. Enable Win-back offer in Settings → Emails, or no email is sent."
                checked={d.emailOn}
                onCheckedChange={(v) => set("emailOn", v)}
              />
              {d.emailOn ? (
                <Field
                  name="wb_email_days"
                  label="Send emails"
                  help="Days after the customer cancels, separated by commas. Up to 5 days, each from 1 to 90."
                >
                  <div className="flex items-center gap-2">
                    <Input
                      inputMode="numeric"
                      value={d.emailDays}
                      onChange={(e) => set("emailDays", e.target.value)}
                      placeholder="1, 3, 5"
                      className="w-40 tabular-nums"
                      aria-label="Send emails, days after the customer cancels"
                    />
                    <span className="text-sm text-muted-foreground">days after the cancel</span>
                  </div>
                </Field>
              ) : null}
            </Section>

            <Section
              title="Applies when"
              help="Every condition that you set must be true. Leave a condition empty to ignore it."
            >
              <Field name="wb_states" label="Subscription">
                <MultiPick
                  options={WINBACK_STATES.map((s) => ({ value: s, label: STATE_LABEL[s] }))}
                  value={d.states}
                  onChange={(v) => set("states", v)}
                  any="Cancelled or ended"
                  ariaLabel="Subscription"
                />
              </Field>
              <RangeFields
                label="Days since the cancel or the end"
                unit="days"
                gte={d.daysGte}
                lt={d.daysLt}
                onGte={(v) => set("daysGte", v)}
                onLt={(v) => set("daysLt", v)}
              />
              <Field name="wb_reason_codes" label="Cancel reason">
                <MultiPick
                  options={options.reasons}
                  value={d.reasonCodes}
                  onChange={(v) => set("reasonCodes", v)}
                  any="Any reason"
                  ariaLabel="Cancel reason"
                />
              </Field>
              <Field name="wb_categories" label="Reason category">
                <MultiPick
                  options={REASON_CATEGORIES.map((c) => ({
                    value: c,
                    label: REASON_CATEGORY_LABEL[c],
                  }))}
                  value={d.categories}
                  onChange={(v) => set("categories", v)}
                  any="Any category"
                  ariaLabel="Reason category"
                />
              </Field>
              <RangeFields
                label="Months subscribed"
                unit="months"
                gte={d.monthsGte}
                lt={d.monthsLt}
                onGte={(v) => set("monthsGte", v)}
                onLt={(v) => set("monthsLt", v)}
              />
              <Field name="wb_plans" label="Plan">
                <MultiPick
                  options={options.plans}
                  value={d.plans}
                  onChange={(v) => set("plans", v)}
                  any="Any plan"
                  ariaLabel="Plan"
                />
              </Field>
            </Section>

            <CheckboxField
              label="Enabled"
              hint="A disabled offer is skipped."
              checked={d.enabled}
              onCheckedChange={(v) => set("enabled", v)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton>{offer ? "Save" : "Create"}</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
