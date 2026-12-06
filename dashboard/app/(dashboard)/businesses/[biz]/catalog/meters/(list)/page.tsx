import { listBusinesses } from "@/lib/api";
import { countMeterEventsLastDay, listMeters } from "@/lib/api/meters";
import { allows, requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { MetersTable, type MeterRow } from "@/components/catalog/meters-table";

export const dynamic = "force-dynamic";

export default async function MetersPage({ params }: { params: Promise<{ biz: string }> }) {
  const me = await requirePermission("catalog:view", "manager");
  const { biz } = await params;
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  const chrome = {
    page: {
      title: "Meters",
      description: "What to count from the usage events that your app sends.",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Product catalog" },
        { label: "Meters" },
      ],
    },
    biz,
    canManage: allows(me, "meters:manage", "manager"),
  };

  return (
    <ListStream fallback={<MetersTable {...chrome} rows={[]} />}>
      <MeterRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<React.ComponentProps<typeof MetersTable>, "page" | "biz" | "canManage"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function MeterRows({ chrome }: { chrome: Chrome }) {
  const { biz } = chrome;
  let rows: MeterRow[];
  try {
    const meters = await listMeters(biz);
    // A bounded catalog list: one count read per meter. A failed count shows a dash.
    rows = await Promise.all(
      meters.data.map(async (m) => ({
        ...m,
        events_24h: await countMeterEventsLastDay(biz, m.id),
      })),
    );
  } catch (e) {
    return (
      <>
        <PageHeader title="Meters" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return <MetersTable {...chrome} rows={rows} />;
}
