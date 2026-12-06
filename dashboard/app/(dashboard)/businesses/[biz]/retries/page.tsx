import { listBusinesses } from "@/lib/api";
import { listRetries } from "@/lib/api/retries";
import { DEFAULT_RETRY_SORT, DEFAULT_RETRY_STATE } from "@/lib/retries-format";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { RetriesTable } from "@/components/retries/retries-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

/** The request instant: a server component renders once per request. */
const requestTime = () => Date.now();

/**
 * Retries — invoices under retry.
 *
 * The screen an operator opens to answer "what is failing to collect, and why".
 * Every field shown was already stored; it was scattered across invoice rows and
 * per-invoice Collections cards with nowhere to see it together.
 */
export default async function RetriesPage({ params }: { params: Promise<{ biz: string }> }) {
  const { biz } = await params;
  await requirePermission("invoices:view", "ops");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  const chrome = {
    page: {
      title: "Retries",
      description:
        "Invoices that need attention for collection, and the invoices that dunning recovered.",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Retries" },
      ],
    },
    biz,
    // One instant for the server render and hydration, so "Due now" cannot flip between them.
    now: requestTime(),
  };

  return (
    <ListStream fallback={<RetriesTable {...chrome} {...PENDING_PAGE} />}>
      <RetriesRows chrome={chrome} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<React.ComponentProps<typeof RetriesTable>, "page" | "biz" | "now"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function RetriesRows({ chrome }: { chrome: Chrome }) {
  const { biz } = chrome;
  let retries;
  try {
    retries = await listRetries(biz, {
      limit: PAGE_SIZE,
      state: DEFAULT_RETRY_STATE,
      sort: DEFAULT_RETRY_SORT,
    });
  } catch (e) {
    return (
      <>
        <PageHeader title="Retries" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <RetriesTable
      {...chrome}
      rows={retries.data}
      total={retries.total ?? retries.data.length}
      hasMore={retries.has_more}
      nextCursor={retries.next_cursor}
    />
  );
}
