import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { authenticate } from "@/platform/auth";
import { config } from "@/platform/config";
import { withTenant } from "@/platform/db";
import { and, eq } from "drizzle-orm";
import { subscriptions } from "@db/schema";
import { createPortalSession } from "@/modules/customer-portal/service";
import { idempotency, idempotencyOnSend } from "@/platform/idempotency";
import {
  resolveBusiness,
  badRequest,
  callerHolds,
  missingPermission,
  notFound,
  requirePerm,
} from "./helpers";
import { permissionDef } from "@/modules/auth/permissions";
import { parseRequest } from "./strict-params";
import {
  conditionsSchema,
  createRetentionRule,
  experimentSchema,
  deleteRetentionRule,
  getRetentionRule,
  listRetentionRules,
  offersSchema,
  reorderRetentionRules,
  RetentionRuleError,
  serializeRule,
  updateRetentionRule,
} from "@/modules/retention/rules";
import {
  previewCancelFlow,
  staffAcceptRetentionOffer,
  staffRetentionOffers,
  getCancellationFeedback,
} from "@/modules/customer-portal/retention";
import { CouponError } from "@/modules/coupons/service";
import { listRetentionActivity, MAX_ACTIVITY } from "@/modules/retention/activity";
import { HostedReportError } from "@/modules/metrics/hosted-page-reports";
import { computeRetentionReport } from "@/modules/retention/report";
import { getCommentThemes, runCommentThemes, ThemeError } from "@/modules/retention/themes";
import { REASON_CATEGORIES } from "@/modules/reason-codes/service";
import { PortalChangeError } from "@/modules/customer-portal/plan-change";

