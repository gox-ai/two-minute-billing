import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EmbedRoot } from "@/components/embed-bridge";
import { EMBED_ORIGIN_HEADER } from "@/lib/storefront-embed";
import { portalMe, portalWinback } from "@/lib/portal-api";
import { readSessionToken } from "@/lib/storefront-session";
import { withPortalSession } from "@/lib/portal-path";
import { PortalSessionProvider } from "../portal-session-context";
import { ExpiredCard } from "../portal-dead-ends";
import { BrandTheme } from "../../../chrome";
import { CancelFlowNotice } from "../cancel/cancel-flow-page";
import { WinbackPage } from "./winback-page";

const loadMe = cache((token: string) => portalMe(token));

export async function generateMetadata() {
  return { title: "Your offer" };
}

/**
 * The customer's win-back offer alone. A portal link with `action: "winback"` opens here, so a
 * business can show it in its own app (`TMB.winback.open` / `.mount`) or link to it.
 */
export default async function WinbackRoute({
  searchParams,
}: {
  searchParams: Promise<{ s?: string; claimed?: string }>;
}) {
  const { s: sessionParam, claimed } = await searchParams;
  const h = await headers();
  const framedBy = h.get(EMBED_ORIGIN_HEADER);
  const token = await readSessionToken("portal", sessionParam ?? null);
  if (!token && framedBy && sessionParam)
    return <EmbedRoot origin={framedBy} error="cookies_blocked" />;
  if (!token) return <ExpiredCard reason="session" />;

  const me = await loadMe(token);
  if (!me.ok || !me.data) return <ExpiredCard />;
  const session = me.data.session ?? "";
  if (session && sessionParam !== session) redirect(withPortalSession("/portal/winback", session));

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

  // Back from the restart checkout.
  if (claimed)
    return wrap(
      <CancelFlowNotice
        title="Welcome back. Your subscription is active again."
        session={session}
        showBack={!origin}
      />,
    );

  const res = await portalWinback(token);
  if (!res.ok || !res.data?.offer)
    return wrap(
      <CancelFlowNotice
        title="You have no offer at this time."
        session={session}
        showBack={!origin && !preview}
      />,
    );
  return wrap(<WinbackPage offer={res.data} preview={preview} framed={!!origin} />);
}
