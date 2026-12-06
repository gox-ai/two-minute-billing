import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading
      title="Coupon sets"
      crumbs={["Product catalog", "Coupon sets"]}
      cols={4}
      actions={1}
    />
  );
}
