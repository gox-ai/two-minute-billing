/**
 * OpenAPI for the business's allowed websites: who may embed its checkout, portal and usage
 * widget. Spread into `openapi.ts`.
 */

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (name: string, description: string) => ({
  description,
  content: { "application/json": { schema: ref(name) } },
});
const biz = {
  name: "biz",
  in: "path",
  required: true,
  schema: { type: "string" },
  description: "The business's id (biz_…).",
};

export const EMBEDDING_PATHS = {
  "/v1/businesses/{biz}/settings/embedding": {
    get: {
      tags: ["Businesses"],
      summary: "Get the allowed websites",
      description:
        "The websites that may show this business's checkout, customer portal and usage widget " +
        "inside their own pages, and the largest size of the checkout and portal pop-overs. " +
        "The usage widget settings read the same list.",
      parameters: [biz],
      responses: { "200": json("EmbeddingSettings", "The allowed websites.") },
    },
    put: {
      tags: ["Businesses"],
      summary: "Set the allowed websites",
      description:
        "Replaces the list of websites, as origins (scheme, host and port, for example " +
        "`https://app.example.com`). https only; plain http is accepted only from a loopback " +
        "origin, and a session may name a loopback origin in a test business only. A checkout or " +
        "portal session names one of these in `embed_origin`. Removing a website stops its " +
        "embeds on the next page load. At most 20. Every field is optional, so you can change the " +
        "pop-over sizes without sending the list; send at least one field. A size is a whole " +
        "number of pixels (width 360 to 1600, height 480 to 1400), or `null` to use the " +
        "default (checkout 480 by 760, portal 720 by 860). A pop-over is never larger than the " +
        "visitor's screen, and a phone screen shows it full screen. The loader (`embed.js`) is " +
        "the same for every business: the link that a session returns carries the size.",
      parameters: [biz],
      requestBody: {
        required: true,
        content: { "application/json": { schema: ref("EmbeddingSettingsUpdate") } },
      },
      responses: {
        "200": json("EmbeddingSettings", "The saved list."),
        "400": json("Error", "A website or a size is not valid. `param` names it."),
      },
    },
  },
};

const sizeField = (what: string, min: number, max: number, dflt: number) => ({
  type: "integer",
  nullable: true,
  minimum: min,
  maximum: max,
  description: `The largest ${what}, in pixels (${min} to ${max}). Null = the default, ${dflt}.`,
});
const SIZE_FIELDS = {
  checkout_max_width: sizeField("width of the checkout pop-over", 360, 1600, 480),
  checkout_max_height: sizeField("height of the checkout pop-over", 480, 1400, 760),
  portal_max_width: sizeField("width of the portal pop-over", 360, 1600, 720),
  portal_max_height: sizeField("height of the portal pop-over", 480, 1400, 860),
};

export const EMBEDDING_SCHEMAS = {
  EmbeddingSettings: {
    type: "object",
    properties: {
      object: { type: "string", enum: ["embedding_settings"] },
      origins: {
        type: "array",
        items: { type: "string", example: "https://app.example.com" },
      },
      ...SIZE_FIELDS,
      script_url: {
        type: "string",
        nullable: true,
        description:
          "Where the page loads `embed.js` from: this API's public URL (ADVERTISED_API_URL). Null when it is not set.",
      },
      script_integrity: {
        type: "string",
        description: "The Subresource Integrity hash for the script tag's `integrity` attribute.",
      },
    },
  },
  EmbeddingSettingsUpdate: {
    type: "object",
    description: "Every field is optional. Send at least one.",
    properties: {
      origins: { type: "array", maxItems: 20, items: { type: "string" } },
      ...SIZE_FIELDS,
    },
  },
};
