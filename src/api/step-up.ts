import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "@/platform/config";
import { sessionTokenFromHeaders } from "@/platform/auth";
import { stepUpFresh, stepUpMethodFor } from "@/modules/auth/service";

/** What a refused step-up says, per action. Each names what we could not do. */
export const STEP_UP_MESSAGES = {
  twoFactor:
    "We could not change your two-factor settings. For this change, you must confirm your identity again. Then try again.",
  apiKey:
    "We could not create the API key. For this change, you must confirm your identity again. Then try again.",
  apiKeyRotate:
    "We could not rotate the API key. For this change, you must confirm your identity again. Then try again.",
  member:
    "We could not give this person owner or admin access. For this change, you must confirm your identity again. Then try again.",
  security:
    "We could not change the security settings. For this change, you must confirm your identity again. Then try again.",
  oauth:
    "We could not connect the app. For this change, you must confirm your identity again. Then try again.",
} as const;

/**
 * 403 `step_up_required` unless this session stepped up (or signed in) within the window.
 *
 * On 2FA and passkey management (2026-11-04) and, since 2026-12-14, on the actions that leave
 * durable access behind: API key create/rotate, owner/admin grants, loosening org 2FA and
 * approving an OAuth app. A request with no person behind it (an API key) is not asked.
 * Returns true when it has answered.
 */
export async function refuseUnlessSteppedUp(
  req: FastifyRequest,
  reply: FastifyReply,
  userId: string | undefined,
  message: string = STEP_UP_MESSAGES.twoFactor,
): Promise<boolean> {
  if (!userId) return false;
  const token = sessionTokenFromHeaders(req.headers as Record<string, unknown>);
  if (token && (await stepUpFresh(token))) return false;
  reply.code(403).send({
    error: {
      type: "step_up_required",
      code: "step_up_required",
      message,
      method: await stepUpMethodFor(userId),
      window_minutes: config.STEP_UP_WINDOW_MINUTES,
    },
  });
  return true;
}
