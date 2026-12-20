/**
 * Per-organization in-flight cap (`API_ORG_MAX_IN_FLIGHT`, platform/org-admission.ts), over
 * real HTTP so client aborts and dropped sockets are real.
 *
 *  - § A one org past the cap gets 429 + Retry-After for the excess; another org in the same
 *        window is admitted and answered promptly; counts return to 0
 *  - § B a handler that throws releases its slot
 *  - § C a client abort releases its slot, once (no double decrement when the handler ends)
 *  - § D a socket destroyed mid-handler (what a request timeout does) releases its slot
 *  - § E the dashboard key and usage-ingest routes are not counted
 *  - § F setting 0 counts nothing and refuses nothing
 *
 *   pnpm verify:org-in-flight
 */
import { buildApp } from "@/index";
import { closeDb } from "@/platform/db";
import { authenticate } from "@/platform/auth";
import { noMemberPermission } from "@/api/helpers";
import { createOrganization, createApiKey } from "@/modules/tenancy/service";
import { orgAdmissionState } from "@/platform/org-admission";
import { config } from "@/platform/config";
import { pinMfaMandateOff } from "./lib/mfa-policy";

pinMfaMandateOff();
const app = await buildApp({ logger: false });
const checks: Array<[string, boolean]> = [];
const ok = (n: string, c: boolean) => checks.push([n, c]);
const setCap = (n: number) => {
  (config as { API_ORG_MAX_IN_FLIGHT: number }).API_ORG_MAX_IN_FLIGHT = n;
};

// Slow handlers wait on `gate` until the test opens it.
let open: () => void = () => {};
let gate = Promise.resolve();
const closeGate = () => {
  gate = new Promise<void>((r) => (open = r));
};
const probe = { preHandler: [authenticate, noMemberPermission("verify probe route")] };
app.get("/v1/__probe/slow", probe, async () => {
  await gate;
  return { ok: true };
});
app.get("/v1/__probe/boom", probe, async () => {
  throw new Error("probe failure");
});
app.get("/v1/__probe/drop", probe, async (req) => {
  req.raw.socket.destroy();
  await gate;
  return { ok: true };
});
app.get("/v1/__probe/ingest", { ...probe, config: { usageIngest: true } }, async () => {
  await gate;
  return { ok: true };
});

const base = await app.listen({ host: "127.0.0.1", port: 0 });
const get = (path: string, secret: string, signal?: AbortSignal) =>
  fetch(base + path, { headers: { authorization: `Bearer ${secret}` }, signal });
const settle = (path: string, secret: string, signal?: AbortSignal) =>
  get(path, secret, signal).then(
    async (r) => ({
      status: r.status,
      retryAfter: r.headers.get("retry-after"),
      body: (await r.json().catch(() => null)) as { error?: { type?: string; message?: string } },
    }),
    () => ({ status: -1, retryAfter: null, body: null }),
  );
async function until(cond: () => boolean, ms = 3000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return cond();
}

async function org(name: string) {
  const o = await createOrganization({ name });
  const { secret } = await createApiKey(o.organization.id, "test");
  return { id: o.organization.id, secret };
}
const A = await org("In-flight A");
const B = await org("In-flight B");
const inA = () => orgAdmissionState(A.id).inFlight;
const inB = () => orgAdmissionState(B.id).inFlight;

// ── § A · the excess is refused; the other org is not ─────────────────────────────
{
  setCap(3);
  closeGate();
  const held = Array.from({ length: 3 }, () => settle("/v1/__probe/slow", A.secret));
  ok("§A org A holds exactly the cap", await until(() => inA() === 3));
  const t0 = Date.now();
  const excess = await Promise.all(
    Array.from({ length: 3 }, () => settle("/v1/__probe/slow", A.secret)),
  );
  ok(
    `§A the excess is refused with 429 (got ${excess.map((r) => r.status)})`,
    excess.every((r) => r.status === 429),
  );
  ok("§A …promptly", Date.now() - t0 < 2000);
  ok(
    "§A …with Retry-After: 1",
    excess.every((r) => r.retryAfter === "1"),
  );
  ok(
    "§A …in the rate-limit envelope, naming the cap",
    excess.every(
      (r) =>
        r.body?.error?.type === "rate_limit_error" &&
        (r.body.error.message ?? "").includes("already has 3 requests in progress"),
    ),
  );
  ok("§A refusals hold no slot", inA() === 3);

  const t1 = Date.now();
  const bFast = await Promise.all(
    Array.from({ length: 3 }, () => settle("/v1/businesses", B.secret)),
  );
  ok(
    `§A org B is answered while A is at its cap (got ${bFast.map((r) => r.status)})`,
    bFast.every((r) => r.status === 200),
  );
  ok("§A …promptly", Date.now() - t1 < 2000);
  const bHeld = Array.from({ length: 3 }, () => settle("/v1/__probe/slow", B.secret));
  ok("§A org B gets its own full share", await until(() => inB() === 3));

  open();
  const done = await Promise.all([...held, ...bHeld]);
  ok(
    "§A held requests complete with 200",
    done.every((r) => r.status === 200),
  );
  ok("§A counts return to 0", await until(() => inA() === 0 && inB() === 0));
}

