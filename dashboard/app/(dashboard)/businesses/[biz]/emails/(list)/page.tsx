import Link from "next/link";
import { listBusinesses } from "@/lib/api";
import { listEmails } from "@/lib/api/emails";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { EmailsTable } from "@/components/emails/emails-table";
import { ListStream } from "@/components/patterns/list-stream";
import { ErrorState } from "@/components/states";
import { PENDING_PAGE, urlFilters } from "@/lib/list-source";

export const dynamic = "force-dynamic";

/** Rows per page — keep in step with the page size in `/api/lists/emails`. */
const PAGE_SIZE = 50;

export default async function EmailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<{ [param: string]: string | string[] | undefined }>;
}) {
  const [{ biz }, search] = await Promise.all([params, searchParams]);
  await requirePermission("emails:view", "ops");
  // A deep link's narrowing (`?filter=status:in:failed,bounced`), applied to the first page
  // and handed to the table so its pills and Clear know about it.
  const deepLinkFilters = urlFilters(search, { status: true, type: true });

  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  const chrome = {
    page: {
      title: "Emails",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Emails" },
      ],
      actions: (
        <Button asChild variant="outline" size="sm">
          <Link href={`/businesses/${biz}/reports/emails`}>Email report</Link>
        </Button>
      ),
    },
    biz,
    initialFilters: deepLinkFilters,
  };

  // The list chrome stays visible at zero rows — the table owns its empty state.
  return (
    <ListStream fallback={<EmailsTable {...chrome} {...PENDING_PAGE} />}>
      <EmailRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<React.ComponentProps<typeof EmailsTable>, "page" | "biz" | "initialFilters"> & {
  page: { breadcrumbs: { label: string; href?: string }[] };
};

async function EmailRows({ chrome }: { chrome: Chrome }) {
  const { biz, initialFilters } = chrome;
  // First page only — the list is paginated server-side (50/page) and later
  // pages stream in through /api/lists/emails.
  let emails;
  try {
    emails = await listEmails(biz, { limit: PAGE_SIZE, filters: initialFilters });
  } catch (e) {
    return (
      <>
        <PageHeader title="Emails" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  return (
    <EmailsTable
      {...chrome}
      rows={emails.data}
      total={emails.total ?? emails.data.length}
      hasMore={emails.has_more}
      nextCursor={emails.next_cursor}
    />
  );
}
