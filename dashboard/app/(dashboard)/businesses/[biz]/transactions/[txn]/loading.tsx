import { RecordLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <RecordLoading
      variant="transaction"
      crumb={{ section: "Transactions", path: "transactions" }}
      zones={["Transaction"]}
    />
  );
}
