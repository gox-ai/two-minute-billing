"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { ActionForm } from "@/components/form/action-form";
import { Field } from "@/components/form/field";
import { MetadataRows } from "@/components/form/metadata-rows";
import { MoneyInput } from "@/components/form/money-input";
import { SubmitButton } from "@/components/form/submit-button";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SelectField } from "@/components/ui/select-field";
import { SwitchField } from "@/components/ui/switch";
import { metaRows, type MetaRow } from "@/lib/metadata-rows";
import { toMajorInput } from "@/lib/money";
import { REASON_CATEGORIES, REASON_CATEGORY_LABEL } from "@/lib/reason-categories";
import {
  PERIOD_LABEL,
  RULE_PERIODS,
  RULE_STATUSES,
  STATUS_LABEL,
  type RetentionRule,
  type RuleConditions,
  type RuleExperiment,
  type RuleOffers,
} from "@/lib/retention-rules";
import { saveRetentionRuleAction } from "@/app/(dashboard)/businesses/[biz]/settings/retention/actions";

export interface Option {
  value: string;
  label: string;
}

export interface RuleOptions {
  /** The reasons the cancel flow offers. */
  reasons: Option[];
  /** Plan products. */
  plans: Option[];
  /** Active recurring plan prices. */
  prices: Option[];
  /** Active coupons, by code. */
  coupons: Option[];
  currencies: string[];
}

/** A list of values with the selected ones missing from `options` kept visible. */
function withKept(options: Option[], value: string[]): Option[] {
  const known = new Set(options.map((o) => o.value));
  return [...options, ...value.filter((v) => !known.has(v)).map((v) => ({ value: v, label: v }))];
}

/** Multi-select in a popover of checkboxes. Empty = the condition is not used. */
export function MultiPick({
  id,
  options,
  value,
  onChange,
  any,
  ariaLabel,
}: {
  id?: string;
  options: Option[];
  value: string[];
  onChange: (next: string[]) => void;
  /** Trigger text when nothing is selected. */
  any: string;
  ariaLabel: string;
}) {
  const all = withKept(options, value);
  const label =
    value.length === 0
      ? any
      : value.length === 1
        ? (all.find((o) => o.value === value[0])?.label ?? "1 selected")
        : `${value.length} selected`;
  const toggle = (v: string) =>
    // Options' order, so the same selection always gives the same rule.
    onChange(
      all
        .filter((o) => (o.value === v ? !value.includes(v) : value.includes(o.value)))
        .map((o) => o.value),
    );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="w-full justify-between font-normal"
          aria-label={ariaLabel}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-72 w-72 overflow-y-auto p-1">
        {all.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">Nothing to select yet.</p>
        ) : (
          all.map((o) => (
            <CheckboxField
              key={o.value}
              label={o.label}
              checked={value.includes(o.value)}
              onCheckedChange={() => toggle(o.value)}
              className="rounded-md px-2 py-1.5 hover:bg-accent"
            />
          ))
        )}
      </PopoverContent>
    </Popover>
  );
}

interface Draft {
  name: string;
  enabled: boolean;
  reasonCodes: string[];
  categories: string[];
  monthsGte: string;
  monthsLt: string;
  mrrCurrency: string;
  mrrGte: string;
  mrrLt: string;
  paidCurrency: string;
  paidGte: string;
  paidLt: string;
  plans: string[];
  periods: string[];
  statuses: string[];
  customerMeta: MetaRow[];
  subscriptionMeta: MetaRow[];
  offers: OffersDraft;
  test: boolean;
  controlPercent: string;
  variantB: boolean;
  variantPercent: string;
  variantOffers: OffersDraft;
}

interface OffersDraft {
  pause: boolean;
  pauseMonths: string;
  pauseChoice: boolean;
  downgrade: string;
  coupon: string;
  contactUrl: string;
}

