import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading title="Add-ons" crumbs={["Product catalog", "Add-ons"]} cols={5} actions={3} />
  );
}
