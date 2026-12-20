/**
 * The usage ingest limiter: requests per second per ORGANIZATION, shared by every key of the
 * org, so more keys never mean more throughput. A batch is one request. The ingest routes
 * skip the per-key minute counter (`auth.ts`) and use this instead.
 *
 * The counter is upserted in its own statement, before the ingest transaction, so the hot
 * row is locked for one statement only. Fails open, like `consumeRateLimit`. Rows older than
 * two minutes are deleted by `sweepRateLimitCounters`.
 */
import { sql } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { systemDb } from "@/platform/db";
import { config } from "@/platform/config";
import { createLogger } from "@/platform/logger";

const log = createLogger("ingest-rate");

declare module "fastify" {
  interface FastifyContextConfig {
    /** A usage ingest route: counted per organization per second, not per key per minute. */
    usageIngest?: boolean;
  }
}

const WINDOW_MS = 1_000;

export interface IngestRateDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: Date;
  retryAfterSeconds: number;
}

/**
 * Count one ingest request against the organization's 1-second window. The limit (the org's
 * own override, else the deployment default) is read in the same statement.
 */
export async function consumeIngestRate(input: {
  organizationId: string;
  now?: Date;
}): Promise<IngestRateDecision> {
  const now = input.now ?? new Date();
  const start = Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS;
  const resetAt = new Date(start + WINDOW_MS);
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));
  const fallback = config.USAGE_INGEST_RATE_PER_SECOND;
  try {
    const rows = (await systemDb.execute(sql`
      insert into ingest_rate_counters (organization_id, window_start, count)
      values (${input.organizationId}, ${new Date(start).toISOString()}::timestamptz, 1)
      on conflict (organization_id, window_start)
        do update set count = ingest_rate_counters.count + 1
      returning count, (select coalesce(o.ingest_rate_limit_per_second, ${fallback}::int)
                        from organizations o where o.id = ${input.organizationId}) as "limit"`)) as unknown as Array<{
      count: number;
      limit: number | null;
    }>;
    const count = Number(rows[0]?.count ?? 0);
    const limit = Number(rows[0]?.limit ?? fallback);
    return {
      allowed: limit > 0 && count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetAt,
      retryAfterSeconds,
    };
  } catch (e) {
    log.error(e, {
      event: "ingest_rate_counter_failed",
      detail: "failing OPEN — this request was allowed unmetered",
    });
    return { allowed: true, limit: fallback, remaining: fallback, resetAt, retryAfterSeconds };
  }
}

/** preHandler for the ingest routes, after `authenticate`. Sets the headers; 429 when over. */
export async function ingestRateLimit(req: FastifyRequest, reply: FastifyReply) {
  if (!req.organization) return;
  const d = await consumeIngestRate({ organizationId: req.organization.id });
  reply.header("X-RateLimit-Limit", String(d.limit));
  reply.header("X-RateLimit-Remaining", String(d.remaining));
  reply.header("X-RateLimit-Reset", String(Math.floor(d.resetAt.getTime() / 1000)));
  if (d.allowed) return;
  reply.header("Retry-After", String(d.retryAfterSeconds));
  log.info("usage ingest rate limit exceeded", {
    event: "ingest_rate_limited",
    limit: d.limit,
    retry_after_s: d.retryAfterSeconds,
  });
  return reply.code(429).send({
    error: {
      type: "rate_limit_error",
      message: `We could not record the events. Your organization sent more than ${d.limit} usage requests in one second. Send again after ${d.retryAfterSeconds} seconds.`,
    },
  });
}

/**
 * Admission control for the ingest routes, per process. The process cap is checked in
 * `onRequest`, before the body is parsed, so an overloaded process refuses work for the cost of
 * a header. The organization cap is checked after authentication. Both release when the
 * response is sent or the client goes away.
 */
let ingestInFlight = 0;
const orgInFlight = new Map<string, number>();
const SLOT = Symbol("ingestSlot");
const ORG_SLOT = Symbol("ingestOrgSlot");
type Slotted = FastifyRequest & { [SLOT]?: boolean; [ORG_SLOT]?: string };

/** For tests and the load harness: the counts right now. */
export function ingestAdmissionState(): { inFlight: number; orgs: number } {
  return { inFlight: ingestInFlight, orgs: orgInFlight.size };
}

// One line per kind per 10 s while refusing, with the count: a line per refused request was
// 1.3M lines (1.1 GB) in 18 minutes of overload, written on the path that sheds load.
const SHED_LOG_MS = 10_000;
const shedLog = new Map<string, { refused: number; since: number }>();
function noteRefused(event: "ingest_busy" | "ingest_org_busy", fields: Record<string, unknown>) {
  const now = Date.now();
  const s = shedLog.get(event) ?? { refused: 0, since: 0 };
  s.refused++;
  shedLog.set(event, s);
  if (now - s.since < SHED_LOG_MS) return;
  const line = { event, refused: s.refused, window_ms: s.since ? now - s.since : 0, ...fields };
  if (event === "ingest_busy") log.warn("usage ingest busy", line);
  else log.info("usage ingest busy for one organization", line);
  s.refused = 0;
  s.since = now;
}

function busy(reply: FastifyReply, code: 429 | 503, message: string) {
  reply.header("Retry-After", "1");
  return reply.code(code).send({ error: { type: "rate_limit_error", message } });
}

export async function ingestAdmission(req: FastifyRequest, reply: FastifyReply) {
  if (req.routeOptions?.config?.usageIngest !== true) return;
  const cap = config.USAGE_INGEST_MAX_IN_FLIGHT;
  if (cap > 0 && ingestInFlight >= cap) {
    noteRefused("ingest_busy", { in_flight: ingestInFlight, cap });
    return busy(
      reply,
      503,
      "We could not record the events. The server has too many usage requests now. Send again after 1 second.",
    );
  }
  ingestInFlight++;
  (req as Slotted)[SLOT] = true;
}

export async function ingestOrgAdmission(req: FastifyRequest, reply: FastifyReply) {
  const org = req.organization?.id;
  const cap = config.USAGE_INGEST_ORG_MAX_IN_FLIGHT;
  if (!org || cap <= 0) return;
  const n = orgInFlight.get(org) ?? 0;
  if (n >= cap) {
    noteRefused("ingest_org_busy", { in_flight: n, cap });
    return busy(
      reply,
      429,
      `We could not record the events. Your organization has more than ${cap} usage requests in progress. Send again after 1 second.`,
    );
  }
  orgInFlight.set(org, n + 1);
  (req as Slotted)[ORG_SLOT] = org;
}

/** Release whatever slots this request holds. Safe to call more than once. */
export function releaseIngestAdmission(req: FastifyRequest): void {
  const r = req as Slotted;
  if (r[SLOT]) {
    r[SLOT] = false;
    ingestInFlight = Math.max(0, ingestInFlight - 1);
  }
  const org = r[ORG_SLOT];
  if (org) {
    r[ORG_SLOT] = undefined;
    const n = (orgInFlight.get(org) ?? 1) - 1;
    if (n <= 0) orgInFlight.delete(org);
    else orgInFlight.set(org, n);
  }
}
