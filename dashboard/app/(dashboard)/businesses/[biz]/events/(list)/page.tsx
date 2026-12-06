import { listBusinesses } from "@/lib/api";
import { listGatewayAccounts } from "@/lib/api/gateways";
import { listEventsForBusiness } from "@/lib/api/developer";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { EventsTable } from "@/components/events/events-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function BusinessEventsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{
    type?: string;
    resource_type?: string;
    resource_id?: string;
    source?: string;
    customer?: string;
    /** `field:op:value`, repeatable (see `urlFilters`). */
    filter?: string | string[];
  }>;
}) {
  const [{ biz }, search] = await Promise.all([params, searchParams]);
  await requirePermission("events:view", "developer");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);
  // Narrows the first page too, so a link from a record never flashes the whole log.
  // A deep link into a scoped audit view (`?resource_id=inv_…`) has to reach the
  // list's filter state, or the URL narrows nothing and the reader believes it did.
  const deepLinkFilters = urlFilters(search, {
    type: true,
    resource_type: true,
    resource_id: true,
    source: true,
    customer: true,
  });

  const chrome = {
    page: {
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Events" },
      ],
      title: "Events",
      description: "Audit every domain event emitted for this business.",
    },
    biz,
    initialFilters: deepLinkFilters,
  };

  // The list chrome stays visible at zero rows — the table owns its empty state.
  return (
    <ListStream fallback={<EventsTable {...chrome} {...PENDING_PAGE} gatewayNames={{}} />}>
      <EventsRows chrome={chrome} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<React.ComponentProps<typeof EventsTable>, "page" | "biz" | "initialFilters"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function EventsRows({ chrome }: { chrome: Chrome }) {
  const { biz, initialFilters } = chrome;
  let page;
  let gatewayNames: Record<string, string> = {};
  try {
    let accounts;
    [page, accounts] = await Promise.all([
      listEventsForBusiness(biz, { limit: PAGE_SIZE, filters: initialFilters }),
      listGatewayAccounts(biz).catch(() => null),
    ]);
    gatewayNames = Object.fromEntries((accounts?.data ?? []).map((a) => [a.id, a.label]));
  } catch (e) {
    return (
      <>
        <PageHeader title="Events" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          title="We could not load the events"
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <EventsTable
      {...chrome}
      gatewayNames={gatewayNames}
      rows={page.data}
      total={page.total ?? page.data.length}
      hasMore={page.has_more}
      nextCursor={page.next_cursor}
    />
  );
}