function toOffersDraft(o: RuleOffers | undefined): OffersDraft {
  return {
    pause: !!o?.pause,
    pauseMonths: o?.pause ? (o.pause.months === null ? "none" : String(o.pause.months)) : "3",
    pauseChoice: o?.pause?.customer_chooses ?? false,
    downgrade: o?.downgrade?.price ?? "",
    coupon: o?.discount?.coupon ?? "",
    contactUrl: o?.contact?.url ?? "",
  };
}

function toOffers(d: OffersDraft): RuleOffers {
  const offers: RuleOffers = {};
  if (d.pause) {
    const months = d.pauseMonths === "none" ? null : Number(d.pauseMonths);
    offers.pause = { months, customer_chooses: months !== null && d.pauseChoice };
  }
  if (d.downgrade) offers.downgrade = { price: d.downgrade };
  if (d.coupon) offers.discount = { coupon: d.coupon };
  if (d.contactUrl.trim()) offers.contact = { url: d.contactUrl.trim() };
  return offers;
}

const str = (n: number | undefined) => (n === undefined ? "" : String(n));

function toDraft(rule: RetentionRule | undefined, currencies: string[]): Draft {
  const c = rule?.conditions ?? {};
  const o = rule?.offers ?? {};
  const x = rule?.experiment ?? null;
  return {
    name: rule?.name ?? "",
    enabled: rule?.enabled ?? true,
    reasonCodes: c.reason_codes ?? [],
    categories: c.reason_categories ?? [],
    monthsGte: str(c.months_subscribed?.gte),
    monthsLt: str(c.months_subscribed?.lt),
    mrrCurrency: c.mrr?.currency ?? currencies[0] ?? "USD",
    mrrGte: str(c.mrr?.gte_minor),
    mrrLt: str(c.mrr?.lt_minor),
    paidCurrency: c.total_paid?.currency ?? currencies[0] ?? "USD",
    paidGte: str(c.total_paid?.gte_minor),
    paidLt: str(c.total_paid?.lt_minor),
    plans: c.plans ?? [],
    periods: c.billing_periods ?? [],
    statuses: c.statuses ?? [],
    customerMeta: metaRows(c.customer_metadata),
    subscriptionMeta: metaRows(c.subscription_metadata),
    offers: toOffersDraft(o),
    test: !!x,
    controlPercent: x ? String(x.control_percent) : "10",
    variantB: !!x?.variant_b,
    variantPercent: x?.variant_b ? String(x.variant_b.percent) : "50",
    variantOffers: toOffersDraft(x?.variant_b?.offers),
  };
}

const int = (s: string) => {
  if (s.trim() === "") return undefined;
  const n = Math.floor(Number(s));
  return Number.isFinite(n) ? n : undefined;
};

const metaObject = (rows: MetaRow[]) => {
  const out: Record<string, string> = {};
  for (const r of rows) if (r.key.trim()) out[r.key.trim()] = r.value;
  return Object.keys(out).length ? out : undefined;
};

/** The draft as the API takes it. A blank condition is left out, so it does not apply. */
function toPayload(d: Draft) {
  const conditions: RuleConditions = {};
  if (d.reasonCodes.length) conditions.reason_codes = d.reasonCodes;
  if (d.categories.length) conditions.reason_categories = d.categories as never;
  const gte = int(d.monthsGte);
  const lt = int(d.monthsLt);
  if (gte !== undefined || lt !== undefined)
    conditions.months_subscribed = {
      ...(gte !== undefined ? { gte } : {}),
      ...(lt !== undefined ? { lt } : {}),
    };
  const money = (g: string, l: string, currency: string) => {
    const a = int(g);
    const b = int(l);
    return a !== undefined || b !== undefined
      ? {
          ...(a !== undefined ? { gte_minor: a } : {}),
          ...(b !== undefined ? { lt_minor: b } : {}),
          currency,
        }
      : undefined;
  };
  const mrr = money(d.mrrGte, d.mrrLt, d.mrrCurrency);
  if (mrr) conditions.mrr = mrr;
  const paid = money(d.paidGte, d.paidLt, d.paidCurrency);
  if (paid) conditions.total_paid = paid;
  if (d.plans.length) conditions.plans = d.plans;
  if (d.periods.length) conditions.billing_periods = d.periods as never;
  if (d.statuses.length) conditions.statuses = d.statuses as never;
  const cm = metaObject(d.customerMeta);
  if (cm) conditions.customer_metadata = cm;
  const sm = metaObject(d.subscriptionMeta);
  if (sm) conditions.subscription_metadata = sm;

  const offers = toOffers(d.offers);
  let experiment: RuleExperiment | null = null;
  if (d.test) {
    experiment = { control_percent: int(d.controlPercent) ?? 0 };
    if (d.variantB)
      experiment.variant_b = {
        percent: int(d.variantPercent) ?? 0,
        offers: toOffers(d.variantOffers),
      };
  }
  return { name: d.name.trim(), enabled: d.enabled, conditions, offers, experiment };
}

