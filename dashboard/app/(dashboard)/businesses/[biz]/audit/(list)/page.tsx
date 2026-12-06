import { listBusinesses } from "@/lib/api";
import { listBusinessAuditLogs } from "@/lib/api/audit";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { AuditTable } from "@/components/audit/audit-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE } from "@/lib/list-source";

export const dynamic = "force-dynamic";

export default async function BusinessAuditLogPage({
  params,
}: {
  params: Promise<{ biz: string }>;
}) {
  const { biz } = await params;
  await requirePermission("audit_logs:view", "manager");
  // `cache`d: the business layout already read it, so the header waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="All recorded actions for this business."
        breadcrumbs={[
          { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
          { label: "Audit log" },
        ]}
      />

      <Card>
        <CardContent>
          {/* Chrome stays visible at zero rows — the table owns its empty state. */}
          <ListStream fallback={<AuditTable {...PENDING_PAGE} showBusiness={false} biz={biz} />}>
            <AuditRows biz={biz} />
          </ListStream>
        </CardContent>
      </Card>
    </>
  );
}

async function AuditRows({ biz }: { biz: string }) {
  let logs;
  try {
    logs = await listBusinessAuditLogs(biz, { limit: 50 });
  } catch (e) {
    return (
      <ErrorState description={<span className="font-mono text-xs">{(e as Error).message}</span>} />
    );
  }
  return (
    <AuditTable
      rows={logs.data}
      total={logs.total ?? logs.data.length}
      hasMore={logs.has_more}
      nextCursor={logs.next_cursor}
      showBusiness={false}
      biz={biz}
    />
  );
}
