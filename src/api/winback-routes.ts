import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { authenticate, authenticatePortal } from "@/platform/auth";
import { withTenant } from "@/platform/db";
import { idempotency, idempotencyOnSend } from "@/platform/idempotency";
import { portalSessions } from "@db/schema";
import { resolveBusiness, badRequest, notFound, requirePerm } from "./helpers";
import { parseRequest } from "./strict-params";
import { redirectUrl } from "./limits";
import {
  claimWinbackOffer,
  createWinbackOffer,
  deleteWinbackOffer,
  getWinbackOffer,
  getWinbackOfferRule,
  listWinbackOffers,
  previewWinbackOffer,
  reorderWinbackOffers,
  serializeWinbackOffer,
  updateWinbackOffer,
  winbackConditionsSchema,
  winbackOfferFields as f,
  winbackReport,
  WinbackError,
} from "@/modules/retention/winback";
import { RestartError } from "@/modules/customer-portal/restart";
import { CheckoutError } from "@/modules/checkout/service";
import { CouponError } from "@/modules/coupons/service";

const createBody = z.object({
  name: f.name,
  conditions: winbackConditionsSchema.default({}),
  coupon: f.coupon,
  valid_days: f.valid_days.optional(),
  wait_months: f.wait_months.optional(),
  show_in_portal: f.show_in_portal.optional(),
  email_days: f.email_days.optional(),
  email_after_days: f.email_after_days.optional(),
  enabled: f.enabled.optional(),
});

const updateBody = z.object({
  name: f.name.optional(),
  conditions: winbackConditionsSchema.optional(),
  coupon: f.coupon.optional(),
  valid_days: f.valid_days.optional(),
  wait_months: f.wait_months.optional(),
  show_in_portal: f.show_in_portal.optional(),
  email_days: f.email_days.optional(),
  email_after_days: f.email_after_days.optional(),
  enabled: f.enabled.optional(),
});

/** `email_days` wins; the deprecated `email_after_days` is one day. */
function emailDaysOf(b: {
  email_days?: number[] | null;
  email_after_days?: number | null;
}): number[] | null | undefined {
  if (b.email_days !== undefined) return b.email_days;
  if (b.email_after_days === undefined) return undefined;
  return b.email_after_days === null ? null : [b.email_after_days];
}

const reorderBody = z.object({ ids: z.array(z.string().min(1).max(100)).max(100) });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");
const reportQuery = z.object({ start: day, end: day });

/** The portal page made for a win-back link: `/portal/winback`. */
export const WINBACK_FORWARD = "/portal/winback";

const fail = (reply: FastifyReply, e: unknown) => {
  if (e instanceof WinbackError || e instanceof RestartError) {
    if (e.status === 404) return notFound(reply, e.message);
    return reply
      .code(e.status)
      .send({ error: { type: "invalid_request_error", message: e.message } });
  }
  if (e instanceof CheckoutError || e instanceof CouponError) return badRequest(reply, e.message);
  throw e;
};

/**
 * Win-back offers (Settings → Win-back offers): a coupon for a customer who cancelled or whose
 * subscription ended. First enabled match wins. Plus the portal's view and claim of the offer.
 */
