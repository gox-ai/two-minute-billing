import { forwardedFor } from "./forwarded-for";

const BASE = process.env.TMBILLING_API_URL ?? "http://localhost:4000";

/** What the "no more offers" page shows. Null for a link we did not make. */
export interface UnsubscribeInfo {
  business_name: string;
  logo_url: string | null;
  icon_url: string | null;
  brand_color: string | null;
  /** Masked: "m•••@example.com". */
  address: string;
  unsubscribed: boolean;
}

export async function getUnsubscribeInfo(token: string): Promise<UnsubscribeInfo | null> {
  try {
    const res = await fetch(`${BASE}/e/u/${encodeURIComponent(token)}`, {
      headers: { ...(await forwardedFor()) },
      cache: "no-store",
    });
    return res.ok ? ((await res.json()) as UnsubscribeInfo) : null;
  } catch {
    return null;
  }
}

export async function postUnsubscribe(token: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/e/u/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { ...(await forwardedFor()) },
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}
