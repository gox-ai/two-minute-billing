import { RecordLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <RecordLoading
      variant="customer"
      crumb={{ section: "Customers", path: "customers" }}
      zones={["Billing", "Records"]}
    />
  );
}
