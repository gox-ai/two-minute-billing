/**
 * UPI QR intents (`upiQr`): a single-use QR from RazorPay's QR Codes API stands in for the
 * order. The QR id is the intent's id at the gateway, its payments are read from the QR, a
 * QR payment is captured by RazorPay at once, and `qr_code.credited` names the QR.
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { RazorpayProvider } from "@/providers/razorpay";

const SECRET = "test-webhook-secret";
type Call = { kind: string; method: string; path: string; body?: Record<string, unknown> };

/** A provider whose API answers by path, recording every call. */
function stubbed(answer: (c: Call) => { status: number; json: unknown }) {
  const calls: Call[] = [];
  const p = new RazorpayProvider({
    keyId: "rzp_test_unit",
    keySecret: "unit",
    apiBase: "https://api.invalid",
    webhookSecret: SECRET,
  });
  (p as unknown as { api: unknown }).api = async (
    kind: string,
    method: string,
    path: string,
    body?: Record<string, unknown>,
  ) => {
    const c = { kind, method, path, ...(body ? { body } : {}) };
    calls.push(c);
    return answer(c);
  };
  return { p, calls };
}

const INPUT = {
  purpose: "payment" as const,
  currency: "INR",
  amountMinor: 117_00n,
  customer: { providerKey: "razorpay" as const, providerCustomerId: "cust_unit" },
  idempotencyKey: "pi_create_pi_unit_a1",
  ownershipRef: "pi_unit",
  session: "on_session" as const,
  upiQr: true,
};

const QR = {
  id: "qr_unit",
  image_url: "https://rzp.io/rzp/unit",
  close_by: 1_800_000_000,
  status: "active",
};

describe("razorpay upiQr: createIntent", () => {
  it("creates a single-use, fixed-amount UPI QR and answers mode upi_qr", async () => {
    const { p, calls } = stubbed(() => ({ status: 200, json: QR }));
    const ref = await p.createIntent(INPUT);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/payments/qr_codes" });
    expect(calls[0]!.body).toMatchObject({
      type: "upi_qr",
      usage: "single_use",
      fixed_amount: true,
      payment_amount: 11700,
      customer_id: "cust_unit",
    });
    // Ours, like every object we create: the ownership tag rides on the QR's notes.
    expect(JSON.stringify(calls[0]!.body?.notes)).toContain("pi_unit");
    expect(ref.intentId).toBe("qr_unit");
    expect(ref.status).toBe("requires_action");
    expect(ref.authorization).toEqual({
      mode: "upi_qr",
      upiQr: { imageUrl: "https://rzp.io/rzp/unit", closesAt: 1_800_000_000 },
    });
  });

  it("closes no later than our intent's own expiry", async () => {
    const { p, calls } = stubbed(() => ({ status: 200, json: QR }));
    const expiresAt = new Date(Date.now() + 60_000);
    await p.createIntent({ ...INPUT, expiresAt });
    expect(calls[0]!.body?.close_by).toBe(Math.floor(expiresAt.getTime() / 1000));
  });

  it("is an order as before for a non-INR charge or a card", async () => {
    const order = { id: "order_unit", amount: 299, currency: "USD" };
    for (const input of [
      { ...INPUT, currency: "USD", amountMinor: 299n },
      { ...INPUT, methodTypes: ["card"] },
    ]) {
      const { p, calls } = stubbed(() => ({ status: 200, json: order }));
      const ref = await p.createIntent(input);
      expect(calls[0]!.path).toBe("/orders");
      expect(ref.authorization?.mode).toBe("checkout");
    }
  });

  it("falls back to an order when RazorPay refuses the QR, so the buyer can still pay", async () => {
    const order = { id: "order_unit", amount: 11700, currency: "INR" };
    const { p, calls } = stubbed(({ path }) =>
      path === "/payments/qr_codes"
        ? { status: 429, json: { error: { description: "Too many requests" } } }
        : { status: 200, json: order },
    );
    const ref = await p.createIntent(INPUT);
    expect(calls.map((c) => c.path)).toEqual(["/payments/qr_codes", "/orders"]);
    expect(ref.authorization?.mode).toBe("checkout");
  });
});

