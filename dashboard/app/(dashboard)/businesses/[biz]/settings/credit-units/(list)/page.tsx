import { listCreditUnits } from "@/lib/api/credits";
import { allows, requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { CreditUnitsTable } from "@/components/credits/credit-units-table";

export const dynamic = "force-dynamic";

export default async function CreditUnitsPage({ params }: { params: Promise<{ biz: string }> }) {
  const me = await requirePermission("credits:view", "manager");
  const { biz } = await params;
  const chrome = {
    page: {
      title: "Credit units",
      description:
        "Your own units of credit. A unit can have a money value, for example 1 credit = USD 0.01, or none. Credit grants and credit packs can give credit in these units.",
      breadcrumbs: [
        { label: "Settings", href: `/businesses/${biz}/settings` },
        { label: "Credit units" },
      ],
    },
    biz,
    canManage: allows(me, "credits:manage", "ops"),
  };
  return (
    <ListStream fallback={<CreditUnitsTable {...chrome} rows={[]} />}>
      <CreditUnitRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<React.ComponentProps<typeof CreditUnitsTable>, "page" | "biz" | "canManage"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function CreditUnitRows({ chrome }: { chrome: Chrome }) {
  let units;
  try {
    units = await listCreditUnits(chrome.biz);
  } catch (e) {
    return (
      <>
        <PageHeader title="Credit units" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  return <CreditUnitsTable {...chrome} rows={units.data} />;
}
