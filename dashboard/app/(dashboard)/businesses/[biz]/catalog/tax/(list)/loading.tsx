import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return <ListLoading title="Taxes" crumbs={["Product catalog", "Taxes"]} cols={5} actions={1} />;
}
