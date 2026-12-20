/**
 * The anti-replay nonce for Google One Tap, owned by the API (pentest A-M1). The nonce sits
 * inside the id_token, so a nonce the caller names proves nothing: anyone holding a captured
 * token can read it back out. The API mints each nonce, keeps only its hash, and spends it
 * once, so a captured token can open at most the one sign-in it was issued for.
 */
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { authTokens } from "@db/schema";
import { systemDb } from "@/platform/db";
import { sessionHash } from "./service";

/** Same lifetime as the dashboard's nonce cookie. */
export const ONE_TAP_NONCE_TTL_MS = 10 * 60_000;

export async function mintOneTapNonce(ip: string | null): Promise<string> {
  const nonce = randomBytes(32).toString("base64url");
  await systemDb.insert(authTokens).values({
    userId: null,
    purpose: "google_one_tap",
    tokenHash: sessionHash(nonce),
    expiresAt: new Date(Date.now() + ONE_TAP_NONCE_TTL_MS),
    requestedIp: ip,
  });
  return nonce;
}

/** Spends a nonce this API minted. False when unknown, expired or already spent. */
export async function consumeOneTapNonce(nonce: string): Promise<boolean> {
  const rows = await systemDb
    .update(authTokens)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, sessionHash(nonce)),
        eq(authTokens.purpose, "google_one_tap"),
        isNull(authTokens.consumedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ id: authTokens.id });
  return rows.length === 1;
}
