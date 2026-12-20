import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EmbedRoot } from "@/components/embed-bridge";
import { EMBED_ORIGIN_HEADER } from "@/lib/storefront-embed";
import { fmtDate } from "@/lib/format-date";
import { portalListSubscriptions, portalMe } from "@/lib/portal-api";
import { readSessionToken } from "@/lib/storefront-session";
import { withPortalSession } from "@/lib/portal-path";
import { PortalSessionProvider } from "../portal-session-context";
import { ExpiredCard } from "../portal-dead-ends";
import { BrandTheme } from "../../../chrome";
import { CancelFlowPage, CancelFlowNotice } from "./cancel-flow-page";

const loadMe = cache((token: string) => portalMe(token));

export async function generateMetadata() {
  return { title: "Cancel subscription" };
}

/**
 * The cancel flow alone: reason, offers, cancel. A portal link with `action: "cancel_flow"`
 * opens here, so a business can show it in its own app (`TMB.cancelFlow.open` / `.mount`)
 * or link to it. Same engine routes and checks as the portal's cancel dialog.
 */
export default async function CancelFlowRoute({
  searchParams,
}: {
  searchParams: Promise<{ s?: string; sub?: string }>;
}) {
  const { s: sessionParam, sub } = await searchParams;
  const h = await headers();
  const framedBy = h.get(EMBED_ORIGIN_HEADER);
  const token = await readSessionToken("portal", sessionParam ?? null);
  // Framed, but the browser kept no cookie from the entry link: it refuses partitioned cookies.
  if (!token && framedBy && sessionParam)
    return <EmbedRoot origin={framedBy} error="cookies_blocked" />;
  if (!token) return <ExpiredCard reason="session" />;

  const [me, subs] = await Promise.all([loadMe(token), portalListSubscriptions(token)]);
  if (!me.ok || !me.data) return <ExpiredCard />;
  const session = me.data.session ?? "";
  if (session && sessionParam !== session)
    redirect(
      withPortalSession(`/portal/cancel${sub ? `?sub=${encodeURIComponent(sub)}` : ""}`, session),
    );

  const origin = framedBy ?? me.data.embed_origin ?? null;
  const preview = me.data.preview === true;
  const wrap = (node: React.ReactNode) => {
    const body = preview ? (
      <div className="flex flex-col gap-3">
        <p className="mx-auto w-full max-w-lg bg-muted px-3 py-2 text-center text-xs font-medium">
          Preview. Nothing changes.
        </p>
        {node}
      </div>
    ) : (
      node
    );
    // The business's brand colour, as on the portal home: this page is what its own app frames.
    const branded = <BrandTheme brand={me.data!.business}>{body}</BrandTheme>;
    return (
      <PortalSessionProvider session={session}>
        {origin ? <EmbedRoot origin={origin}>{branded}</EmbedRoot> : branded}
      </PortalSessionProvider>
    );
  };

  const found = subs.ok ? subs.data?.data.find((x) => x.id === sub) : undefined;
  if (!found)
    return wrap(
      <CancelFlowNotice
        title="We could not find this subscription."
        session={session}
        showBack={!preview}
      />,
    );
  const cancel = found.actions?.cancel ?? null;
  if (!cancel)
    return wrap(
      <CancelFlowNotice
        title={
          found.status === "cancelled" || found.status === "non_renewing"
            ? "This subscription is already cancelled."
            : "You cannot cancel this subscription here. Contact us to cancel."
        }
        session={session}
        showBack={!preview}
      />,
    );
  const end = found.current_period_end
    ? fmtDate(found.current_period_end, me.data.business.timezone)
    : null;
  return wrap(
    <CancelFlowPage
      subscription={found.id}
      until={end ? ` until ${end}` : " until the end of this period"}
      timing={cancel.timing}
      preview={preview}
    />,
  );
}
