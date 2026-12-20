import Link from "next/link";
import { listBusinesses } from "@/lib/api";
import { allows, requirePermission } from "@/lib/session";
import { apiSteps, getBusinessSetup, goLiveSteps, setupSteps } from "@/lib/setup-readiness";
import { billingModelLabel } from "@/lib/setup-answers";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/states";
import { Alert } from "@/components/ui/alert";
import { RecordCard } from "@/components/patterns/record-page";
import { StartTourLink } from "@/components/product-tour";
import { SetupStepList } from "@/components/setup/setup-step-list";
import { SetupHideButton } from "@/components/setup/setup-hide-button";
import { AgentSkillsCard } from "@/components/setup/agent-skills-card";
import { SeeItWorkCard } from "@/components/setup/see-it-work-card";
import { TRY_CHECKOUT_PERMS } from "@/components/setup/try-checkout";

export const dynamic = "force-dynamic";

/**
 * Get started: every setup step for how this business bills, the optional tracks it asked
 * for, and the per-member Hide. Each step completes from stored state (engine
 * `GET /v1/businesses/:biz/setup`); nothing here is ticked by hand.
 */
export default async function GetStartedPage({ params }: { params: Promise<{ biz: string }> }) {
  const { biz } = await params;
  const user = await requirePermission("settings:view");
  const [setup, businesses] = await Promise.all([
    getBusinessSetup(biz),
    listBusinesses().catch(() => null),
  ]);
  const business = businesses?.data.find((b) => b.id === biz);
  if (!setup)
    return <ErrorState description="We could not load the setup steps. Reload the page." />;

  const mode = {
    livemode: business?.livemode ?? "live",
    signupGateway: user.organization_signup_gateway,
  } as const;
  const steps = setupSteps(biz, setup, mode);
  const goLive = setup.go_live;
  const base = `/businesses/${biz}`;
  const models = setup.billing_models;
  const tracks = setup.onboarding_tracks ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Get started"
        description={
          setup.ready
            ? goLive && goLive.completed < goLive.total
              ? "Every setup step is done. Next, get ready to go live."
              : "Every setup step is done. This business can bill."
            : `${setup.completed} of ${setup.total} steps done. Each step completes when the work is done.`
        }
        actions={<SetupHideButton biz={biz} hidden={setup.hidden === true} />}
      />

      {setup.hidden ? (
        <Alert tone="info">
          Get started is hidden from your menu and from Home. Other members still see it.
        </Alert>
      ) : null}

      {setup.test_checkout !== undefined ? (
        <SeeItWorkCard
          biz={biz}
          checkout={setup.test_checkout}
          canTry={allows(user, [...TRY_CHECKOUT_PERMS], "admin")}
        />
      ) : null}

      <RecordCard
        title="Set up how you bill"
        meta={
          models
            ? models.map(billingModelLabel).join(", ")
            : "You did not say how you bill. These are the steps every business needs."
        }
        actions={
          <Link
            href={`${base}/settings/business-profile`}
            className="text-sm text-primary hover:underline"
          >
            Change how you bill
          </Link>
        }
      >
        <SetupStepList steps={steps} lead />
        <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
          To see the product work first,{" "}
          <Link href={`${base}/transfer`} className="text-primary hover:underline">
            load sample data
          </Link>
          . It adds a catalog, customers and subscriptions that you can delete. <StartTourLink />
        </p>
      </RecordCard>

      {goLive ? (
        <RecordCard
          title="Go live"
          meta={`${goLive.completed} of ${goLive.total} steps done in live mode`}
        >
          <SetupStepList steps={goLiveSteps(biz, goLive, mode)} />
          <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
            These steps read your live business, which bills real customers. You can use live mode
            before you do them all.
          </p>
        </RecordCard>
      ) : null}

      {tracks.includes("api") ? (
        <RecordCard title="Connect your app with the API">
          <SetupStepList steps={apiSteps(setup)} />
        </RecordCard>
      ) : null}

      <AgentSkillsCard />

      {tracks.includes("import") ? (
        <RecordCard title="Move your data">
          <SetupStepList
            steps={[
              {
                id: "import",
                done: setup.imported,
                label: "Import your data",
                detail:
                  "Import your catalog, customers and subscriptions from CSV files. Do this in test mode first.",
                href: `${base}/imports`,
                cta: "Open import",
              },
            ]}
          />
        </RecordCard>
      ) : null}
    </div>
  );
}
