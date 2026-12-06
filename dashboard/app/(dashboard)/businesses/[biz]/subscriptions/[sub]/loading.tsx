import { RecordLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <RecordLoading
      variant="subscription"
      crumb={{ section: "Subscriptions", path: "subscriptions", fromCustomer: true }}
      zones={["Plan", "Charges", "Records"]}
    />
  );
}
