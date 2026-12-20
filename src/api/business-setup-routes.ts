import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "@/platform/auth";
import { idempotency, idempotencyOnSend } from "@/platform/idempotency";
import { badRequest, noMemberPermission, requirePerm, resolveBusiness } from "./helpers";
import { parseRequest } from "./strict-params";
import { getSetupReadiness, setSetupHidden } from "@/modules/tenancy/setup-readiness";

const hiddenBody = z.object({ hidden: z.boolean() });

/**
 * First-run readiness: the steps this business still needs before it can bill the way it
 * said it bills. Ids and `done` only; the dashboard owns the words and the links.
 */
export async function registerBusinessSetupRoutes(app: FastifyInstance) {
  app.get(
    "/v1/businesses/:biz/setup",
    { preHandler: [authenticate, requirePerm("settings:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const r = await getSetupReadiness(req.organization!.id, business.id, req.operatorUserId);
      if (!r)
        return reply.code(404).send({
          error: {
            type: "invalid_request_error",
            message: `No such business: ${business.publicId}`,
          },
        });
      const done = r.steps.filter((s) => s.done).length;
      return {
        object: "business_setup",
        business: business.publicId,
        livemode: business.livemode,
        billing_models: r.billingModels,
        onboarding_tracks: r.onboardingTracks,
        currency: r.currency,
        matching_gateway_accounts: r.matchingGateways,
        steps: r.steps,
        completed: done,
        total: r.steps.length,
        ready: done === r.steps.length,
        hidden: r.hidden,
        go_live: r.goLive && {
          business: r.goLive.business,
          country: r.goLive.country,
          steps: r.goLive.steps,
          completed: r.goLive.steps.filter((s) => s.done).length,
          total: r.goLive.steps.length,
        },
        api_steps: r.api,
        imported: r.imported,
        ...(r.testCheckout !== undefined
          ? {
              test_checkout: r.testCheckout && {
                session: r.testCheckout.session,
                customer: r.testCheckout.customer,
                subscription: r.testCheckout.subscription,
                invoice: r.testCheckout.invoice,
                invoice_number: r.testCheckout.invoiceNumber,
                invoice_status: r.testCheckout.invoiceStatus,
                total_minor: r.testCheckout.totalMinor,
                currency: r.testCheckout.currency,
              },
            }
          : {}),
      };
    },
  );

  // A member's own view: hide or show "Get started" for them. Needs a signed-in member.
  app.put(
    "/v1/businesses/:biz/setup/hidden",
    {
      preHandler: [
        authenticate,
        noMemberPermission("the signed-in member's own setup view"),
        idempotency,
      ],
      onSend: idempotencyOnSend,
    },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(hiddenBody, req.body);
      if (!parsed.success) return badRequest(reply, parsed.error);
      if (!req.operatorUserId)
        return badRequest(reply, "Only a signed-in member can hide or show the setup steps.");
      await setSetupHidden(
        req.organization!.id,
        business.id,
        req.operatorUserId,
        parsed.data.hidden,
      );
      return {
        object: "business_setup_hidden",
        business: business.publicId,
        hidden: parsed.data.hidden,
      };
    },
  );
}
