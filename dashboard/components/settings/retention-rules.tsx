"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Chip } from "@/components/patterns/chip";
import { SettingsCard } from "@/components/settings/settings-layout";
import { RetentionRuleDialog, type RuleOptions } from "@/components/settings/retention-rule-dialog";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { SortableList } from "@/components/ui/sortable-list";
import { SwitchField } from "@/components/ui/switch";
import { Alert } from "@/components/ui/alert";
import { useDefaultState } from "@/lib/use-default-state";
import { money } from "@/lib/format";
import {
  conditionsSummary,
  offersSummary,
  type PreviewResult,
  type RetentionRule,
  type RuleLookups,
  type RuleOffers,
} from "@/lib/retention-rules";
import {
  deleteRetentionRuleAction,
  previewRetentionAction,
  openCancelPreviewAction,
  searchTestSubscriptionsAction,
  type SubscriptionChoice,
  reorderRetentionRulesAction,
  setRetentionRuleEnabledAction,
} from "@/app/(dashboard)/businesses/[biz]/settings/retention/actions";

function post(
  action: (prev: null, fd: FormData) => Promise<{ ok: boolean; message?: string }>,
  fields: Record<string, string>,
) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return action(null, fd);
}

/** Settings → Retention rules: the ordered list, the editor and the test panel. */
export function RetentionRules({
  biz,
  rules,
  options,
  defaultOffers,
  portalHref,
}: {
  biz: string;
  rules: RetentionRule[];
  options: RuleOptions;
  /** The business's default offers (Customer portal settings), as a rule's offers. */
  defaultOffers: RuleOffers;
  portalHref: string;
}) {
  const router = useRouter();
  const lookups: RuleLookups = React.useMemo(
    () => ({
      reasons: Object.fromEntries(options.reasons.map((o) => [o.value, o.label])),
      plans: Object.fromEntries(options.plans.map((o) => [o.value, o.label])),
      prices: Object.fromEntries(options.prices.map((o) => [o.value, o.label])),
    }),
    [options],
  );
  const byId = new Map(rules.map((r) => [r.id, r]));
  const [order, setOrder] = useDefaultState(
    rules.map((r) => r.id),
    (o) => o.join(","),
  );
  const [editing, setEditing] = React.useState<RetentionRule | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<RetentionRule | null>(null);

  async function reorder(next: string[]) {
    const before = order;
    setOrder(next);
    const res = await post(reorderRetentionRulesAction, { biz, ids: next.join(",") });
    if (!res.ok) {
      setOrder(before);
      toast.error(res.message ?? "We could not change the order.");
    } else router.refresh();
  }

  async function toggle(rule: RetentionRule, enabled: boolean) {
    const res = await post(setRetentionRuleEnabledAction, {
      biz,
      id: rule.id,
      enabled: String(enabled),
    });
    if (res.ok) toast.success(res.message ?? "Retention rule saved.");
    else toast.error(res.message ?? "We could not change the rule.");
    router.refresh();
  }

  const enabledCount = rules.filter((r) => r.enabled).length;

  return (
    <>
      <SettingsCard
        title="Rules"
        meta={
          rules.length === 0
            ? "None created"
            : `${enabledCount} enabled${rules.length > enabledCount ? ` · ${rules.length - enabledCount} disabled` : ""}`
        }
        actions={
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="mr-1 size-3.5" aria-hidden />
            Create rule
          </Button>
        }
        footer={
          rules.length > 1 ? (
            <span className="text-muted-foreground">
              We check the rules from top to bottom. Drag a rule to change the order.
            </span>
          ) : undefined
        }
      >
        {rules.length === 0 ? (
          <p className="m-0 px-5 py-4 text-sm text-muted-foreground">
            No rules yet. Every customer who starts to cancel gets the default offers.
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
                        {r.experiment ? <Chip tone="blue">Testing</Chip> : null}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground/80">If: </span>
                        {conditionsSummary(r.conditions, lookups)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground/80">Then: </span>
                        {offersSummary(r.offers, lookups)}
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
        <div className="flex flex-col gap-1 bg-muted/40 px-5 py-3">
          <span className="text-sm font-medium">
            If no rule applies: the default offers
            <span className="font-normal text-muted-foreground"> · </span>
            <Link href={portalHref} className="font-normal text-primary hover:underline">
              Change on the Customer portal page
            </Link>
          </span>
          <span className="text-sm text-muted-foreground">
            {offersSummary(defaultOffers, lookups)}
          </span>
        </div>
      </SettingsCard>

      {editing ? (
        <RetentionRuleDialog
          // A new key per target, so the form never keeps the draft of another rule.
          key={editing === "new" ? "new" : editing.id}
          biz={biz}
          rule={editing === "new" ? undefined : editing}
          options={options}
          open
          onOpenChange={(o) => {
            if (!o) setEditing(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title="Delete this retention rule?"
        description={
          <>
            Customers who start to cancel stop seeing the offers of{" "}
            <strong>{deleting?.name}</strong>. You cannot undo this.
          </>
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const res = await post(deleteRetentionRuleAction, { biz, id: deleting.id });
          if (res.ok) toast.success(res.message ?? "Retention rule deleted.");
          else toast.error(res.message ?? "We could not delete the rule.");
          router.refresh();
        }}
      />

      <TestPanel biz={biz} rules={rules} options={options} />
    </>
  );
}

function describeOffer(o: PreviewResult["offers"][number], currency: string): string {
  switch (o.offer) {
    case "pause":
      return o.months === null
        ? "Pause with no end date"
        : `Pause for ${o.months} ${o.months === 1 ? "month" : "months"}${
            o.customer_chooses ? ", the customer selects the length" : ""
          }`;
    case "downgrade": {
      const every = o.interval_count > 1 ? `${o.interval_count} ${o.interval}s` : o.interval;
      return `Cheaper plan: ${o.plan}, ${money(o.amount_minor, currency)} every ${every}`;
    }
    case "discount":
      return `Coupon: ${o.summary}`;
    case "contact":
      return `Contact us: ${o.url}`;
  }
}

/** Runs the rules on a real subscription and shows what its customer would see. */
function TestPanel({
  biz,
  rules,
  options,
}: {
  biz: string;
  rules: RetentionRule[];
  options: RuleOptions;
}) {
  const [sub, setSub] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [choices, setChoices] = React.useState<SubscriptionChoice[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [opening, setOpening] = React.useState(false);
  const [openError, setOpenError] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = React.useRef(0);
  const search = React.useCallback(
    (q: string, delay = 250) => {
      if (timer.current) clearTimeout(timer.current);
      const mine = ++seq.current;
      timer.current = setTimeout(async () => {
        setSearching(true);
        const found = await searchTestSubscriptionsAction(biz, q);
        if (mine !== seq.current) return;
        setChoices(found);
        setSearching(false);
      }, delay);
    },
    [biz],
  );
  React.useEffect(() => search("", 0), [search]);
  const selected = choices.find((c) => c.id === sub);
  const openFlow = async () => {
    setOpening(true);
    setOpenError(null);
    const res = await openCancelPreviewAction(biz, sub);
    setOpening(false);
    if (res.ok) setPreview(res.url);
    else setOpenError(res.message);
  };
  const [pending, startTransition] = React.useTransition();
  const [outcome, setOutcome] = React.useState<
    { ok: true; result: PreviewResult } | { ok: false; message: string } | null
  >(null);

  const run = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => setOutcome(await previewRetentionAction(biz, sub, reason)));
  };
  const matched = outcome?.ok ? rules.find((r) => r.id === outcome.result.rule) : undefined;

  return (
    <SettingsCard
      title="Test a subscription"
      meta="Nothing changes"
      footer={
        <span className="text-muted-foreground">
          This test uses your rules as saved. The cancel flow opens as its customer sees it, as a
          preview: offers and the cancel change nothing, and the customer is not told.
        </span>
      }
    >
      <form onSubmit={run} className="flex flex-col gap-4 px-5 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Subscription</Label>
            <Combobox
              value={sub}
              onValueChange={(v) => {
                setSub(v);
                setOutcome(null);
              }}
              ariaLabel="Subscription"
              placeholder="Select a subscription…"
              searchPlaceholder="Search by customer name, email or subscription ID"
              emptyMessage="No subscription matches."
              onSearchChange={(q) => search(q)}
              loading={searching}
              selectedLabel={selected ? `${selected.label} \u00b7 ${selected.id}` : undefined}
              contentClassName="w-(--radix-popover-trigger-width) min-w-80"
              options={choices.map((c) => ({ value: c.id, label: c.label, hint: c.hint }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rr-test-reason" className="text-sm font-medium">
              Cancel reason
            </Label>
            <SelectField
              id="rr-test-reason"
              value={reason}
              onValueChange={setReason}
              ariaLabel="Cancel reason"
              options={[{ value: "", label: "No reason given" }, ...options.reasons]}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" disabled={pending || !sub.trim()}>
            {pending ? "Testing…" : "Test"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={opening || !sub.trim()}
            onClick={() => void openFlow()}
          >
            {opening ? "Opening…" : "Open the cancel flow"}
          </Button>
        </div>
        {openError ? <Alert tone="error">{openError}</Alert> : null}
        {outcome && !outcome.ok ? <Alert tone="error">{outcome.message}</Alert> : null}
        {outcome?.ok ? (
          <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-4 text-sm">
            <p className="m-0">
              <span className="font-medium">Rule that applies: </span>
              {outcome.result.rule === null
                ? "None. The default offers apply."
                : (matched?.name ?? outcome.result.rule)}
            </p>
            {outcome.result.offers.length === 0 ? (
              <p className="m-0 text-muted-foreground">The customer sees no offers.</p>
            ) : (
              <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
                {outcome.result.offers.map((o, i) => (
                  <li key={i}>{describeOffer(o, outcome.result.currency)}</li>
                ))}
              </ul>
            )}
            {outcome.result.reason_first && !reason ? (
              <p className="m-0 text-xs text-muted-foreground">
                Your rules look at the cancel reason, and no reason was given. Select a reason to
                see the offers for it.
              </p>
            ) : null}
          </div>
        ) : null}
      </form>
      <Dialog open={preview !== null} onOpenChange={(o) => (o ? null : setPreview(null))}>
        <DialogContent size="lg" className="flex max-h-[92vh] flex-col">
          <DialogHeader>
            <DialogTitle>Cancel flow preview</DialogTitle>
            <DialogDescription>
              What the customer sees. Nothing you select here changes the subscription.
            </DialogDescription>
          </DialogHeader>
          {preview ? (
            <iframe
              title="Cancel flow preview"
              src={preview}
              className="h-[70vh] w-full rounded-md border bg-background"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </SettingsCard>
  );
}