const createBody = z.object({
  name: z.string().trim().min(1).max(100),
  conditions: conditionsSchema.default({}),
  offers: offersSchema.default({}),
  experiment: experimentSchema.nullable().optional(),
  enabled: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

const updateBody = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  conditions: conditionsSchema.optional(),
  offers: offersSchema.optional(),
  experiment: experimentSchema.nullable().optional(),
  enabled: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

const reorderBody = z.object({ ids: z.array(z.string().min(1).max(100)).max(100) });

const staffOfferBody = z.object({
  offer: z.enum(["pause", "downgrade", "discount", "contact"]),
  months: z.number().int().min(1).max(12).optional(),
  reason_code: z.string().trim().min(1).max(100).optional(),
});

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");
const activityQuery = z.object({
  start: day,
  end: day,
  limit: z.coerce.number().int().min(1).max(MAX_ACTIVITY).optional(),
  q: z.string().max(100).optional(),
  by: z.enum(["customer", "staff"]).optional(),
});

const reportQuery = z.object({
  start: day,
  end: day,
  compare: z.enum(["true", "false"]).optional(),
  currency: z.string().trim().min(3).max(3).optional(),
  plan: z.string().trim().min(1).max(100).optional(),
  rule: z.string().trim().min(1).max(100).optional(),
  category: z.enum([...REASON_CATEGORIES, "other"] as [string, ...string[]]).optional(),
  by: z.enum(["customer", "staff"]).optional(),
});

const themesBody = z.object({ start: day, end: day });

const THEME_STATUS: Record<ThemeError["code"], number> = {
  unavailable: 409,
  disabled: 409,
  cap_reached: 402,
  too_soon: 429,
  no_comments: 400,
  failed: 502,
};

const previewBody = z.object({
  subscription: z.string().trim().min(1).max(100),
  reason_code: z.string().trim().min(1).max(100).optional(),
});

/**
 * Retention rules (Settings → Retention): which offers the portal cancel flow shows, by
 * reason and by who is cancelling. First enabled match wins; no match = the default offers.
 */
export async function registerRetentionRuleRoutes(app: FastifyInstance) {
  const write = {
    preHandler: [authenticate, requirePerm("settings:manage"), idempotency],
    onSend: idempotencyOnSend,
  };

  app.get(
    "/v1/businesses/:biz/retention_rules",
    { preHandler: [authenticate, requirePerm("settings:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const rows = await listRetentionRules(req.organization!.id, business.id);
      return { object: "list", data: rows.map(serializeRule) };
    },
  );

  app.post("/v1/businesses/:biz/retention_rules", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const parsed = parseRequest(createBody, req.body);
    if (!parsed.success) return badRequest(reply, parsed.error);
    try {
      const row = await createRetentionRule({
        organizationId: req.organization!.id,
        businessId: business.id,
        ...parsed.data,
      });
      return reply.code(201).send(serializeRule(row));
    } catch (e) {
      if (e instanceof RetentionRuleError) return badRequest(reply, e.message);
      throw e;
    }
  });

  app.post("/v1/businesses/:biz/retention_rules/reorder", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const parsed = parseRequest(reorderBody, req.body);
    if (!parsed.success) return badRequest(reply, parsed.error);
    try {
      const rows = await reorderRetentionRules(req.organization!.id, business.id, parsed.data.ids);
      return { object: "list", data: rows.map(serializeRule) };
    } catch (e) {
      if (e instanceof RetentionRuleError) return badRequest(reply, e.message);
      throw e;
    }
  });

  app.post(
    "/v1/businesses/:biz/retention_rules/preview",
    // Reads only, but a POST takes a write permission (route gate).
    { preHandler: [authenticate, requirePerm("settings:manage")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(previewBody, req.body);
      if (!parsed.success) return badRequest(reply, parsed.error);
      try {
        return await previewCancelFlow(
          req.organization!.id,
          business.id,
          parsed.data.subscription,
          parsed.data.reason_code,
        );
      } catch (e) {
        if (e instanceof PortalChangeError)
          return reply
            .code(e.status)
            .send({ error: { type: "invalid_request_error", message: e.message } });
        throw e;
      }
    },
  );

  // A link that opens the real cancel flow for one subscription, as a preview: the portal
  // reads everything and changes nothing (0577). Framed by the dashboard.
  app.post(
    "/v1/businesses/:biz/retention_rules/preview_session",
    {
      preHandler: [authenticate, requirePerm("settings:manage"), idempotency],
      onSend: idempotencyOnSend,
    },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(
        z.object({ subscription: z.string().trim().min(1).max(100) }),
        req.body,
      );
      if (!parsed.success) return badRequest(reply, parsed.error);
      const [sub] = await withTenant(req.organization!.id, (tx) =>
        tx
          .select({ publicId: subscriptions.publicId, customerId: subscriptions.customerId })
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.publicId, parsed.data.subscription),
              eq(subscriptions.businessId, business.id),
            ),
          )
          .limit(1),
      );
      if (!sub) return notFound(reply, `No such subscription: ${parsed.data.subscription}`);
      const base = (config.PORTAL_BASE_URL ?? "").replace(/\/$/, "");
      const dashboard = config.DASHBOARD_BASE_URL ?? config.PORTAL_BASE_URL;
      if (!base || !dashboard)
        return reply.code(409).send({
          error: { type: "invalid_request_error", message: "The customer portal is not set up." },
        });
      const session = await createPortalSession({
        organizationId: req.organization!.id,
        businessId: business.id,
        customerId: sub.customerId,
        forwardUrl: `/portal/cancel?sub=${sub.publicId}`,
        previewOrigin: new URL(dashboard).origin,
        accessTtlMs: 10 * 60_000,
      });
      return {
        object: "retention_preview_session",
        url: `${base}/portal/s/${session.accessToken}`,
        expires_at: session.accessExpiresAt,
      };
    },
  );

  app.get(
    "/v1/businesses/:biz/retention_rules/:rrl",
    { preHandler: [authenticate, requirePerm("settings:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const { rrl } = req.params as { rrl: string };
      const row = await getRetentionRule(req.organization!.id, business.id, rrl);
      if (!row) return notFound(reply, `No such retention rule: ${rrl}`);
      return serializeRule(row);
    },
  );

  app.patch("/v1/businesses/:biz/retention_rules/:rrl", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const parsed = parseRequest(updateBody, req.body);
    if (!parsed.success) return badRequest(reply, parsed.error);
    const { rrl } = req.params as { rrl: string };
    try {
      const row = await updateRetentionRule(req.organization!.id, business.id, rrl, parsed.data);
      if (!row) return notFound(reply, `No such retention rule: ${rrl}`);
      return serializeRule(row);
    } catch (e) {
      if (e instanceof RetentionRuleError) return badRequest(reply, e.message);
      throw e;
    }
  });

  app.delete("/v1/businesses/:biz/retention_rules/:rrl", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const { rrl } = req.params as { rrl: string };
    const ok = await deleteRetentionRule(req.organization!.id, business.id, rrl);
    if (!ok) return notFound(reply, `No such retention rule: ${rrl}`);
    return reply.code(204).send();
  });

  // ── Staff: the offers a subscription gets, and taking one for the customer ──
  const portalError = (reply: FastifyReply, e: unknown) => {
    if (e instanceof PortalChangeError)
      return reply
        .code(e.status)
        .send({ error: { type: "invalid_request_error", message: e.message } });
    if (e instanceof CouponError) return badRequest(reply, e.message);
    throw e;
  };

  app.get(
    "/v1/businesses/:biz/subscriptions/:sub/retention_offers",
    { preHandler: [authenticate, requirePerm("subscriptions:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const { sub } = req.params as { sub: string };
      const q = req.query as { reason_code?: unknown };
      const reasonCode =
        typeof q.reason_code === "string" && q.reason_code.trim()
          ? q.reason_code.trim()
          : undefined;
      try {
        return await staffRetentionOffers(req.organization!.id, business.id, sub, reasonCode);
      } catch (e) {
        return portalError(reply, e);
      }
    },
  );

  app.get(
    "/v1/businesses/:biz/subscriptions/:sub/cancellation_feedback",
    { preHandler: [authenticate, requirePerm("subscriptions:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const { sub } = req.params as { sub: string };
      const feedback = await getCancellationFeedback(req.organization!.id, business.id, sub);
      if (!feedback) return notFound(reply, `No cancellation feedback for subscription: ${sub}`);
      return feedback;
    },
  );

  app.post(
    "/v1/businesses/:biz/subscriptions/:sub/retention_offer",
    {
      preHandler: [authenticate, requirePerm("subscriptions:manage"), idempotency],
      onSend: idempotencyOnSend,
    },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(staffOfferBody, req.body);
      if (!parsed.success) return badRequest(reply, parsed.error);
      const { sub } = req.params as { sub: string };
      try {
        return await staffAcceptRetentionOffer(req.organization!.id, business.id, sub, {
          offer: parsed.data.offer,
          ...(parsed.data.months !== undefined ? { months: parsed.data.months } : {}),
          ...(parsed.data.reason_code !== undefined ? { reasonCode: parsed.data.reason_code } : {}),
        });
      } catch (e) {
        return portalError(reply, e);
      }
    },
  );

  // Offers taken and cancels in the cancel flow, newest first, over business-zone days.
  app.get(
    "/v1/businesses/:biz/retention_events",
    { preHandler: [authenticate, requirePerm("reports:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(activityQuery, req.query ?? {});
      if (!parsed.success) return badRequest(reply, parsed.error);
      try {
        return await listRetentionActivity(req.organization!.id, business.id, parsed.data);
      } catch (e) {
        if (e instanceof HostedReportError) return badRequest(reply, e.message);
        throw e;
      }
    },
  );

  // Reports → Retention: funnel, weekly series, reasons, offers, rules, tests, competitors.
  app.get(
    "/v1/businesses/:biz/retention_report",
    { preHandler: [authenticate, requirePerm("reports:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(reportQuery, req.query ?? {});
      if (!parsed.success) return badRequest(reply, parsed.error);
      const q = parsed.data;
      try {
        const report = await computeRetentionReport(req.organization!.id, business.id, {
          start: q.start,
          end: q.end,
          compare: q.compare === "true",
          currency: q.currency ?? null,
          plan: q.plan ?? null,
          rule: q.rule ?? null,
          category: q.category ?? null,
          by: q.by ?? null,
        });
        return { business: business.publicId, ...report };
      } catch (e) {
        if (e instanceof HostedReportError) return badRequest(reply, e.message);
        throw e;
      }
    },
  );

  // The newest comment themes for a date range. Never calls a model.
  app.get(
    "/v1/businesses/:biz/retention_comment_themes",
    { preHandler: [authenticate, requirePerm("reports:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(themesBody, req.query ?? {});
      if (!parsed.success) return badRequest(reply, parsed.error);
      try {
        return await getCommentThemes(req.organization!.id, business.id, parsed.data);
      } catch (e) {
        if (e instanceof HostedReportError) return badRequest(reply, e.message);
        throw e;
      }
    },
  );

  // Group the range's comments into themes: one model call, on the assistant's allowance.
  app.post(
    "/v1/businesses/:biz/retention_comment_themes",
    {
      preHandler: [authenticate, requirePerm("assistant:use"), idempotency],
      onSend: idempotencyOnSend,
    },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(themesBody, req.body ?? {});
      if (!parsed.success) return badRequest(reply, parsed.error);
      // The themes quote customers' comments: the report's own permission too.
      if (!callerHolds(req, "reports:view"))
        return missingPermission(reply, permissionDef("reports:view")!, !!req.hasOperator);
      const userId = req.operatorUserId;
      if (!userId)
        return reply.code(403).send({
          error: {
            type: "invalid_request_error",
            message: "Sign in to the dashboard to group comments.",
          },
        });
      try {
        return await runCommentThemes(req.organization!.id, business.id, userId, parsed.data);
      } catch (e) {
        if (e instanceof HostedReportError) return badRequest(reply, e.message);
        if (e instanceof ThemeError)
          return reply
            .code(THEME_STATUS[e.code])
            .send({ error: { type: "invalid_request_error", code: e.code, message: e.message } });
        throw e;
      }
    },
  );
}
