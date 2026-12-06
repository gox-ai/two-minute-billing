import Link from "next/link";
import { listBusinesses, listProducts, listProductGroups } from "@/lib/api";
import { importProductsAction } from "@/app/actions";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ProductsListPage } from "@/components/catalog/products-table";
import { ShowArchivedToggle } from "@/components/catalog/show-archived-toggle";
import { CreateDialog } from "@/components/create-dialog";
import { ErrorState } from "@/components/states";
import { fieldClass } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { ActionForm } from "@/components/form/action-form";
import { ListStream } from "@/components/patterns/list-stream";
import { Skeleton } from "@/components/ui/skeleton";

type Kind = "plan" | "addon" | "charge";

/**
 * Shared renderer for the three kind-specific catalog pages (Plans / Add-ons /
 * Charges). Each is the same product list filtered to one `kind`, with a create
 * form that stamps that kind.
 */
export async function KindCatalog({
  biz,
  kind,
  page,
  title,
  blurb,
  showArchived,
  group,
  msg,
  error,
}: {
  biz: string;
  kind: Kind;
  /** url segment under /catalog (plans | addons | charges) */
  page: string;
  /** plural page title (Plans / Add-ons / Charges) */
  title: string;
  /** one-line description for the empty state */
  blurb: string;
  showArchived: boolean;
  /** filter to one product group (from the group row menu "Show associated …") */
  group?: string;
  msg?: string;
  error?: string;
}) {
  await requirePermission("catalog:view", "manager");

  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const name = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz)?.name ?? biz)
    .catch(() => biz);
  const basePath = `/businesses/${biz}/catalog/${page}`;
  const singular = title.replace(/s$/, "");

  /** The group line names the group, which only the streamed half knows. */
  const notice = (groupName: React.ReactNode) => (
    <>
      {msg ? (
        <Alert tone="info" className="mb-6">
          {msg}
        </Alert>
      ) : null}
      {error ? <ErrorState className="mb-6" description={error} /> : null}
      {group ? (
        <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
          <span>
            Filtered to product group{" "}
            <span className="font-medium text-foreground">{groupName}</span>
          </span>
          <Link href={basePath} className="text-primary hover:underline">
            Clear
          </Link>
        </div>
      ) : null}
    </>
  );

  const pageHeader = {
    title,
    breadcrumbs: [
      { label: name, href: `/businesses/${biz}` },
      { label: "Product catalog" },
      { label: title },
    ],
  };
  // Create / Import / show-archived all live in the list top bar.
  const chrome: Omit<React.ComponentProps<typeof ProductsListPage>, "rows" | "groups"> = {
    page: { ...pageHeader, notice: notice(<Skeleton className="inline-block h-3.5 w-24" />) },
    biz,
    kind,
    entity: { singular, plural: title },
    createHref: `${basePath}/new${group ? `?group=${group}` : ""}`,
    emptyDescription: blurb,
    topBarExtras: <ShowArchivedToggle basePath={basePath} showing={showArchived} />,
    importSlot: (
      <CreateDialog
        triggerLabel={`Import ${title.toLowerCase()}`}
        triggerSize="sm"
        triggerVariant="outline"
        title={`Import ${title.toLowerCase()}`}
        description={`Enter one ${singular.toLowerCase()} on each line, as name,description. The name is required. The description is optional.`}
      >
        <ActionForm action={importProductsAction} className="space-y-3">
          <input type="hidden" name="biz" value={biz} />
          <input type="hidden" name="kind" value={kind} />
          <textarea
            name="csv"
            rows={6}
            required
            className={`${fieldClass} min-h-32 py-2 font-mono text-xs`}
          />
          <div className="flex justify-end">
            <Button type="submit">Import</Button>
          </div>
        </ActionForm>
      </CreateDialog>
    ),
  };

  // The header and toolbar draw at once; the rows stream in.
  return (
    <ListStream fallback={<ProductsListPage {...chrome} rows={[]} groups={[]} />}>
      <KindCatalogRows
        chrome={chrome}
        pageHeader={pageHeader}
        notice={notice}
        showArchived={showArchived}
        group={group}
      />
    </ListStream>
  );
}

async function KindCatalogRows({
  chrome,
  pageHeader,
  notice,
  showArchived,
  group,
}: {
  chrome: Omit<React.ComponentProps<typeof ProductsListPage>, "rows" | "groups">;
  pageHeader: { title: string; breadcrumbs: { label: string; href?: string }[] };
  notice: (groupName: React.ReactNode) => React.ReactNode;
  showArchived: boolean;
  group?: string;
}) {
  const { biz, kind } = chrome;
  let products, groups;
  try {
    [products, groups] = await Promise.all([
      listProducts(biz, { includeArchived: showArchived }),
      listProductGroups(biz),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader {...pageHeader} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  const groupName = group ? (groups.data.find((g) => g.id === group)?.name ?? group) : undefined;
  const rows = products.data
    .filter((p) => (p.kind ?? "plan") === kind)
    .filter((p) => (group ? p.product_group === group : true));

  return (
    <ProductsListPage
      {...chrome}
      page={{ ...pageHeader, notice: notice(groupName) }}
      rows={rows}
      groups={groups.data}
    />
  );
}
