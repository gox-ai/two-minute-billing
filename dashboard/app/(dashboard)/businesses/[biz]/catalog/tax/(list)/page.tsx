import { Plus } from "lucide-react";
import { listBusinesses, listTaxRegions } from "@/lib/api";
import { createTaxRegionAction } from "@/app/actions";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { CreateDialog } from "@/components/create-dialog";
import { Field } from "@/components/form/field";
import { ErrorState } from "@/components/states";
import { AddRegionFields } from "@/components/tax/add-region-fields";
import { TaxRegionsTable } from "@/components/tax/tax-regions-table";
import { ActionForm } from "@/components/form/action-form";
import { ListStream } from "@/components/patterns/list-stream";

export const dynamic = "force-dynamic";

export default async function TaxRegionsPage({ params }: { params: Promise<{ biz: string }> }) {
  const { biz } = await params;
  await requirePermission("taxes:view", "manager");

  // `cache`d: the business layout already read it, so the chrome waits on nothing new.
  const bizRow = await listBusinesses()
    .then((r) => r.data.find((b) => b.id === biz))
    .catch(() => undefined);

  /* Hoisted so the zero-state can hold the real control too: "Add a region for each country
     you collect tax in." named an action the empty screen gave no way to take. */
  const addRegionDialog = (variant: "default" | "outline") => (
    <CreateDialog
      triggerLabel="Create region"
      triggerSize="sm"
      triggerIcon={<Plus className="size-4" />}
      triggerVariant={variant}
      title="Create a taxable region"
      description="Create one region for each country where you collect tax. You configure rates on the region."
    >
      <ActionForm action={createTaxRegionAction} className="space-y-4">
        <input type="hidden" name="biz" value={biz} />
        {/* Country + derived regime + strict state picker. Client component
            because the state options and the regime both follow the country. */}
        <AddRegionFields />
        <Field name="price_type" label="Catalog prices in this country" required>
          <SelectField
            name="price_type"
            defaultValue="exclusive"
            ariaLabel="Price type"
            options={[
              { value: "exclusive", label: "Exclusive of tax: tax is a separate line" },
              { value: "inclusive", label: "Inclusive of tax: the price includes tax" },
            ]}
          />
        </Field>
        <div className="flex justify-end">
          <Button type="submit">Create region</Button>
        </div>
      </ActionForm>
    </CreateDialog>
  );

  const chrome = {
    page: {
      title: "Taxes",
      breadcrumbs: [
        { label: bizRow?.name ?? biz, href: `/businesses/${biz}` },
        { label: "Product catalog" },
        { label: "Taxes" },
      ],
    },
    biz,
    createSlot: addRegionDialog("default"),
    createAction: addRegionDialog("outline"),
  };

  return (
    <ListStream fallback={<TaxRegionsTable {...chrome} rows={[]} />}>
      <TaxRegionRows chrome={chrome} />
    </ListStream>
  );
}

type Chrome = Pick<
  React.ComponentProps<typeof TaxRegionsTable>,
  "page" | "biz" | "createSlot" | "createAction"
> & { page: { breadcrumbs: { label: string; href?: string }[] } };

async function TaxRegionRows({ chrome }: { chrome: Chrome }) {
  let regions;
  try {
    regions = await listTaxRegions(chrome.biz);
  } catch (e) {
    return (
      <>
        <PageHeader title="Taxes" breadcrumbs={chrome.page.breadcrumbs} entrance={false} />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  return <TaxRegionsTable {...chrome} rows={regions.data} />;
}
