import { listBusinesses } from "@/lib/api";
import { listAuditLogs } from "@/lib/api/audit";
import { requirePermission } from "@/lib/session";
import { orgTz } from "@/lib/org-tz-server";
import { PageHeader } from "@/components/page-header";
import { AuditTable } from "@/components/audit/audit-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE } from "@/lib/list-source";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  await requirePermission("audit_logs:view", "manager");
  // Only to LABEL the column below: the table itself is a client component and reads the
  // same value from context (`useDisplayTz`). /audit spans every business in the org, so
  // the organization's zone is the one that applies.
  const tz = await orgTz();

  const chrome = {
    page: {
      title: "Audit log",
      breadcrumbs: [{ label: "Overview", href: "/" }, { label: "Audit log" }],
      description: "All actions across every business in this organization.",
      actions: <span className="text-xs text-muted-foreground">Times in {tz}</span>,
    },
    showBusiness: true,
  };

  // Chrome stays visible at zero rows — the table owns its empty state.
  return (
    <ListStream fallback={<AuditTable {...chrome} {...PENDING_PAGE} />}>
      <AuditRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<React.ComponentProps<typeof AuditTable>, "page" | "showBusiness"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function AuditRows({ chrome }: { chrome: Chrome }) {
  let logs, businesses;
  try {
    [logs, businesses] = await Promise.all([
      listAuditLogs({ limit: 50 }),
      listBusinesses().catch(() => null),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Audit log" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  const businessNames = Object.fromEntries((businesses?.data ?? []).map((b) => [b.id, b.name]));

  return (
    <AuditTable
      {...chrome}
      rows={logs.data}
      total={logs.total ?? logs.data.length}
      hasMore={logs.has_more}
      nextCursor={logs.next_cursor}
      businessNames={businessNames}
    />
  );
}
