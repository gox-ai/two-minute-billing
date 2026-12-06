import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading title="Charges" crumbs={["Product catalog", "Charges"]} cols={5} actions={3} />
  );
}
