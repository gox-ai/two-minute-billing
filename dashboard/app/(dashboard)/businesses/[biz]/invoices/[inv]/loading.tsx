import { RecordLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  // Zone titles stay bones: Payments leads while money is owed, so the order varies.
  return <RecordLoading variant="invoice" crumb={{ section: "Invoices", path: "invoices" }} />;
}
