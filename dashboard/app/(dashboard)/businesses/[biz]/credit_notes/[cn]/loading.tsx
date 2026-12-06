import { RecordLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <RecordLoading
      variant="credit_note"
      crumb={{ section: "Credit notes", path: "credit_notes" }}
      zones={["Credit note", "Records"]}
    />
  );
}
