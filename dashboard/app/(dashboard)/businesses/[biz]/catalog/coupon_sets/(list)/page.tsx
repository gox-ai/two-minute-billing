import { listBusinesses, listCoupons, listCouponSets } from "@/lib/api";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { CouponSetsTable } from "@/components/catalog/coupon-sets-table";
import { GenerateCouponSetDialog } from "@/components/catalog/generate-coupon-set-dialog";
import { ListStream } from "@/components/patterns/list-stream";
import { EmptyState, ErrorState } from "@/components/states";
import { Ticket } from "lucide-react";
import { Alert } from "@/components/ui/alert";

export const dynamic = "force-dynamic";

export default async function CouponSetsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{ msg?: string; error?: string }>;
}) {
  await requirePermission("coupons:view", "manager");
  const { biz } = await params;
  const { msg, error } = await searchParams;
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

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
      title: "Coupon sets",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Product catalog" },
        { label: "Coupon sets" },
      ],
      notice: alerts,
    },
    biz,
  };

  // The generate dialog needs the coupon list, so it joins the header with the rows.
  return (
    <ListStream fallback={<CouponSetsTable {...chrome} rows={[]} />}>
      <CouponSetsRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<React.ComponentProps<typeof CouponSetsTable>, "page" | "biz"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function CouponSetsRows({ chrome }: { chrome: Chrome }) {
  const { biz } = chrome;
  let sets, coupons;
  try {
    [sets, coupons] = await Promise.all([listCouponSets(biz), listCoupons(biz)]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Coupon sets" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  if (coupons.data.length === 0) {
    return (
      <>
        <PageHeader title="Coupon sets" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        {chrome.page.notice}
        <EmptyState
          icon={<Ticket />}
          title="Create a coupon first"
          description="A coupon set needs a parent coupon. Its codes use the discount of the parent coupon."
        />
      </>
    );
  }

  // The generate dialog is the list's create action (a modal, not a page).
  return (
    <CouponSetsTable
      {...chrome}
      emptyAction={<GenerateCouponSetDialog biz={biz} coupons={coupons.data} variant="outline" />}
      rows={sets.data}
      createSlot={<GenerateCouponSetDialog biz={biz} coupons={coupons.data} />}
    />
  );
}
