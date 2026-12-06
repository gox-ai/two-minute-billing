import { listBusinesses } from "@/lib/api";
import { getGatewayCatalogOrEmpty } from "@/lib/api/gateways";
import { listGatewayRequests } from "@/lib/api/payments";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { GatewayRequestsTable } from "@/components/payments/gateway-requests-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function GatewayRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{
    gateway_key?: string;
    operation?: string;
    source?: string;
    method?: string;
    /**
     * The payment-intent detail page's "View Request/Response Logs" links here
     * with the ATTEMPT's trace id. `gateway_request_logs` is platform-global with
     * no RLS, so it has no FK to an attempt — the trace id is the only
     * correlation key. The engine's filter allow-list (GATEWAY_REQUEST_FILTERS)
     * already includes `trace_id`, so this narrows in SQL, not on the page.
     */
    trace_id?: string;
    /** A transaction's or an attempt's own calls (`gatewayLogsHref`). */
    span_id?: string;
  }>;
}) {
  const [{ biz }, search] = await Promise.all([params, searchParams]);
  await requirePermission("gateways:view", "ops");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  const chrome = {
    page: {
      title: "Gateway requests",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Gateway requests" },
      ],
    },
    biz,
    initialFilters: urlFilters(search, {
      gateway_key: true,
      operation: true,
      source: true,
      method: true,
      trace_id: true,
      span_id: true,
    }),
  };

  // The list chrome stays visible at zero rows — the table owns its empty state.
  return (
    <ListStream
      fallback={<GatewayRequestsTable {...chrome} {...PENDING_PAGE} gatewayCatalog={[]} />}
    >
      <GatewayRequestsRows chrome={chrome} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<
  React.ComponentProps<typeof GatewayRequestsTable>,
  "page" | "biz" | "initialFilters"
> & { page: { breadcrumbs: { label: string; href?: string }[] } };

async function GatewayRequestsRows({ chrome }: { chrome: Chrome }) {
  const { biz } = chrome;
  let requests, gatewayCatalog;
  try {
    [requests, gatewayCatalog] = await Promise.all([
      listGatewayRequests(biz, { limit: PAGE_SIZE }),
      getGatewayCatalogOrEmpty(),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader
          title="Gateway requests"
          breadcrumbs={chrome.page.breadcrumbs}
          entrance={false}
        />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <GatewayRequestsTable
      {...chrome}
      gatewayCatalog={gatewayCatalog}
      rows={requests.data}
      total={requests.total ?? requests.data.length}
      hasMore={requests.has_more}
      nextCursor={requests.next_cursor}
    />
  );
}
