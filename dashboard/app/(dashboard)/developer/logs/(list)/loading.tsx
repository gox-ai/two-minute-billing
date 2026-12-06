import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return (
    <ListLoading
      title="Request logs"
      crumbs={["Overview", "Developer", "Request logs"]}
      bizCrumb={false}
      cols={7}
      actions={2}
    />
  );
}
