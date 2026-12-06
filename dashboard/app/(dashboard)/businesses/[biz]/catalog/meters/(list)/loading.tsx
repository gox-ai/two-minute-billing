import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return <ListLoading title="Meters" crumbs={["Product catalog", "Meters"]} cols={6} actions={1} />;
}