const PAUSE_OPTIONS = [
  ...Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: `${i + 1} month${i === 0 ? "" : "s"}`,
  })),
  { value: "none", label: "No end date" },
];

export function Section({
  title,
  help,
  children,
}: {
  title: string;
  help?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-t pt-4 first:border-t-0 first:pt-0">
      <div>
        <h3 className="m-0 text-sm font-semibold">{title}</h3>
        {help ? <p className="m-0 mt-1 text-xs text-muted-foreground">{help}</p> : null}
      </div>
      {children}
    </section>
  );
}

function MoneyRangeFields({
  label,
  currencies,
  currency,
  onCurrency,
  gte,
  lt,
  onGte,
  onLt,
}: {
  label: string;
  currencies: string[];
  currency: string;
  onCurrency: (c: string) => void;
  gte: string;
  lt: string;
  onGte: (minor: string) => void;
  onLt: (minor: string) => void;
}) {
  // Prefill once, at the currency stored with the rule: a later currency change must
  // not rewrite what the person typed.
  const [initial] = React.useState({
    gte: gte === "" ? undefined : toMajorInput(Number(gte), currency),
    lt: lt === "" ? undefined : toMajorInput(Number(lt), currency),
  });
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="grid gap-3 sm:grid-cols-3">
        {currencies.length > 1 ? (
          <SelectField
            value={currency}
            onValueChange={onCurrency}
            ariaLabel={`${label} currency`}
            options={currencies.map((c) => ({ value: c, label: c }))}
          />
        ) : null}
        <MoneyInput
          currency={currency}
          defaultMajor={initial.gte}
          onMinorChange={onGte}
          aria-label={`${label}, at least`}
          placeholder="At least"
        />
        <MoneyInput
          currency={currency}
          defaultMajor={initial.lt}
          onMinorChange={onLt}
          aria-label={`${label}, under`}
          placeholder="Under"
        />
      </div>
    </div>
  );
}

