import { listBusinesses } from "@/lib/api";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";
import { listCreditNotes } from "@/lib/api/credit-notes";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { CreditNotesTable } from "@/components/credit-notes/credit-notes-table";
import { Alert } from "@/components/ui/alert";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function CreditNotesPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{
    invoice?: string;
    customer?: string;
    kind?: string;
    status?: string;
    msg?: string;
    error?: string;
    /** `field:op:value`, repeatable (see `urlFilters`). */
    filter?: string | string[];
  }>;
}) {
  const { biz } = await params;
  const search = await searchParams;
  const { invoice, customer, kind, status, msg, error } = search;
  await requirePermission("credit_notes:view", "ops");

  /**
   * The deep link's narrowing, built ONCE and used twice: to fetch the server-rendered
   * first page, and — via `initialFilters` — to tell the table what it is looking at.
   *
   * Passing it only to the fetch is what made `?customer=&kind=&status=` a lie: the
   * first paint was narrowed, the table believed it was not (no pills, no Clear), and
   * the next `fetchPage` dropped all three and quietly showed every credit note in the
   * business under a header still naming one customer. `customer` moves in here with
   * kind/status because `fetchPage` never forwarded it either — only `invoice` is a
   * scope param the source carries.
   */
  const deepLinkFilters = urlFilters(
    { customer, kind, status, filter: search.filter },
    { customer: true, kind: true, status: true },
  );

  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  // Create lives in the list top bar; the table owns its empty state.
  const chrome = {
    page: {
      title: "Credit notes",
      description: invoice ? (
        <span className="text-sm text-muted-foreground">
          Filtered to invoice <span className="font-mono">{invoice}</span>
        </span>
      ) : customer ? (
        <span className="text-sm text-muted-foreground">
          Filtered to customer <span className="font-mono">{customer}</span>
          {kind || status
            ? ` · ${[kind, status?.replace(/_/g, " ")].filter(Boolean).join(" · ")}`
            : ""}
        </span>
      ) : undefined,
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Credit notes" },
      ],
      notice: (
        <>
          {msg ? (
            <Alert tone="info" className="mb-6">
              {msg}
            </Alert>
          ) : null}
          {error ? <ErrorState className="mb-6" description={error} /> : null}
        </>
      ),
    },
    biz,
    invoice,
    initialFilters: deepLinkFilters,
    createHref: `/businesses/${biz}/credit_notes/new${invoice ? `?invoice=${invoice}` : ""}`,
  };

  return (
    <ListStream fallback={<CreditNotesTable {...chrome} {...PENDING_PAGE} />}>
      <CreditNoteRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<
  React.ComponentProps<typeof CreditNotesTable>,
  "page" | "biz" | "invoice" | "initialFilters" | "createHref"
> & { page: { breadcrumbs: { label: string; href?: string }[] } };

async function CreditNoteRows({ chrome }: { chrome: Chrome }) {
  const { biz, invoice, initialFilters } = chrome;
  let notes;
  try {
    // First page only — paginated server-side (docs/GUIDE.md §3.4).
    // `customer`/`kind`/`status` exist so the customer page's Balances & Credits
    // panel can deep-link the refundable figure to the notes that BACK it: customer
    // + type + status, 3 filters, and the listed notes' available amounts sum to the
    // tile. `customer` is a scope param the route allow-lists; kind/status go through
    // the normal filter mechanism.
    notes = await listCreditNotes(biz, { invoice, limit: PAGE_SIZE, filters: initialFilters });
  } catch (e) {
    return (
      <>
        <PageHeader title="Credit notes" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <CreditNotesTable
      {...chrome}
      rows={notes.data}
      total={notes.total ?? notes.data.length}
      hasMore={notes.has_more}
      nextCursor={notes.next_cursor}
    />
  );
}