// ── § B · error path ──────────────────────────────────────────────────────────────
{
  setCap(1);
  const r = await settle("/v1/__probe/boom", A.secret);
  ok(`§B a throwing handler answers 500 (got ${r.status})`, r.status === 500);
  ok("§B …and releases its slot", await until(() => inA() === 0));
  ok("§B the next request is admitted", (await settle("/v1/businesses", A.secret)).status === 200);
}

// ── § C · client abort ────────────────────────────────────────────────────────────
{
  setCap(1);
  closeGate();
  const ac = new AbortController();
  const p = settle("/v1/__probe/slow", A.secret, ac.signal);
  ok("§C the slow request holds a slot", await until(() => inA() === 1));
  ac.abort();
  await p;
  ok("§C an abort releases the slot while the handler still runs", await until(() => inA() === 0));
  ok(
    "§C a new request is admitted after the abort",
    await (async () => {
      const q = settle("/v1/__probe/slow", A.secret);
      const held = await until(() => inA() === 1);
      open();
      return held && (await q).status === 200;
    })(),
  );
  ok("§C no double release: count is 0, not negative", await until(() => inA() === 0));
  ok("§C the org's entry is gone", orgAdmissionState().orgs === 0);
}

// ── § D · socket destroyed mid-handler (request timeout) ──────────────────────────
{
  setCap(1);
  closeGate();
  const r = await settle("/v1/__probe/drop", A.secret);
  ok("§D the client sees a dropped connection", r.status === -1);
  ok("§D the slot is released", await until(() => inA() === 0));
  open();
  await new Promise((res) => setTimeout(res, 50));
  ok("§D still 0 after the handler ends", inA() === 0);
}

// ── § E · not counted: dashboard key, usage ingest ────────────────────────────────
{
  setCap(1);
  const { secret: dash } = await createApiKey(A.id, "test", "dashboard");
  closeGate();
  const d = Array.from({ length: 3 }, () => settle("/v1/__probe/slow", dash));
  const i = Array.from({ length: 3 }, () => settle("/v1/__probe/ingest", A.secret));
  await new Promise((res) => setTimeout(res, 200));
  ok("§E the dashboard key and ingest route take no slot", inA() === 0);
  open();
  const all = await Promise.all([...d, ...i]);
  ok(
    `§E …and none is refused (got ${all.map((r) => r.status)})`,
    all.every((r) => r.status === 200),
  );
}

// ── § F · off ─────────────────────────────────────────────────────────────────────
{
  setCap(0);
  closeGate();
  const held = Array.from({ length: 10 }, () => settle("/v1/__probe/slow", A.secret));
  await new Promise((res) => setTimeout(res, 200));
  ok("§F setting 0 counts nothing", orgAdmissionState().orgs === 0);
  open();
  const done = await Promise.all(held);
  ok(
    `§F …and refuses nothing (got ${done.map((r) => r.status)})`,
    done.every((r) => r.status === 200),
  );
}

await app.close();
let pass = true;
for (const [n, c] of checks) {
  console.log(`  ${c ? "✓" : "✗"} ${n}`);
  if (!c) pass = false;
}
console.log("");
console.log(pass ? "✅ ORG IN-FLIGHT: PASS" : "❌ ORG IN-FLIGHT: FAIL");
await closeDb();
process.exit(pass ? 0 : 1);
