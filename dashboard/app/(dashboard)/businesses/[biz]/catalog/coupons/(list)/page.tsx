import { listBusinesses, listCoupons, listPrices, listInvoices } from "@/lib/api";
import type { CouponDetail } from "@/lib/api/coupons";
import { requirePermission } from "@/lib/session";
import { CouponsTable } from "@/components/catalog/coupons-table";
import { ShowArchivedToggle } from "@/components/catalog/show-archived-toggle";
import { PageHeader } from "@/components/page-header";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { Alert } from "@/components/ui/alert";

export const dynamic = "force-dynamic";

export default async function CouponsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{ archived?: string; msg?: string; error?: string }>;
}) {
  const { biz } = await params;
  const { archived, msg, error } = await searchParams;
  const showArchived = archived === "1";
  await requirePermission("coupons:view", "manager");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);
  const basePath = `/businesses/${biz}/catalog/coupons`;

  // Create + show-archived live in the list top bar now.
  const chrome = {
    page: {
      title: "Coupons",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Product catalog" },
        { label: "Coupons" },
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
    topBarExtras: <ShowArchivedToggle basePath={basePath} showing={showArchived} />,
  };

  return (
    <ListStream fallback={<CouponsTable {...chrome} rows={[]} currency="USD" />}>
      <CouponsRows chrome={chrome} showArchived={showArchived} />
    </ListStream>
  );
}

type Chrome = Pick<React.ComponentProps<typeof CouponsTable>, "page" | "biz" | "topBarExtras"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function CouponsRows({ chrome, showArchived }: { chrome: Chrome; showArchived: boolean }) {
  const { biz } = chrome;
  let coupons, prices, invoices;
  try {
    [coupons, prices, invoices] = await Promise.all([
      listCoupons(biz, { includeArchived: showArchived }),
      listPrices(biz),
      listInvoices(biz),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Coupons" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  const currency = prices.data[0]?.currency ?? invoices.data[0]?.currency ?? "USD";

  return <CouponsTable {...chrome} rows={coupons.data as CouponDetail[]} currency={currency} />;
}
