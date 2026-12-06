import { listBusinesses, listProductGroups } from "@/lib/api";
import { importProductGroupsAction } from "@/app/actions";
import { ProductGroupDialog } from "@/components/catalog/product-group-dialog";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { GroupsTable } from "@/components/catalog/groups-table";
import { ListStream } from "@/components/patterns/list-stream";
import { CreateDialog } from "@/components/create-dialog";
import { ErrorState } from "@/components/states";
import { fieldClass } from "@/lib/utils";
import { ActionForm } from "@/components/form/action-form";

export const dynamic = "force-dynamic";

export default async function ProductGroupsPage({ params }: { params: Promise<{ biz: string }> }) {
  await requirePermission("catalog:view", "manager");
  const { biz } = await params;
  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  // Create + import are dialogs — they live in the list top bar as slots.
  const importDialog = (
    <CreateDialog
      triggerLabel="Import product groups"
      triggerSize="sm"
      triggerVariant="outline"
      title="Import product groups"
      description="Enter one group on each line, as name,description. The name is required. The description is optional."
    >
      <ActionForm action={importProductGroupsAction} className="space-y-3">
        <input type="hidden" name="biz" value={biz} />
        <textarea
          name="csv"
          rows={6}
          required
          placeholder={"Platform,Core subscription products\nAdd-ons"}
          className={`${fieldClass} min-h-32 py-2 font-mono text-xs`}
        />
        <div className="flex justify-end">
          <Button type="submit">Import</Button>
        </div>
      </ActionForm>
    </CreateDialog>
  );
  const createDialog = <ProductGroupDialog biz={biz} triggerLabel="Create product group" />;

  const chrome = {
    page: {
      title: "Product groups",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Product catalog" },
        { label: "Product groups" },
      ],
    },
    biz,
    createSlot: createDialog,
    importSlot: importDialog,
  };

  return (
    <ListStream fallback={<GroupsTable {...chrome} rows={[]} />}>
      <GroupRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<
  React.ComponentProps<typeof GroupsTable>,
  "page" | "biz" | "createSlot" | "importSlot"
> & { page: { breadcrumbs: { label: string; href?: string }[] } };

async function GroupRows({ chrome }: { chrome: Chrome }) {
  let groups;
  try {
    groups = await listProductGroups(chrome.biz);
  } catch (e) {
    return (
      <>
        <PageHeader title="Product groups" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  return <GroupsTable {...chrome} rows={groups.data} />;
}
