import { ListLoading } from "@/components/patterns/route-loading";

export default function Loading() {
  return <ListLoading title="Plans" crumbs={["Product catalog", "Plans"]} cols={5} actions={3} />;
}
