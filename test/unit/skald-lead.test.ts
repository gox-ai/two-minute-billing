import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  cloud: true,
  values: {} as Record<string, string | undefined>,
}));
vi.mock("@/platform/config", async (importActual) => {
  const actual = await importActual<typeof import("@/platform/config")>();
  return {
    ...actual,
    config: new Proxy(actual.config, {
      get: (t, k) => (k in env.values ? env.values[k as string] : t[k as keyof typeof t]),
    }),
  };
});
vi.mock("@/platform/edition", () => ({ isCloud: () => env.cloud }));

const { isTestEmail, sendSkaldLead, skaldSignature } = await import("@/platform/skald-lead");

const URL = "https://analytics.example.com/traffic-hooks/example.com/lead";
const SECRET = "test-secret-not-real";

function fakeFetch(status = 202) {
  return vi.fn(async () => new Response(null, { status }));
}

beforeEach(() => {
  env.cloud = true;
  env.values = { SKALD_LEAD_URL: URL, SKALD_LEAD_SECRET: SECRET, SKALD_TEST_EMAIL_DOMAINS: "" };
});

describe("skaldSignature", () => {
  it("is HMAC-SHA256 of '<t>.<body>' keyed with the secret", () => {
    const want = createHmac("sha256", SECRET).update('1700000000.{"a":1}').digest("hex");
    expect(skaldSignature(SECRET, 1700000000, '{"a":1}')).toBe(`t=1700000000,v1=${want}`);
  });
});

describe("sendSkaldLead", () => {
  it("posts a signed lead the signature verifies", async () => {
    const f = fakeFetch();
    const ok = await sendSkaldLead(
      { ref: "usr_01", action: "signup", email: "a@example.com", ip: "203.0.113.7" },
      f,
    );
    expect(ok).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(URL);
    const body = init.body as string;
    expect(JSON.parse(body)).toMatchObject({
      external_ref: "usr_01",
      action: "signup",
      email: "a@example.com",
      ip: "203.0.113.7",
    });
    expect(JSON.parse(body)).not.toHaveProperty("test");
    const sig = (init.headers as Record<string, string>)["x-skald-signature"] ?? "";
    const t = Number(/^t=(\d+),/.exec(sig)?.[1] ?? "");
    expect(sig).toBe(skaldSignature(SECRET, t, body));
  });

  it("sends nothing on self-hosted, or with the URL or secret unset", async () => {
    for (const setup of [
      () => (env.cloud = false),
      () => (env.values.SKALD_LEAD_URL = undefined),
      () => (env.values.SKALD_LEAD_SECRET = undefined),
    ]) {
      env.cloud = true;
      env.values = { SKALD_LEAD_URL: URL, SKALD_LEAD_SECRET: SECRET };
      setup();
      const f = fakeFetch();
      expect(await sendSkaldLead({ ref: "usr_01", action: "signup" }, f)).toBe(false);
      expect(f).not.toHaveBeenCalled();
    }
  });

  it("drops an address that is not an IP, and marks test leads", async () => {
    const f = fakeFetch();
    await sendSkaldLead({ ref: "usr_02", action: "signup", ip: "not-an-ip", test: true }, f);
    const body = JSON.parse(
      (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body).not.toHaveProperty("ip");
    expect(body.test).toBe(true);
  });

  it("never throws: a network failure or a refusal returns false", async () => {
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await sendSkaldLead({ ref: "usr_03", action: "signup" }, down)).toBe(false);
    expect(await sendSkaldLead({ ref: "usr_03", action: "signup" }, fakeFetch(401))).toBe(false);
  });
});

describe("isTestEmail", () => {
  it("matches a listed domain exactly, case ignored", () => {
    expect(isTestEmail("qa@Staff.Example", " staff.example , qa.example")).toBe(true);
    expect(isTestEmail("a@notstaff.example", "staff.example")).toBe(false);
    expect(isTestEmail("a@sub.staff.example", "staff.example")).toBe(false);
    expect(isTestEmail("a@staff.example", "")).toBe(false);
  });
});
