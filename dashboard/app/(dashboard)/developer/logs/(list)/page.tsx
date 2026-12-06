import { listApiKeys, listBusinesses } from "@/lib/api";
import { listRequestLogs } from "@/lib/api/request-logs";
import { requirePermission } from "@/lib/session";
import { orgTz } from "@/lib/org-tz-server";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";
import { PageHeader } from "@/components/page-header";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { RequestLogsTable } from "@/components/developer/request-logs-table";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function RequestLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("api_logs:view", "developer");
  const [search, tz] = await Promise.all([searchParams, orgTz()]);

  const chrome = {
    page: {
      title: "Request logs",
      breadcrumbs: [
        { label: "Overview", href: "/" },
        { label: "Developer", href: "/developer" },
        { label: "Request logs" },
      ],
      description:
        "Requests that your API keys made, and changes made in this dashboard. Requests with an incorrect key or an unknown path are not in the log. We keep reads for 30 days and writes for 90 days.",
      actions: <span className="text-xs text-muted-foreground">Times in {tz}</span>,
    },
    // Deep links: an API key row, a customer page, an audit record, a toast.
    initialFilters: urlFilters(search, {
      api_key: true,
      customer: true,
      trace_id: true,
      idempotency_key: true,
      business: true,
      created_at: true,
    }),
  };

  return (
    <ListStream
      fallback={<RequestLogsTable {...chrome} {...PENDING_PAGE} apiKeys={[]} businesses={[]} />}
    >
      <RequestLogsRows chrome={chrome} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<React.ComponentProps<typeof RequestLogsTable>, "page" | "initialFilters"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function RequestLogsRows({ chrome }: { chrome: Chrome }) {
  let logs, keys, businesses;
  try {
    [logs, keys, businesses] = await Promise.all([
      listRequestLogs({ limit: PAGE_SIZE }),
      // Revoked keys stay in this list, so their old requests stay reachable.
      listApiKeys(),
      listBusinesses(),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Request logs" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          title="We could not load the request log"
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <RequestLogsTable
      {...chrome}
      rows={logs.data}
      total={logs.total ?? logs.data.length}
      hasMore={logs.has_more}
      nextCursor={logs.next_cursor}
      apiKeys={keys.data.map((k) => ({
        id: k.id,
        label: `${k.name ?? `${k.prefix}…`} · ${k.livemode}${k.revoked_at ? " · revoked" : ""}`,
      }))}
      businesses={businesses.data.map((b) => ({ id: b.id, name: b.name }))}
    />
  );
}
