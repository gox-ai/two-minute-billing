import { describe, it, expect } from "vitest";
import {
  planFailureRearm,
  capRetryDaysForRail,
  networkRetryCap,
  NETWORK_RETRY_CAP,
} from "@/modules/subscriptions/dunning-schedule";
import { NETWORK_RETRY_CAP as DASHBOARD_CAP } from "../../dashboard/lib/dunning-caps";
import { describeRazorpayToken } from "@/providers/razorpay";

const base = {
  dunningStatus: null,
  currentNextAttemptAt: null,
  autoCollectOn: true,
  retriable: true,
  now: new Date("2026-01-10T00:00:00Z"),
  dueDate: new Date("2026-01-01T00:00:00Z"),
  retryDays: [1, 2, 3, 4, 5, 6, 7, 8],
};

describe("NPCI presentation cap", () => {
  it("caps UPI and e-NACH at three retries, leaves others alone", () => {
    // The two rails DIFFER, and the internal reference doc that claimed "3 on both"
    // was wrong about NACH — verified 2026-08-18. UPI: 1 execution + 3 retries (NPCI,
    // Aug 2025, enforced by rejection). NACH: 1 presentation + 2 re-presentations
    // (NPCI/NACH/OC No.010/2023-24, enforced by a return-rate penalty).
    expect(networkRetryCap("upi")).toBe(3);
    expect(networkRetryCap("emandate")).toBe(2);
    expect(networkRetryCap("nach")).toBe(2);
    // An India card mandate: two new notice cycles per invoice; a known-foreign issuer none.
    expect(networkRetryCap("card")).toBe(2);
    expect(networkRetryCap("card", "US")).toBeNull();
    expect(networkRetryCap("enach")).toBe(2);
    expect(networkRetryCap(null)).toBeNull();
    expect(capRetryDaysForRail([1, 2, 3, 4, 5, 6, 7, 8], "upi")).toEqual([1, 2, 3]);
    expect(capRetryDaysForRail([1, 2, 3, 4, 5, 6, 7, 8], "emandate")).toEqual([1, 2]);
    expect(capRetryDaysForRail([1, 2, 3, 4, 5, 6, 7, 8], "card")).toEqual([1, 2]);
    expect(capRetryDaysForRail([1, 2, 3, 4, 5, 6, 7, 8], "card", "GB")).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(capRetryDaysForRail([1, 2], "upi")).toEqual([1, 2]);
  });

  it("a card known to be foreign is uncapped; unknown and Indian stay capped", () => {
    expect(networkRetryCap("card", null, false)).toBeNull();
    expect(networkRetryCap("card", null, null)).toBe(2);
    expect(networkRetryCap("card", null, true)).toBe(2);
    expect(networkRetryCap("card", "IN", false)).toBeNull();
    // The flag is about cards only: a UPI mandate keeps its NPCI cap.
    expect(networkRetryCap("upi", null, false)).toBe(3);
    expect(capRetryDaysForRail([1, 2, 3, 4, 5], "card", null, false)).toEqual([1, 2, 3, 4, 5]);
    expect(capRetryDaysForRail([1, 2, 3, 4, 5], "card", null, null)).toEqual([1, 2]);
  });

  it("a UPI mandate exhausts after the third retry even with eight configured", () => {
    // attempt 4 = the 4th retry slot → past the cap → nothing left to schedule.
    const atCap = planFailureRearm({ ...base, newAttemptCount: 3, mandateRail: "upi" });
    const past = planFailureRearm({ ...base, newAttemptCount: 4, mandateRail: "upi" });
    expect(atCap.action).toBe("retry");
    expect(past.action).toBe("exhausted");
  });

  it("an e-NACH mandate exhausts one retry EARLIER than UPI", () => {
    expect(planFailureRearm({ ...base, newAttemptCount: 2, mandateRail: "emandate" }).action).toBe(
      "retry",
    );
    expect(planFailureRearm({ ...base, newAttemptCount: 3, mandateRail: "emandate" }).action).toBe(
      "exhausted",
    );
    // …and the same attempt is still live on UPI, which is the whole point of per-rail.
    expect(planFailureRearm({ ...base, newAttemptCount: 3, mandateRail: "upi" }).action).toBe(
      "retry",
    );
  });

  it("an India card mandate gets two new notice cycles; a foreign one keeps every retry", () => {
    expect(planFailureRearm({ ...base, newAttemptCount: 2, mandateRail: "card" }).action).toBe(
      "retry",
    );
    expect(planFailureRearm({ ...base, newAttemptCount: 3, mandateRail: "card" }).action).toBe(
      "exhausted",
    );
    expect(
      planFailureRearm({ ...base, newAttemptCount: 4, mandateRail: "card", issuerCountry: "US" })
        .action,
    ).toBe("retry");
  });

  it("no rail = uncapped, i.e. unchanged behaviour", () => {
    expect(planFailureRearm({ ...base, newAttemptCount: 4 }).action).toBe("retry");
  });

  it("the dashboard mirrors the engine cap", () => {
    // The dashboard cannot import engine modules, so its copy is maintained by hand.
    // A settings screen quoting a cap the engine does not enforce is worse than one
    // that says nothing, so the two are pinned together here.
    expect(DASHBOARD_CAP).toEqual(NETWORK_RETRY_CAP);
  });
});

describe("RazorPay card origin", () => {
  const card = (c: Record<string, unknown>) =>
    describeRazorpayToken({ id: "token_XXXXXXXXXXXX01", method: "card", card: c } as never);

  it("an issuing-bank code means an Indian card", () => {
    expect(card({ network: "Visa", issuer: "HDFC", international: false }).issuedInIndia).toBe(
      true,
    );
  });
  it("no issuing-bank code means a foreign card", () => {
    expect(card({ network: "MasterCard", international: true }).issuedInIndia).toBe(false);
  });
  it("a token without card details says nothing", () => {
    expect(card({ network: "MasterCard" }).issuedInIndia).toBeUndefined();
  });
});
