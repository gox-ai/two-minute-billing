/**
 * OpenAPI for win-back offers: a coupon for a customer who cancelled or whose subscription
 * ended. Spread into `openapi.ts`, which passes its shared parameters and schemas.
 */
type Obj = Record<string, unknown>;

/** The win-back conditions: the retention rule conditions without `statuses`, plus two. */
export function winbackConditionsSpec(retentionConditions: { properties: Obj }) {
  const { statuses: _statuses, ...ruleProps } = retentionConditions.properties;
  return {
    type: "object",
    description:
      "Who gets the offer. Every key you set must match. An empty object matches every customer who cancelled.",
    properties: {
      states: {
        type: "array",
        minItems: 1,
        items: { type: "string", enum: ["in_term", "ended"] },
        description:
          "`in_term`: the customer cancelled and the plan still runs to its term end. `ended`: the subscription ended.",
      },
      days_since: {
        type: "object",
        description:
          "Days since the cancel (`in_term`) or since the end (`ended`). Set `gte`, `lt` or both.",
        properties: {
          gte: {
            type: "integer",
            minimum: 0,
            description: "The lowest number of days that matches.",
          },
          lt: {
            type: "integer",
            minimum: 1,
            description: "The first number of days that does not match. Above `gte`.",
          },
        },
      },
      ...ruleProps,
    },
  };
}

export function winbackPaths(d: {
  bizParam: Obj;
  idempotencyHeader: Obj;
  errResp: (description: string) => Obj;
  /** The retention rule conditions; `statuses` is left out here. */
  retentionConditions: { properties: Obj } & Obj;
}) {
  const conditions = winbackConditionsSpec(d.retentionConditions);
  const wbo = {
    name: "wbo",
    in: "path",
    required: true,
    schema: { type: "string" },
    description: "The win-back offer id (`wbo_…`).",
  };
  const fields = {
    name: { type: "string", minLength: 1, maxLength: 200, description: "The name operators see." },
    conditions,
    coupon: {
      type: "string",
      description:
        "The coupon code the offer applies. It must be active and not used by the cancel flow.",
    },
    valid_days: {
      type: "integer",
      minimum: 3,
      maximum: 90,
      description: "Days the offer stays open after the customer first sees it. Default 14.",
    },
    wait_months: {
      type: "integer",
      minimum: 1,
      maximum: 36,
      description:
        "Months before a customer who got a win-back offer can get another one. Default 12.",
    },
    show_in_portal: {
      type: "boolean",
      description: "Whether the customer portal shows the offer as a banner. Default true.",
    },
    email_days: {
      type: "array",
      nullable: true,
      items: { type: "integer", minimum: 1, maximum: 90 },
      minItems: 1,
      maxItems: 5,
      description:
        "Days after the customer cancelled to email the offer: one email on each day, while the plan still runs to its term end or after it ended. Sorted, duplicates removed. Null sends no email. Default [1, 3, 5]. A claim, a new subscription or the end of the offer stops the emails. The emails go only when the business switches on the winback_offer email.",
    },
    email_after_days: {
      type: "integer",
      nullable: true,
      minimum: 1,
      maximum: 90,
      deprecated: true,
      description: "Deprecated: use email_days. One email day; the first of email_days when read.",
    },
    enabled: { type: "boolean", description: "Whether the offer is in use. Default true." },
  };
  const tags = ["Win-back Offers"];
  return {
    "/v1/businesses/{biz}/winback_offers": {
      get: {
        tags,
        summary: "List win-back offers",
        description: "The offers in the order that we check them.",
        parameters: [d.bizParam],
        responses: { "200": { description: "Success" } },
      },
      post: {
        tags,
        summary: "Create a win-back offer",
        description:
          "A new offer goes last. The first enabled offer that matches a customer is shown. A business can have at most 50 offers.",
        parameters: [d.bizParam, d.idempotencyHeader],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["name", "coupon"], properties: fields },
            },
          },
        },
        responses: {
          "201": { description: "Created" },
          "400": d.errResp("Invalid body, unknown or cancel-flow coupon, or too many offers"),
        },
      },
    },
    "/v1/businesses/{biz}/winback_offers/reorder": {
      post: {
        tags,
        summary: "Reorder win-back offers",
        description: "Sets the order of checks. Send the ids of every offer in the new order.",
        parameters: [d.bizParam, d.idempotencyHeader],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["ids"],
                properties: {
                  ids: {
                    type: "array",
                    maxItems: 100,
                    items: { type: "string" },
                    description: "The offer ids, first to check first.",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Success" },
          "400": d.errResp("Invalid body, or an id is not an offer of this business"),
        },
      },
    },
    "/v1/businesses/{biz}/winback_offers/{wbo}": {
      get: {
        tags,
        summary: "Retrieve a win-back offer",
        description: "One offer.",
        parameters: [d.bizParam, wbo],
        responses: { "200": { description: "Success" }, "404": d.errResp("No such offer") },
      },
      patch: {
        tags,
        summary: "Update a win-back offer",
        description: "Changes only the fields you send. An offer already shown keeps its coupon.",
        parameters: [d.bizParam, wbo, d.idempotencyHeader],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", properties: fields } } },
        },
        responses: {
          "200": { description: "Success" },
          "400": d.errResp("Invalid body, or unknown or cancel-flow coupon"),
          "404": d.errResp("No such offer"),
        },
      },
      delete: {
        tags,
        summary: "Delete a win-back offer",
        description:
          "Customers stop getting the offer. An offer already shown stays open until it ends.",
        parameters: [d.bizParam, wbo, d.idempotencyHeader],
        responses: { "204": { description: "Deleted" }, "404": d.errResp("No such offer") },
      },
    },
    "/v1/businesses/{biz}/customers/{cus}/winback_offer": {
      get: {
        tags,
        summary: "Retrieve a customer's win-back offer",
        description:
          "The offer this customer would see now, with its figures, or `offer: null`. Records nothing, so your app can call it to decide when to show its own Claim offer button. Show the offer with a portal session made with `action: winback`.",
        parameters: [
          d.bizParam,
          {
            name: "cus",
            in: "path",
            required: true,
            schema: { type: "string" },
            description: "The customer id (`cus_…`).",
          },
        ],
        responses: { "200": { description: "Success" }, "404": d.errResp("No such customer") },
      },
    },
    "/v1/businesses/{biz}/winback_report": {
      get: {
        tags,
        summary: "Retrieve the win-back report",
        description:
          "Offers shown in the date range: how many were shown and claimed, the MRR won back, and the figures per offer.",
        parameters: [
          d.bizParam,
          {
            name: "start",
            in: "query",
            required: true,
            schema: { type: "string", format: "date" },
            description: "The first day, YYYY-MM-DD.",
          },
          {
            name: "end",
            in: "query",
            required: true,
            schema: { type: "string", format: "date" },
            description: "The last day, YYYY-MM-DD.",
          },
        ],
        responses: { "200": { description: "Success" }, "400": d.errResp("Invalid dates") },
      },
    },
  };
}
