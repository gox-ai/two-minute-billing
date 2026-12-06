/**
 * Embedding routes: the business's list of websites that may embed its checkout, portal and
 * usage widget, and the lookup the storefront makes before it lets a page be framed.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "@/platform/auth";
import { idempotency, idempotencyOnSend } from "@/platform/idempotency";
import { config } from "@/platform/config";
import { EMBED_SCRIPT, EMBED_SCRIPT_INTEGRITY } from "@/modules/embedding/embed-script";
import {
  EMBED_SIZE_KEYS,
  MAX_EMBED_ORIGINS,
  checkEmbedSize,
  getEmbedSettings,
  normaliseEmbedOrigin,
  resolveFrameAncestor,
  setEmbedOrigins,
  setEmbedSizes,
  type EmbedSizes,
} from "@/modules/embedding/service";
import { badRequest, requirePerm, resolveBusiness } from "./helpers";
import { parseRequest } from "./strict-params";

// Every field is optional (a partial update); at least one must be present. A size is a whole
// number, or null to go back to the default. The range is checked by `checkEmbedSize`.
const size = z.number().nullable().optional();
const settingsBody = z.object({
  origins: z.array(z.string().min(1).max(300)).max(MAX_EMBED_ORIGINS).optional(),
  checkout_max_width: size,
  checkout_max_height: size,
  portal_max_width: size,
  portal_max_height: size,
});

/** Where a page loads `embed.js` from: the API host developers are told to call. */
const scriptUrl = () => {
  const base = config.ADVERTISED_API_URL;
  return base ? `${base.replace(/\/$/, "")}/js/v1/embed.js` : null;
};

const settingsView = (s: { origins: string[] } & EmbedSizes) => ({
  object: "embedding_settings",
  origins: s.origins,
  checkout_max_width: s.checkout_max_width,
  checkout_max_height: s.checkout_max_height,
  portal_max_width: s.portal_max_width,
  portal_max_height: s.portal_max_height,
  script_url: scriptUrl(),
  script_integrity: EMBED_SCRIPT_INTEGRITY,
});

export async function registerEmbeddingRoutes(app: FastifyInstance) {
  app.get(
    "/v1/businesses/:biz/settings/embedding",
    { preHandler: [authenticate, requirePerm("settings:view")] },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      return settingsView(await getEmbedSettings(req.organization!.id, business.id));
    },
  );

  app.put(
    "/v1/businesses/:biz/settings/embedding",
    {
      preHandler: [authenticate, requirePerm("settings:manage"), idempotency],
      onSend: idempotencyOnSend,
    },
    async (req, reply) => {
      const business = await resolveBusiness(req, reply);
      if (!business) return;
      const parsed = parseRequest(settingsBody, req.body ?? {});
      if (!parsed.success) return badRequest(reply, parsed.error);
      const sizes: Partial<EmbedSizes> = {};
      for (const key of EMBED_SIZE_KEYS) {
        const v = parsed.data[key];
        if (v === undefined) continue;
        if (v === null) {
          sizes[key] = null;
          continue;
        }
        const c = checkEmbedSize(key, v);
        if ("error" in c)
          return reply.code(400).send({
            error: {
              type: "invalid_request_error",
              message: `We could not save the pop-over size. ${c.error} Enter a size in range, or leave it empty for the default.`,
              param: key,
            },
          });
        sizes[key] = c.value;
      }
      if (parsed.data.origins === undefined && !Object.keys(sizes).length)
        return badRequest(reply, "Send origins or a pop-over size to change.");
      let origins: string[] | undefined;
      if (parsed.data.origins) {
        origins = [];
        for (const [i, raw] of parsed.data.origins.entries()) {
          const n = normaliseEmbedOrigin(raw);
          if ("error" in n)
            return reply.code(400).send({
              error: {
                type: "invalid_request_error",
                message: `We could not save the websites. ${n.error}`,
                param: `origins.${i}`,
              },
            });
          origins.push(n.origin);
        }
      }
      const org = req.organization!.id;
      if (origins) await setEmbedOrigins(org, business.id, origins);
      await setEmbedSizes(org, business.id, sizes);
      return settingsView(await getEmbedSettings(org, business.id));
    },
  );

  // The loader. Public, static JS: any page may load it (SRI needs CORS on a cross-origin script).
  app.get("/js/v1/embed.js", async (_req, reply) =>
    reply
      .header("content-type", "application/javascript; charset=utf-8")
      .header("access-control-allow-origin", "*")
      .header("cache-control", "public, max-age=300")
      .send(EMBED_SCRIPT),
  );

  // Public, called by the storefront's server before it answers a framed page. Says only which
  // website may frame the page this credential opens; never whether the credential is valid.
  app.get("/storefront/v1/frame_ancestor", async (req, reply) => {
    const { credential } = (req.query ?? {}) as { credential?: unknown };
    const origin =
      typeof credential === "string" && credential.length <= 200
        ? await resolveFrameAncestor(credential)
        : null;
    reply.header("cache-control", "no-store");
    return { object: "frame_ancestor", frame_ancestor: origin };
  });
}
