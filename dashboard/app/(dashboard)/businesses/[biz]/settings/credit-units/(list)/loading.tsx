import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading
      title="Credit units"
      crumbs={["Settings", "Credit units"]}
      bizCrumb={false}
      cols={6}
      actions={1}
    />
  );
}
