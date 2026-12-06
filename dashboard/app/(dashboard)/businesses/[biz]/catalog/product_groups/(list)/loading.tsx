import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading
      title="Product groups"
      crumbs={["Product catalog", "Product groups"]}
      cols={5}
      actions={2}
    />
  );
}
