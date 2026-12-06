import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading title="Coupons" crumbs={["Product catalog", "Coupons"]} cols={5} actions={1} />
  );
}
