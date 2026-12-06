import { describe, expect, it } from "vitest";
import vm from "node:vm";
import { EMBED_SCRIPT } from "@/modules/embedding/embed-script";
import { checkEmbedSize } from "@/modules/embedding/service";

/** Runs the loader against a recording DOM stub and returns the --w/--h of the panel it builds. */
function panelVars(kind: "checkout" | "portal", url: string, opts: object = {}) {
  const made: Record<string, string>[] = [];
  const el = (): Record<string, unknown> => {
    const vars: Record<string, string> = {};
    made.push(vars);
    return {
      style: { setProperty: (k: string, v: string) => (vars[k] = v) },
      classList: { add() {} },
      setAttribute() {},
      appendChild() {},
      attachShadow: () => el(),
      remove() {},
    };
  };
  const win: Record<string, unknown> = {
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame() {},
    visualViewport: null,
  };
  const ctx = {
    window: win,
    requestAnimationFrame() {},
    URL,
    setTimeout: () => 0,
    clearTimeout() {},
    document: {
      createElement: el,
      body: { appendChild() {} },
      documentElement: { style: {} },
      addEventListener() {},
      removeEventListener() {},
    },
  };
  Object.assign(win, ctx);
  vm.runInNewContext(EMBED_SCRIPT, ctx);
  const tmb = win.TMB as Record<string, { open: (o: object) => unknown }>;
  tmb[kind]!.open({ url, ...opts });
  const sized = made.find((v) => v["--w"]);
  return sized ? { w: sized["--w"], h: sized["--h"] } : null;
}

const U = "https://pay.example.com/checkout/s/cstk_x";

describe("embed loader pop-over size", () => {
  it("uses today's size when the link carries none", () => {
    expect(panelVars("checkout", U)).toEqual({ w: "480px", h: "760px" });
    expect(panelVars("portal", U)).toEqual({ w: "720px", h: "860px" });
  });
  it("reads the size from the link", () => {
    expect(panelVars("checkout", `${U}?embed_w=640&embed_h=860`)).toEqual({
      w: "640px",
      h: "860px",
    });
  });
  it("clamps to the bounds", () => {
    expect(panelVars("checkout", `${U}?embed_w=99999&embed_h=10`)).toEqual({
      w: "1600px",
      h: "480px",
    });
    expect(panelVars("checkout", `${U}?embed_w=5`)).toEqual({ w: "360px", h: "760px" });
  });
  it("ignores anything that is not a whole number", () => {
    for (const bad of ["abc", "640.5", "-640", "6e2", "", "640px", "0x280", "640;x"])
      expect(panelVars("checkout", `${U}?embed_w=${encodeURIComponent(bad)}`)).toEqual({
        w: "480px",
        h: "760px",
      });
  });
  it("lets the call's maxWidth and maxHeight win over the link", () => {
    expect(panelVars("portal", `${U}?embed_w=640`, { maxWidth: 900, maxHeight: 700 })).toEqual({
      w: "900px",
      h: "700px",
    });
    expect(panelVars("portal", `${U}?embed_w=640`, { maxWidth: "wide" })).toEqual({
      w: "640px",
      h: "860px",
    });
  });
});

describe("checkEmbedSize", () => {
  it("accepts whole numbers in range", () => {
    expect(checkEmbedSize("checkout_max_width", 360)).toEqual({ value: 360 });
    expect(checkEmbedSize("portal_max_height", 1400)).toEqual({ value: 1400 });
  });
  it("rejects out of range and fractions, naming the field and range", () => {
    expect(checkEmbedSize("checkout_max_width", 359)).toMatchObject({
      error: expect.stringContaining("360 to 1600"),
    });
    expect(checkEmbedSize("portal_max_height", 1401)).toMatchObject({
      error: expect.stringContaining("480 to 1400"),
    });
    expect(checkEmbedSize("portal_max_width", 700.5)).toHaveProperty("error");
  });
});
