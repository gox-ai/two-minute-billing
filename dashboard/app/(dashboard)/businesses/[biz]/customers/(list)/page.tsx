import { listBusinesses, listCustomers, listSubscriptions, type Subscription } from "@/lib/api";
import { getGatewayCatalogOrEmpty } from "@/lib/api/gateways";
import { listCustomFieldDefinitions, type CustomFieldDefinition } from "@/lib/api/custom-fields";
import { allows, requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { CustomersTable } from "@/components/customers/customers-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { Alert } from "@/components/ui/alert";
import { TestLimitNotice } from "@/components/test-limits";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";
import { getCountries } from "@/lib/api/geo";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in `/api/lists/customers`. */
const PAGE_SIZE = 50;

export default async function CustomersPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ biz }, search] = await Promise.all([params, searchParams]);
  const msg = typeof search.msg === "string" ? search.msg : undefined;
  const error = typeof search.error === "string" ? search.error : undefined;
  const user = await requirePermission("customers:view", "manager");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  // Deep links from Business Home's signup counts arrive as
  // `?created_at[on]=…` / `?created_at[after]=…&created_at[before]=…`, in the
  // BUSINESS timezone — the API hands those dates back on `analytics.windows`
  // rather than the browser recomputing them, so the list opens on exactly the
  // rows the clicked figure counted.
  const initialFilters = urlFilters(search, { created_at: true });

  const alerts = (
    <>
      {msg ? (
        <Alert tone="info" className="mb-6">
          {msg}
        </Alert>
      ) : null}
      {error ? <ErrorState className="mb-6" description={error} /> : null}
    </>
  );
  const chrome = {
    page: {
      title: "Customers",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Customers" },
      ],
      notice: alerts,
    },
    biz,
    canImport: allows(user, "imports:manage", "admin"),
    initialFilters,
  };

  // The header, toolbar and column heads draw at once; the rows stream in. The list
  // chrome (Create/Import, segments, filters) stays visible even with zero customers —
  // CustomersTable renders its own empty state.
  return (
    <ListStream
      fallback={
        <CustomersTable
          {...chrome}
          {...PENDING_PAGE}
          subsByCustomer={{}}
          gatewayCatalog={[]}
          customFields={[]}
          countries={[]}
        />
      }
    >
      <CustomersRows chrome={chrome} livemode={bizRow?.livemode} alerts={alerts} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<
  React.ComponentProps<typeof CustomersTable>,
  "page" | "biz" | "canImport" | "initialFilters"
> & { page: { breadcrumbs: { label: string; href?: string }[] } };

async function CustomersRows({
  chrome,
  livemode,
  alerts,
}: {
  chrome: Chrome;
  livemode: string | undefined;
  alerts: React.ReactNode;
}) {
  const { biz } = chrome;
  // First page only — the list is paginated server-side (50/page) and later pages
  // stream in through /api/lists/customers. Subscription Info is hydrated for just
  // this page's customers, so neither query grows with the business.
  //
  // Custom fields, countries and gateways feed only the filter builder, so a failure
  // there costs a few filter rows, never the page. Custom fields are admin-defined and
  // per-business; archived ones are included deliberately, because a retired field is
  // exactly the one an operator filters on to find the rows that still carry it. The
  // Country filters need the WHOLE reference, not the countries on the loaded page —
  // see `lib/filter-options.ts`.
  let customers, subs, customFields, countries, gatewayCatalog;
  try {
    [customers, customFields, countries, gatewayCatalog] = await Promise.all([
      listCustomers(biz, { limit: PAGE_SIZE }),
      listCustomFieldDefinitions(biz, { entityType: "customer", includeArchived: true }).then(
        (r) => r.data,
        () => [] as CustomFieldDefinition[],
      ),
      getCountries().catch(() => [] as Awaited<ReturnType<typeof getCountries>>),
      getGatewayCatalogOrEmpty(),
    ]);
    subs = customers.data.length
      ? await listSubscriptions(
          biz,
          customers.data.map((c) => c.id),
        )
      : { data: [] as Subscription[] };
  } catch (e) {
    return (
      <>
        <PageHeader title="Customers" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  // Newest-first subs per customer for the Subscription Info column.
  const subsByCustomer: Record<string, Subscription[]> = {};
  for (const s of subs.data) {
    if (!s.customer) continue;
    (subsByCustomer[s.customer] ??= []).push(s);
  }

  return (
    <CustomersTable
      {...chrome}
      page={{
        ...chrome.page,
        notice: (
          <>
            <TestLimitNotice biz={biz} kind="customers" livemode={livemode} />
            {alerts}
          </>
        ),
      }}
      gatewayCatalog={gatewayCatalog}
      rows={customers.data}
      subsByCustomer={subsByCustomer}
      total={customers.total ?? customers.data.length}
      hasMore={customers.has_more}
      nextCursor={customers.next_cursor}
      customFields={customFields}
      countries={countries}
    />
  );
}
