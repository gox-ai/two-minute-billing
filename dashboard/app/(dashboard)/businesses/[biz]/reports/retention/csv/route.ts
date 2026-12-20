import { requirePermission } from "@/lib/session";
import { getRetentionActivity, type RetentionBy } from "@/lib/api/retention-report";
import { csvRow } from "@/lib/csv";

/** The cancel flow's offers taken and cancels, with reasons and comments. Money in minor units. */
export async function GET(req: Request, { params }: { params: Promise<{ biz: string }> }) {
  await requirePermission("reports:view", "ops");
  const { biz } = await params;
  const qs = new URL(req.url).searchParams;
  const start = qs.get("start");
  const end = qs.get("end");
  if (!start || !end)
    return new Response("We could not export the activity. The request has no period.", {
      status: 400,
    });
  const by = qs.get("by");
  const r = await getRetentionActivity(biz, {
    start,
    end,
    limit: 1000,
    ...(qs.get("q") ? { q: qs.get("q")! } : {}),
    ...(by === "customer" || by === "staff" ? { by: by as RetentionBy } : {}),
  });
  const lines = [
    csvRow([
      "Time (UTC)",
      "Customer ID",
      "Customer name",
      "Customer email",
      "Subscription",
      "Event",
      "Outcome",
      "Offer",
      "Taken by",
      "Reason code",
      "Competitor",
      "Comment",
      "Rule",
      "MRR (minor)",
      "Discount per month (minor)",
      "Currency",
    ]),
    ...r.data.map((x) =>
      csvRow([
        x.created_at,
        x.customer.id,
        x.customer.name ?? "",
        x.customer.email ?? "",
        x.subscription,
        x.kind,
        x.outcome,
        x.offer ?? "",
        x.by,
        x.reason_code ?? "",
        x.competitor ?? "",
        x.comment ?? "",
        x.rule_name ?? (x.rule ? x.rule : "Default offers"),
        x.mrr_minor ?? "",
        x.discount_mrr_minor ?? "",
        x.currency ?? "",
      ]),
    ),
  ];
  return new Response(lines.join("\n") + "\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="cancel-flow-${start}-to-${end}.csv"`,
    },
  });
}
