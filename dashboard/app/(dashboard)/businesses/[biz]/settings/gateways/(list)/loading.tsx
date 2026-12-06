import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading title="Payment gateways" crumbs={["Settings", "Payment gateways"]} cols={4} />
  );
}
