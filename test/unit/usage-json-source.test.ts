import { describe, expect, it } from "vitest";
import {
  ExponentTooLargeError,
  expandExponent,
  JsonNumber,
  parseJsonExact,
  propertiesJson,
} from "@/modules/metering/json-source";
import { pgTextArray, uuidFloor, uuidMs } from "@/modules/metering/usage-sql";

describe("usage JSON numbers from source text", () => {
  it("keeps every digit a float would round", () => {
    const v = parseJsonExact('{"t":1234567890.123456789012}') as { t: JsonNumber };
    expect(v.t).toBeInstanceOf(JsonNumber);
    expect(v.t.text).toBe("1234567890.123456789012");
    expect(JSON.stringify(v)).toBe('{"t":1234567890.123456789012}');
  });

  it("expands an exponent exactly", () => {
    expect(expandExponent("1e3")).toBe("1000");
    expect(expandExponent("1.5e-3")).toBe("0.0015");
    expect(expandExponent("-2E+2")).toBe("-200");
    expect(expandExponent("1.23e1")).toBe("12.3");
    expect(expandExponent("1E-13")).toBe("0.0000000000001");
    expect(expandExponent("12.50")).toBe("12.50");
    expect(expandExponent("1e64")).toBe(`1${"0".repeat(64)}`);
    expect(expandExponent("1e-064")).toBe(`0.${"0".repeat(63)}1`);
  });

  it("refuses an exponent past the cap instead of writing it out (pre-auth memory)", () => {
    for (const n of ["1e65", "1e-65", "1e100000000", `1e${"9".repeat(400)}`])
      expect(() => expandExponent(n)).toThrow(ExponentTooLargeError);
    expect(() => parseJsonExact('{"a":[1e100000000]}')).toThrow(ExponentTooLargeError);
  });

  it("writes properties back with numbers as received", () => {
    const p = parseJsonExact('{"a":0.10,"b":"x","c":true}') as Record<string, unknown>;
    expect(propertiesJson(p)).toBe('{"a":0.10,"b":"x","c":true}');
  });
});

describe("usage SQL helpers", () => {
  it("uuidFloor orders below every uuid_v7 of that millisecond", () => {
    const ms = 1_762_000_000_123;
    const floor = uuidFloor(ms);
    expect(uuidMs(floor)).toBe(ms);
    expect(floor < uuidFloor(ms + 1)).toBe(true);
  });

  it("pgTextArray quotes, escapes and keeps NULL", () => {
    expect(pgTextArray(['a"b', "c\\d", null, "e,f"])).toBe('{"a\\"b","c\\\\d",NULL,"e,f"}');
  });
});
