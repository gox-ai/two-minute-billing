import { listBusinesses, listSubscriptions } from "@/lib/api";
import { getGatewayCatalogOrEmpty } from "@/lib/api/gateways";
import { listCustomFieldDefinitions, type CustomFieldDefinition } from "@/lib/api/custom-fields";
import { allows, requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { SubscriptionsTable } from "@/components/subscriptions/subscriptions-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { TestLimitNotice } from "@/components/test-limits";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function SubscriptionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ biz }, search] = await Promise.all([params, searchParams]);
  const user = await requirePermission("subscriptions:view", "manager");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  // Business Home's plan mix links here as `?plan=<product>&status=active`, the
  // same set that panel counts. Both land as visible, clearable filter rows.
  const initialFilters = urlFilters(search, { plan: true, status: true, currency: true });

  // tz: dates render in the business timezone, not UTC — the engine's term boundaries
  // are midnight in that zone.
  const chrome: Chrome = {
    page: {
      title: "Subscriptions",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Subscriptions" },
      ],
    },
    biz,
    canImport: allows(user, "imports:manage", "admin"),
    tz: bizRow?.timezone ?? null,
    initialFilters,
  };

  // Create/Import live in the list top bar; the table owns its empty state.
  return (
    <ListStream
      fallback={
        <SubscriptionsTable {...chrome} {...PENDING_PAGE} gatewayCatalog={[]} customFields={[]} />
      }
    >
      <SubscriptionsRows chrome={chrome} livemode={bizRow?.livemode} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<
  React.ComponentProps<typeof SubscriptionsTable>,
  "biz" | "canImport" | "tz" | "initialFilters"
> & { page: { title: string; breadcrumbs: { label: string; href?: string }[] } };

async function SubscriptionsRows({
  chrome,
  livemode,
}: {
  chrome: Chrome;
  livemode: string | undefined;
}) {
  const { biz } = chrome;
  let subscriptions, customFields, gatewayCatalog;
  try {
    // First page only — the list is paginated server-side (docs/GUIDE.md §3.4)
    // and later pages stream in through /api/lists/subscriptions.
    [subscriptions, customFields, gatewayCatalog] = await Promise.all([
      listSubscriptions(biz, undefined, { limit: PAGE_SIZE }),
      // Custom fields are admin-defined and per-business, so the filter builder can
      // only learn them at runtime. Archived ones are included deliberately:
      // archiving rejects new values but existing ones still read, so a retired field
      // is exactly the one an operator filters on to find the rows still carrying it.
      //
      // Its own rejection handler rather than the catch below — losing a few filter
      // rows must not cost the operator the whole page.
      listCustomFieldDefinitions(biz, {
        entityType: "subscription",
        includeArchived: true,
      }).then(
        (r) => r.data,
        () => [] as CustomFieldDefinition[],
      ),
      getGatewayCatalogOrEmpty(),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Subscriptions" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <SubscriptionsTable
      {...chrome}
      page={{
        ...chrome.page,
        notice: <TestLimitNotice biz={biz} kind="subscriptions" livemode={livemode} />,
      }}
      gatewayCatalog={gatewayCatalog}
      rows={subscriptions.data}
      total={subscriptions.total ?? subscriptions.data.length}
      hasMore={subscriptions.has_more}
      nextCursor={subscriptions.next_cursor}
      customFields={customFields}
    />
  );
}
