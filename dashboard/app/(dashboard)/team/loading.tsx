import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return <ListLoading title="Team" crumbs={["Team"]} bizCrumb={false} cols={4} />;
}
