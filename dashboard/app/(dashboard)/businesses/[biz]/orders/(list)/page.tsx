import { listBusinesses, listPrices, listProducts } from "@/lib/api";
import { getGatewayCatalogOrEmpty } from "@/lib/api/gateways";
import { listCustomFieldDefinitions, type CustomFieldDefinition } from "@/lib/api/custom-fields";
import { listOrders } from "@/lib/api/orders";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { OrdersTable } from "@/components/orders/orders-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function OrdersPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{ [param: string]: string | undefined }>;
}) {
  const [{ biz }, search] = await Promise.all([params, searchParams]);
  await requirePermission("invoices:view", "ops");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  // A link from a report narrows the first page too, so the list never flashes the whole book.
  const deepLinkFilters = urlFilters(search, {
    order_status: true,
    product: true,
    coupon: true,
    customer: true,
    created_at: true,
  });

  const chrome = {
    page: {
      title: "Orders",
      description: "Invoices for one-time products. Credit pack purchases are in Invoices.",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Orders" },
      ],
    },
    biz,
    initialFilters: deepLinkFilters,
  };

  return (
    <ListStream
      fallback={
        <OrdersTable
          {...chrome}
          {...PENDING_PAGE}
          products={[]}
          customFields={[]}
          gatewayCatalog={[]}
        />
      }
    >
      <OrdersRows chrome={chrome} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<React.ComponentProps<typeof OrdersTable>, "page" | "biz" | "initialFilters"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function OrdersRows({ chrome }: { chrome: Chrome }) {
  const { biz, initialFilters } = chrome;
  let orders, products, prices, customFields, gatewayCatalog;
  try {
    [orders, products, prices, customFields, gatewayCatalog] = await Promise.all([
      listOrders(biz, { limit: PAGE_SIZE, filters: initialFilters }),
      listProducts(biz, { includeArchived: true }),
      listPrices(biz, { includeArchived: true }),
      // The customer's custom fields filter orders. Their own handler: losing a few filter
      // rows must not cost the operator the page.
      listCustomFieldDefinitions(biz, { entityType: "customer", includeArchived: true }).then(
        (r) => r.data,
        () => [] as CustomFieldDefinition[],
      ),
      getGatewayCatalogOrEmpty(),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Orders" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  // Only products an order can hold: a one-time price that is not a credit pack. Archived
  // ones stay, because past orders still carry them.
  const orderable = new Set(
    prices.data
      .filter(
        (p) =>
          p.type === "one_time" &&
          (p as { grants_credit?: { kind?: string } | null }).grants_credit?.kind !== "pack",
      )
      .map((p) => p.product),
  );

  return (
    <OrdersTable
      {...chrome}
      rows={orders.data}
      total={orders.total ?? orders.data.length}
      hasMore={orders.has_more}
      nextCursor={orders.next_cursor}
      products={products.data
        .filter((p) => orderable.has(p.id))
        .map((p) => ({ id: p.id, name: p.name }))}
      customFields={customFields}
      gatewayCatalog={gatewayCatalog}
    />
  );
}
