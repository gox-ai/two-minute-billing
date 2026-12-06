import Link from "next/link";
import { listBusinesses } from "@/lib/api";
import { listPaymentRequests } from "@/lib/api/payment-requests";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { Alert } from "@/components/ui/alert";
import { PaymentRequestsTable } from "@/components/payment-requests/payment-requests-table";
import { PENDING_PAGE } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in /api/lists/[entity]. */
const PAGE_SIZE = 50;

export default async function PaymentRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{ customer?: string }>;
}) {
  const [{ biz }, { customer }] = await Promise.all([params, searchParams]);
  await requirePermission("payments:view", "ops");
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  const chrome = {
    page: {
      title: "Payment requests",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Payment requests" },
      ],
      description:
        "One request for several open invoices of a customer. Create one from the customer page.",
      notice: customer ? (
        <Alert tone="info">
          Payment requests for customer{" "}
          <Link
            href={`/businesses/${biz}/customers/${customer}`}
            className="font-mono text-xs text-primary hover:underline"
          >
            {customer}
          </Link>
          .{" "}
          <Link
            href={`/businesses/${biz}/payment_requests`}
            className="text-primary hover:underline"
          >
            View all payment requests
          </Link>
        </Alert>
      ) : undefined,
    },
    customer,
    biz,
  };

  return (
    <ListStream fallback={<PaymentRequestsTable {...chrome} {...PENDING_PAGE} />}>
      <PaymentRequestsRows chrome={chrome} />
    </ListStream>
  );
}

/** The table props the chrome needs: drawn by the fallback and by the rows alike. */
type Chrome = Pick<
  React.ComponentProps<typeof PaymentRequestsTable>,
  "page" | "biz" | "customer"
> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function PaymentRequestsRows({ chrome }: { chrome: Chrome }) {
  const { biz, customer } = chrome;
  let requests;
  try {
    requests = await listPaymentRequests(biz, { limit: PAGE_SIZE, scope: { customer } });
  } catch (e) {
    return (
      <>
        <PageHeader
          title="Payment requests"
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
    <PaymentRequestsTable
      {...chrome}
      rows={requests.data}
      total={requests.total ?? requests.data.length}
      hasMore={requests.has_more}
      nextCursor={requests.next_cursor}
    />
  );
}
