import { headers } from "next/headers";

/**
 * The script nonce proxy.ts set for this response (pentest C-M2). Reading it makes the page
 * render per request, which a nonce needs. Undefined where proxy.ts sets none (the storefront).
 */
export async function scriptNonce(): Promise<string | undefined> {
  return (await headers()).get("x-nonce") ?? undefined;
}