export async function registerWinbackRoutes(app: FastifyInstance) {
  const write = {
    preHandler: [authenticate, requirePerm("settings:manage"), idempotency],
    onSend: idempotencyOnSend,
  };
  const view = { preHandler: [authenticate, requirePerm("settings:view")] };

  app.get("/v1/businesses/:biz/winback_offers", view, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const rows = await listWinbackOffers(req.organization!.id, business.id);
    return { object: "list", data: rows.map(serializeWinbackOffer) };
  });

  app.post("/v1/businesses/:biz/winback_offers", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const parsed = parseRequest(createBody, req.body);
    if (!parsed.success) return badRequest(reply, parsed.error);
    const b = parsed.data;
    try {
      const row = await createWinbackOffer({
        organizationId: req.organization!.id,
        businessId: business.id,
        name: b.name,
        conditions: b.conditions,
        coupon: b.coupon,
        validDays: b.valid_days,
        waitMonths: b.wait_months,
        showInPortal: b.show_in_portal,
        emailDays: emailDaysOf(b),
        enabled: b.enabled,
      });
      return reply.code(201).send(serializeWinbackOffer(row));
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.post("/v1/businesses/:biz/winback_offers/reorder", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const parsed = parseRequest(reorderBody, req.body);
    if (!parsed.success) return badRequest(reply, parsed.error);
    try {
      const rows = await reorderWinbackOffers(req.organization!.id, business.id, parsed.data.ids);
      return { object: "list", data: rows.map(serializeWinbackOffer) };
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.get("/v1/businesses/:biz/winback_offers/:wbo", view, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const { wbo } = req.params as { wbo: string };
    const row = await getWinbackOfferRule(req.organization!.id, business.id, wbo);
    if (!row) return notFound(reply, `No such win-back offer: ${wbo}`);
    return serializeWinbackOffer(row);
  });

  app.patch("/v1/businesses/:biz/winback_offers/:wbo", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const parsed = parseRequest(updateBody, req.body);
    if (!parsed.success) return badRequest(reply, parsed.error);
    const { wbo } = req.params as { wbo: string };
    const b = parsed.data;
    try {
      const row = await updateWinbackOffer(req.organization!.id, business.id, wbo, {
        name: b.name,
        conditions: b.conditions,
        coupon: b.coupon,
        validDays: b.valid_days,
        waitMonths: b.wait_months,
        showInPortal: b.show_in_portal,
        emailDays: emailDaysOf(b),
        enabled: b.enabled,
      });
      if (!row) return notFound(reply, `No such win-back offer: ${wbo}`);
      return serializeWinbackOffer(row);
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.delete("/v1/businesses/:biz/winback_offers/:wbo", write, async (req, reply) => {
    const business = await resolveBusiness(req, reply);
    if (!business) return;
    const { wbo } = req.params as { wbo: string };
    const ok = await deleteWinbackOffer(req.organization!.id, business.id, wbo);
    if (!ok) return notFound(reply, `No such win-back offer: ${wbo}`);
    return reply.code(204).send();
  });

  // For the business's server: does this customer have an offer now? Records nothing, so the
  // app can call it on every page load and show its own "Claim offer" button.
  app.get(
    "/v1/businesses/:biz/customers/:cus/winback_offer",
    { preHandler: [authenticate, requirePerm("customers:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const { cus } = req.params as { cus: string };
      try {
        const offer = await previewWinbackOffer(req.organization!.id, business.id, cus);
        return offer ?? { object: "winback_offer", offer: null };
      } catch (e) {
        return fail(reply, e);
      }
    },
  );

  // Reports → Retention: the win-back section.
  app.get(
    "/v1/businesses/:biz/winback_report",
    { preHandler: [authenticate, requirePerm("reports:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(reportQuery, req.query ?? {});
      if (!parsed.success) return badRequest(reply, parsed.error);
      const from = new Date(`${parsed.data.start}T00:00:00Z`);
      const to = new Date(`${parsed.data.end}T00:00:00Z`);
      to.setUTCDate(to.getUTCDate() + 1);
      if (!(from < to)) return badRequest(reply, "start must be on or before end.");
      return {
        object: "winback_report",
        business: business.publicId,
        start: parsed.data.start,
        end: parsed.data.end,
        ...(await winbackReport(req.organization!.id, business.id, from, to)),
      };
    },
  );

  // ——— Portal: the customer's offer, and the claim ————————————————————————————
  const ctxOf = (req: {
    portalSession?: { organizationId: string; businessId: string; customerId: string } | null;
  }) => {
    const s = req.portalSession!;
    return { organizationId: s.organizationId, businessId: s.businessId, customerId: s.customerId };
  };
  /** A session made for the win-back link: the offer shows there even with the portal banner off. */
  const fromLink = async (organizationId: string, sessionPublicId: string) => {
    const [row] = await withTenant(organizationId, (tx) =>
      tx
        .select({ forwardUrl: portalSessions.forwardUrl })
        .from(portalSessions)
        .where(eq(portalSessions.publicId, sessionPublicId))
        .limit(1),
    );
    return row?.forwardUrl === WINBACK_FORWARD;
  };

  app.get("/portal/v1/winback", { preHandler: [authenticatePortal] }, async (req, reply) => {
    const s = req.portalSession!;
    try {
      const portal = !(await fromLink(s.organizationId, s.sessionPublicId));
      // A dashboard preview looks only; a customer seeing it starts the offer's validity.
      const offer = await getWinbackOffer(ctxOf(req), { show: !s.preview, portal });
      return offer ?? { object: "winback_offer", offer: null };
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.post(
    "/portal/v1/winback/claim",
    { preHandler: [authenticatePortal, idempotency], onSend: idempotencyOnSend },
    async (req, reply) => {
      const s = req.portalSession!;
      if (s.preview)
        return reply.code(403).send({
          error: { type: "invalid_request_error", message: "Preview: nothing changed." },
        });
      const parsed = parseRequest(
        z.object({ return_url: redirectUrl().optional(), cancel_url: redirectUrl().optional() }),
        req.body ?? {},
      );
      if (!parsed.success) return badRequest(reply, parsed.error);
      try {
        const portal = !(await fromLink(s.organizationId, s.sessionPublicId));
        const r = await claimWinbackOffer(ctxOf(req), {
          portal,
          ...(parsed.data.return_url ? { returnUrl: parsed.data.return_url } : {}),
          cancelUrl: parsed.data.cancel_url ?? parsed.data.return_url,
        });
        return reply.code(200).send(r);
      } catch (e) {
        return fail(reply, e);
      }
    },
  );
}
