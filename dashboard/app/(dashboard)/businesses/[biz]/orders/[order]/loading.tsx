import { RecordLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  // The invoice shape. An order's zones differ from it, so their titles stay bones.
  return <RecordLoading variant="invoice" crumb={{ section: "Orders", path: "orders" }} />;
}