function OffersFields({
  value,
  onChange,
  options,
  prefix,
}: {
  value: OffersDraft;
  onChange: (v: OffersDraft) => void;
  options: RuleOptions;
  prefix: string;
}) {
  const upd = <K extends keyof OffersDraft>(k: K, v: OffersDraft[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <>
      <CheckboxField
        label="Offer a pause"
        checked={value.pause}
        onCheckedChange={(v) => upd("pause", v)}
      />
      {value.pause ? (
        <div className="flex flex-col gap-3 pl-6">
          <Field name={`${prefix}_pause_months`} label="Pause length">
            <SelectField
              value={value.pauseMonths}
              onValueChange={(v) => upd("pauseMonths", v)}
              ariaLabel="Pause length"
              options={PAUSE_OPTIONS}
              className="w-full sm:w-56"
            />
          </Field>
          {value.pauseMonths !== "none" ? (
            <CheckboxField
              label="The customer selects the length"
              hint="From 1 month to the pause length."
              checked={value.pauseChoice}
              onCheckedChange={(v) => upd("pauseChoice", v)}
            />
          ) : null}
        </div>
      ) : null}
      <Field
        name={`${prefix}_downgrade`}
        label="Offer a cheaper plan"
        help="The plan change starts at the next renewal (now, during a trial)."
      >
        <SelectField
          value={value.downgrade}
          onValueChange={(v) => upd("downgrade", v)}
          ariaLabel="Cheaper plan"
          options={[
            { value: "", label: "No plan offer" },
            ...withKept(options.prices, value.downgrade ? [value.downgrade] : []),
          ]}
        />
      </Field>
      <Field
        name={`${prefix}_coupon`}
        label="Offer a coupon"
        help="The customer gets this coupon only from this offer."
      >
        <SelectField
          value={value.coupon}
          onValueChange={(v) => upd("coupon", v)}
          ariaLabel="Coupon"
          options={[
            { value: "", label: "No coupon offer" },
            ...withKept(options.coupons, value.coupon ? [value.coupon] : []),
          ]}
        />
      </Field>
      <Field
        name={`${prefix}_contact`}
        label="Offer “Contact us”"
        help="A link to your help or contact page. Empty means no contact offer."
      >
        <Input
          type="url"
          value={value.contactUrl}
          onChange={(e) => upd("contactUrl", e.target.value)}
          placeholder="https://"
          maxLength={2000}
        />
      </Field>
    </>
  );
}

function RuleForm({
  biz,
  rule,
  options,
  onDone,
  onCancel,
}: {
  biz: string;
  rule?: RetentionRule;
  options: RuleOptions;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [d, setD] = React.useState(() => toDraft(rule, options.currencies));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const payload = JSON.stringify(toPayload(d));

  return (
    <ActionForm
      action={saveRetentionRuleAction}
      onSuccess={onDone}
      className="flex min-h-0 flex-1 flex-col gap-4"
    >
      <input type="hidden" name="biz" value={biz} />
      {rule ? <input type="hidden" name="id" value={rule.id} /> : null}
      <input type="hidden" name="payload" value={payload} />
      <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-1">
        <Section title="Rule">
          <Field name="name" label="Name" required>
            <Input
              name="name"
              value={d.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={100}
              placeholder="Price-sensitive annual customers"
            />
          </Field>
        </Section>

        <Section
          title="Applies when"
          help="Every condition that you set must be true. Leave a condition empty to ignore it. A rule with no conditions applies to every cancel."
        >
          <Field
            name="rr_reason_codes"
            label="Cancel reason"
            help="A rule with a reason condition makes the portal ask the reason before it shows offers."
          >
            <MultiPick
              options={options.reasons}
              value={d.reasonCodes}
              onChange={(v) => set("reasonCodes", v)}
              any="Any reason"
              ariaLabel="Cancel reason"
            />
          </Field>
          <Field
            name="rr_categories"
            label="Reason category"
            help="Set the category of a reason on the Reason codes page."
          >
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
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Months subscribed</span>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                type="number"
                min={0}
                step={1}
                value={d.monthsGte}
                onChange={(e) => set("monthsGte", e.target.value)}
                aria-label="Months subscribed, at least"
                placeholder="At least"
              />
              <Input
                type="number"
                min={1}
                step={1}
                value={d.monthsLt}
                onChange={(e) => set("monthsLt", e.target.value)}
                aria-label="Months subscribed, fewer than"
                placeholder="Fewer than"
              />
            </div>
          </div>
          <MoneyRangeFields
            label="Monthly recurring revenue"
            currencies={options.currencies}
            currency={d.mrrCurrency}
            onCurrency={(c) => set("mrrCurrency", c)}
            gte={d.mrrGte}
            lt={d.mrrLt}
            onGte={(m) => set("mrrGte", m)}
            onLt={(m) => set("mrrLt", m)}
          />
          <MoneyRangeFields
            label="Total paid"
            currencies={options.currencies}
            currency={d.paidCurrency}
            onCurrency={(c) => set("paidCurrency", c)}
            gte={d.paidGte}
            lt={d.paidLt}
            onGte={(m) => set("paidGte", m)}
            onLt={(m) => set("paidLt", m)}
          />
          <p className="m-0 -mt-2 text-xs text-muted-foreground">
            A money range applies only to a subscription that bills in the same currency.
          </p>
          <Field name="rr_plans" label="Plan">
            <MultiPick
              options={options.plans}
              value={d.plans}
              onChange={(v) => set("plans", v)}
              any="Any plan"
              ariaLabel="Plan"
            />
          </Field>
          <Field name="rr_periods" label="Billing period">
            <MultiPick
              options={RULE_PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }))}
              value={d.periods}
              onChange={(v) => set("periods", v)}
              any="Any billing period"
              ariaLabel="Billing period"
            />
          </Field>
          <Field name="rr_statuses" label="Subscription status">
            <MultiPick
              options={RULE_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
              value={d.statuses}
              onChange={(v) => set("statuses", v)}
              any="Any status"
              ariaLabel="Subscription status"
            />
          </Field>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Customer metadata</span>
            <MetadataRows
              rows={d.customerMeta}
              onChange={(r) => set("customerMeta", r)}
              addLabel="+ Add key"
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Subscription metadata</span>
            <MetadataRows
              rows={d.subscriptionMeta}
              onChange={(r) => set("subscriptionMeta", r)}
              addLabel="+ Add key"
            />
          </div>
        </Section>

        <Section
          title="Offers"
          help="The offers that the customer sees when this rule applies. Leave all of them off to show no offers."
        >
          <OffersFields
            value={d.offers}
            onChange={(v) => set("offers", v)}
            options={options}
            prefix="rr"
          />
        </Section>

        <Section
          title="Test this rule"
          help="Each customer always sees the same group. The portal report shows the results."
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Test this rule</span>
            <SwitchField
              checked={d.test}
              onCheckedChange={(v) => set("test", v)}
              ariaLabel="Test this rule"
            />
          </div>
          {d.test ? (
            <>
              <Field
                name="rr_control_percent"
                label="Control group (no offers)"
                help="The percent of customers who see no offers. From 0 to 50."
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={50}
                  step={1}
                  value={d.controlPercent}
                  onChange={(e) => set("controlPercent", e.target.value)}
                  className="w-28 tabular-nums"
                />
              </Field>
              <CheckboxField
                label="Add a Variant B"
                hint="Variant B has its own offers. The first group keeps the offers above."
                checked={d.variantB}
                onCheckedChange={(v) => set("variantB", v)}
              />
              {d.variantB ? (
                <div className="flex flex-col gap-4 pl-6">
                  <Field
                    name="rr_variant_percent"
                    label="Variant B share"
                    help="The percent of the customers outside the control group. From 1 to 99."
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={99}
                      step={1}
                      value={d.variantPercent}
                      onChange={(e) => set("variantPercent", e.target.value)}
                      className="w-28 tabular-nums"
                    />
                  </Field>
                  <OffersFields
                    value={d.variantOffers}
                    onChange={(v) => set("variantOffers", v)}
                    options={options}
                    prefix="rr_b"
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </Section>

        <CheckboxField
          label="Enabled"
          hint="A disabled rule is skipped when the portal checks the rules."
          checked={d.enabled}
          onCheckedChange={(v) => set("enabled", v)}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <SubmitButton>{rule ? "Save" : "Create"}</SubmitButton>
      </DialogFooter>
    </ActionForm>
  );
}

/** Create or edit one retention rule. The form mounts on open, so each open starts clean. */
export function RetentionRuleDialog({
  biz,
  rule,
  options,
  open,
  onOpenChange,
}: {
  biz: string;
  /** Present when editing. */
  rule?: RetentionRule;
  options: RuleOptions;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="flex max-h-[88vh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{rule ? "Edit retention rule" : "Create retention rule"}</DialogTitle>
          <DialogDescription>
            When a customer starts to cancel in the portal, we check the rules from top to bottom.
            The first enabled rule that applies decides the offers.
          </DialogDescription>
        </DialogHeader>
        <RuleForm
          biz={biz}
          rule={rule}
          options={options}
          onDone={() => onOpenChange(false)}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
