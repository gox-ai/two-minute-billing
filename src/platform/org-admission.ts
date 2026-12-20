/**
 * Per-organization fairness inside one API process: at most `API_ORG_MAX_IN_FLIGHT` API-key
 * requests of one organization in flight here at once; past it, 429 + `Retry-After: 1`.
 *
 * The per-key minute limit (`rate-limit.ts`) caps a rate and is spread over keys; this caps
 * concurrency, which is what one busy organization takes from everyone else on the same event
 * loop and connection pool. In memory and per process on purpose: the resource it protects is
 * the process.
 *
 * Counted only for integration traffic. Not counted: operator sessions and the dashboard key
 * (human-paced, own per-person limit, and must keep working while an integration is throttled),
 * in-process inner calls (the outer request already holds the slot), usage ingest (its own
 * admission control in `ingest-rate.ts`). Routes without `authenticate` — gateway webhooks,
 * health, hosted checkout and portal — never reach this.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "@/platform/config";
import { createLogger } from "@/platform/logger";

const log = createLogger("org-admission");

const inFlight = new Map<string, number>();
const SLOT = Symbol("orgSlot");
type Slotted = FastifyRequest & { [SLOT]?: string };

/** For tests and the load harness: one org's count, or the total over all orgs. */
export function orgAdmissionState(orgId?: string): { inFlight: number; orgs: number } {
  if (orgId) return { inFlight: inFlight.get(orgId) ?? 0, orgs: inFlight.size };
  let total = 0;
  for (const n of inFlight.values()) total += n;
  return { inFlight: total, orgs: inFlight.size };
}

// One line per org per 10 s while refusing, with the count: never a line per refused request.
const SHED_LOG_MS = 10_000;
const shedLog = new Map<string, { refused: number; since: number }>();
function noteRefused(orgPublicId: string, cap: number) {
  const now = Date.now();
  const s = shedLog.get(orgPublicId) ?? { refused: 0, since: 0 };
  s.refused++;
  if (now - s.since < SHED_LOG_MS) {
    shedLog.set(orgPublicId, s);
    return;
  }
  log.info("organization at its in-flight cap", {
    event: "org_in_flight_limited",
    organizationId: orgPublicId,
    refused: s.refused,
    window_ms: s.since ? now - s.since : 0,
    cap,
  });
  shedLog.set(orgPublicId, { refused: 0, since: now });
  if (shedLog.size > 10_000) shedLog.clear();
}

function release(req: FastifyRequest): void {
  const r = req as Slotted;
  const org = r[SLOT];
  if (!org) return;
  r[SLOT] = undefined;
  const n = (inFlight.get(org) ?? 1) - 1;
  if (n <= 0) inFlight.delete(org);
  else inFlight.set(org, n);
}

/**
 * Take a slot for `orgId`, or answer 429 and return true. The slot is released when the raw
 * response closes, which Node emits on every ending: sent, errored, timed out or aborted.
 */
export function refuseOverOrgCap(
  req: FastifyRequest,
  reply: FastifyReply,
  org: { id: string; publicId: string },
): boolean {
  const cap = config.API_ORG_MAX_IN_FLIGHT;
  if (cap <= 0 || (req as Slotted)[SLOT]) return false;
  // Already closed (the client left during authentication): 'close' will not fire again.
  if (reply.raw.destroyed || reply.raw.writableFinished) return false;
  const n = inFlight.get(org.id) ?? 0;
  if (n >= cap) {
    noteRefused(org.publicId, cap);
    reply.header("Retry-After", "1");
    reply.code(429).send({
      error: {
        type: "rate_limit_error",
        message: `We could not accept this request. Your organization already has ${cap} requests in progress on this server. Retry after 1 second.`,
      },
    });
    return true;
  }
  inFlight.set(org.id, n + 1);
  (req as Slotted)[SLOT] = org.id;
  reply.raw.once("close", () => release(req));
  return false;
}