describe("razorpay upiQr: reading, consuming and closing", () => {
  const captured = {
    id: "pay_unit",
    status: "captured",
    captured: true,
    amount: 11700,
    currency: "INR",
    method: "upi",
  };

  it("fetchIntent reads the QR's payments: a captured one is consumed", async () => {
    const { p, calls } = stubbed(() => ({ status: 200, json: { items: [captured] } }));
    const f = await p.fetchIntent({ intentId: "qr_unit" });
    expect(calls[0]!.path).toBe("/payments/qr_codes/qr_unit/payments");
    expect(f.status).toBe("consumed");
    // The buyer's approval IS the capture: the engine books it rather than flagging it.
    expect(f.capturedOnConfirm).toBe(true);
    expect(f.providerChargeId).toBe("pay_unit");
    expect(f.amountMinor).toBe(11700n);
  });

  it("fetchIntent on an unpaid QR: nothing attempted yet", async () => {
    const { p } = stubbed(() => ({ status: 200, json: { items: [] } }));
    expect((await p.fetchIntent({ intentId: "qr_unit" })).status).toBe("inited");
  });

  // RazorPay's QR payments list lags `qr_code.credited` (a live payment: still empty after
  // 40 s), so the completion the webhook drives must read the payment the webhook named.
  const lagging = ({ path }: Call) =>
    path === "/payments/pay_unit"
      ? { status: 200, json: captured }
      : { status: 200, json: { items: [] } };

  it("fetchIntent reads the payment a webhook named while the QR list is still empty", async () => {
    const { p, calls } = stubbed(lagging);
    const f = await p.fetchIntent({ intentId: "qr_unit", chargeId: "pay_unit" });
    expect(f.status).toBe("consumed");
    expect(f.capturedOnConfirm).toBe(true);
    expect(f.providerChargeId).toBe("pay_unit");
    expect(calls.map((c) => c.path)).toEqual([
      "/payments/qr_codes/qr_unit/payments",
      "/payments/pay_unit",
    ]);
  });

  it("consumeIntent books the payment a webhook named while the QR list is still empty", async () => {
    const { p } = stubbed(lagging);
    const r = await p.consumeIntent({
      purpose: "payment",
      intentId: "qr_unit",
      amountMinor: 117_00n,
      currency: "INR",
      idempotencyKey: "pi_consume_unit",
      chargeId: "pay_unit",
    });
    expect(r.purpose === "payment" && r.charge.status).toBe("succeeded");
    expect(r.purpose === "payment" && r.charge.providerChargeId).toBe("pay_unit");
  });

  it("without a named payment an empty QR list is still not paid", async () => {
    const { p, calls } = stubbed(lagging);
    expect((await p.fetchIntent({ intentId: "qr_unit" })).status).toBe("inited");
    // Only a payment id: an order's list is never second-guessed.
    expect((await p.fetchIntent({ intentId: "qr_unit", chargeId: "order_x" })).status).toBe(
      "inited",
    );
    expect(calls.every((c) => c.path === "/payments/qr_codes/qr_unit/payments")).toBe(true);
  });

  it("consumeIntent reports RazorPay's capture and never captures or reads an order", async () => {
    const { p, calls } = stubbed(() => ({ status: 200, json: { items: [captured] } }));
    const r = await p.consumeIntent({
      purpose: "payment",
      intentId: "qr_unit",
      amountMinor: 117_00n,
      currency: "INR",
      idempotencyKey: "pi_consume_unit",
    } as Parameters<RazorpayProvider["consumeIntent"]>[0]);
    expect(r.purpose).toBe("payment");
    expect(r.purpose === "payment" && r.charge.status).toBe("succeeded");
    expect(r.purpose === "payment" && r.charge.providerChargeId).toBe("pay_unit");
    expect(calls.map((c) => c.path)).toEqual(["/payments/qr_codes/qr_unit/payments"]);
  });

  it("consumeIntent on an unpaid QR is pending, not a failure", async () => {
    const { p } = stubbed(() => ({ status: 200, json: { items: [] } }));
    const r = await p.consumeIntent({
      purpose: "payment",
      intentId: "qr_unit",
      idempotencyKey: "pi_consume_unit",
    } as Parameters<RazorpayProvider["consumeIntent"]>[0]);
    expect(r.purpose === "payment" && r.charge.status).toBe("pending");
  });
});

describe("razorpay upiQr: closeIntent", () => {
  it("closes a QR", async () => {
    const { p, calls } = stubbed(() => ({ status: 200, json: { status: "closed" } }));
    await p.closeIntent({ intentId: "qr_unit" });
    expect(calls).toEqual([
      { kind: "intent", method: "POST", path: "/payments/qr_codes/qr_unit/close" },
    ]);
  });

  it("accepts a QR that is already closed", async () => {
    const { p } = stubbed(() => ({
      status: 400,
      json: { error: { description: "QR code is already closed" } },
    }));
    await expect(p.closeIntent({ intentId: "qr_unit" })).resolves.toBeUndefined();
  });

  it("does nothing for an order: it holds nothing and has nothing to close", async () => {
    const { p, calls } = stubbed(() => ({ status: 200, json: {} }));
    await p.closeIntent({ intentId: "order_unit" });
    expect(calls).toHaveLength(0);
  });
});

describe("razorpay upiQr: qr_code.credited", () => {
  it("is a captured charge correlated on the QR", async () => {
    const { p } = stubbed(() => ({ status: 200, json: {} }));
    const body = JSON.stringify({
      entity: "event",
      event: "qr_code.credited",
      created_at: 1_786_681_800,
      payload: {
        payment: {
          entity: {
            id: "pay_unit",
            status: "captured",
            captured: true,
            amount: 11700,
            currency: "INR",
            method: "upi",
            order_id: null,
          },
        },
        qr_code: { entity: { id: "qr_unit", status: "closed", payment_amount: 11700 } },
      },
    });
    const [e] = await p.normalizeWebhook({
      payload: body,
      headers: {
        "x-razorpay-signature": createHmac("sha256", SECRET).update(body).digest("hex"),
        "x-razorpay-event-id": "evt_unit",
      },
    });
    expect(e?.type).toBe("charge.succeeded");
    expect(e?.providerIntentId).toBe("qr_unit");
    expect(e?.providerChargeId).toBe("pay_unit");
  });
});
