import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading
      title="Audit log"
      crumbs={["Overview", "Audit log"]}
      bizCrumb={false}
      cols={6}
      actions={1}
    />
  );
}
