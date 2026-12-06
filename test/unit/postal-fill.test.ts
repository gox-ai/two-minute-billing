import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { primeGeoReference } from "@/platform/geo";

vi.mock("@/platform/postal-lookup", () => ({
  lookupPostal: async (country: string, postal: string) => {
    if (country === "IN" && postal === "600001")
      return { stateCode: "TN", stateName: "Tamil Nadu", cities: ["Chennai"] };
    if (country === "IN" && postal === "600002")
      return { stateCode: "TN", stateName: "Tamil Nadu", cities: ["Alpha", "Beta"] };
    return null;
  },
}));

import { fillAddressFromPostal, fillBodyAddressFromPostal } from "@/modules/customers/postal-fill";

beforeAll(() => {
  primeGeoReference(
    JSON.parse(readFileSync(resolve(process.cwd(), "db/seed-data/geo.json"), "utf8")),
  );
});

describe("fillAddressFromPostal", () => {
  it("fills an empty city and state", async () => {
    expect(await fillAddressFromPostal({ postalCode: "600001", country: "IN" })).toMatchObject({
      city: "Chennai",
      stateCode: "TN",
      state: "Tamil Nadu",
    });
  });
  it("never overwrites a set value", async () => {
    const out = await fillAddressFromPostal({
      postalCode: "600001",
      country: "IN",
      city: "Elsewhere",
      stateCode: "KA",
    });
    expect(out).toMatchObject({ city: "Elsewhere", stateCode: "KA" });
  });
  it("leaves the city empty when several places match", async () => {
    const out = await fillAddressFromPostal<{
      postalCode?: string;
      country?: string;
      city?: string;
      stateCode?: string;
    }>({ postalCode: "600002", country: "IN" });
    expect(out?.city).toBeUndefined();
    expect(out?.stateCode).toBe("TN");
  });
  it("does nothing without a postal code, a country or a match", async () => {
    expect(await fillAddressFromPostal({ country: "IN" })).toEqual({ country: "IN" });
    expect(await fillAddressFromPostal({ postalCode: "1" })).toEqual({ postalCode: "1" });
    expect(await fillAddressFromPostal({ postalCode: "999999", country: "IN" })).toEqual({
      postalCode: "999999",
      country: "IN",
    });
    expect(await fillAddressFromPostal(null)).toBeNull();
  });
});

describe("filled from the postal code (override)", () => {
  it("the lookup's state replaces a sent one, so tax follows the code", async () => {
    const sent = { postalCode: "600001", country: "IN", state: "Kerala", stateCode: "KL" };
    expect(await fillAddressFromPostal(sent)).toMatchObject({ stateCode: "KL", state: "Kerala" });
    expect(await fillAddressFromPostal(sent, ["state"])).toMatchObject({
      stateCode: "TN",
      state: "Tamil Nadu",
    });
  });

  it("a miss keeps what was sent", async () => {
    const sent = { postalCode: "999999", country: "IN", stateCode: "KL", city: "Kochi" };
    expect(await fillAddressFromPostal(sent, ["state", "city"])).toEqual(sent);
  });

  it("several places leave the city as sent", async () => {
    const sent = { postalCode: "600002", country: "IN", city: "Gamma" };
    expect(await fillAddressFromPostal(sent, ["city"])).toMatchObject({ city: "Gamma" });
  });

  it("fills a snake_case body address for the checkout and portal routes", async () => {
    expect(
      await fillBodyAddressFromPostal({ postal_code: "600001", country: "IN" }, [
        "billing.city",
        "billing.state_code",
      ]),
    ).toEqual({
      postal_code: "600001",
      country: "IN",
      city: "Chennai",
      state: "Tamil Nadu",
      state_code: "TN",
    });
    expect(
      await fillBodyAddressFromPostal({ postal_code: "999999", country: "IN" }, [
        "billing.state_code",
      ]),
    ).toEqual({ postal_code: "999999", country: "IN" });
  });
});
