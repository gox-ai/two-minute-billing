import type * as React from "react";
import { CheckboxField } from "@/components/ui/checkbox";
import type { BillingModelId } from "@/lib/billing-models";
import {
  BILLING_MODEL_OPTIONS,
  ONBOARDING_TRACK_OPTIONS,
  billingModelLabel,
  type OnboardingTrack,
} from "@/lib/setup-answers";

/** A checkbox group: a fieldset, so the group's name is a legend, not a dangling label. */
function Group({
  legend,
  help,
  children,
}: {
  legend: string;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm leading-relaxed font-medium">{legend}</legend>
      {help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
      <div className="pt-1">{children}</div>
    </fieldset>
  );
}

/** The four billing models, as one group of checkboxes posting `billing_models`. */
export function BillingModelFields({
  saved,
  legend = "How do you bill your customers?",
  help,
}: {
  saved?: BillingModelId[] | null;
  legend?: string;
  help?: string;
}) {
  return (
    <Group legend={legend} help={help}>
      <div className="grid gap-3 sm:grid-cols-2">
        {BILLING_MODEL_OPTIONS.map((o) => (
          <CheckboxField
            key={o.value}
            name="billing_models"
            value={o.value}
            label={billingModelLabel(o.value)}
            hint={o.hint}
            defaultChecked={saved?.includes(o.value) ?? false}
          />
        ))}
      </div>
    </Group>
  );
}

/** Optional tracks: moving data in, and connecting an app. Posts `onboarding_tracks`. */
export function OnboardingTrackFields({
  saved,
  legend = "Also show me how to start",
}: {
  saved?: OnboardingTrack[] | null;
  legend?: string;
}) {
  return (
    <Group legend={legend}>
      <div className="space-y-3">
        {ONBOARDING_TRACK_OPTIONS.map((o) => (
          <CheckboxField
            key={o.value}
            name="onboarding_tracks"
            value={o.value}
            label={o.label}
            defaultChecked={saved?.includes(o.value) ?? false}
          />
        ))}
      </div>
    </Group>
  );
}
