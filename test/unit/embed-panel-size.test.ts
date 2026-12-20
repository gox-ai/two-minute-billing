import { describe, expect, it } from "vitest";
import vm from "node:vm";
import { EMBED_SCRIPT } from "@/modules/embedding/embed-script";
import { checkEmbedSize } from "@/modules/embedding/service";

/** Runs the loader against a recording DOM stub and returns the --w/--h of the panel it builds. */
function panelVars(
  kind: "checkout" | "portal",
  url: string,
  opts: object = {},
  /** Messages the frame posts after the panel opens; `from` overrides their origin. */
  posts: (Record<string, unknown> & { from?: string })[] = [],
) {
  const made: Record<string, string>[] = [];
  const listener: { onMessage?: (e: object) => void } = {};
  const el = (): Record<string, unknown> => {
    const vars: Record<string, string> = {};
    made.push(vars);
    return {
      style: {
        setProperty: (k: string, v: string) => (vars[k] = v),
        removeProperty: (k: string) => delete vars[k],
      },
      classList: { add() {} },
      setAttribute() {},
      appendChild() {},
      attachShadow: () => el(),
      remove() {},
      focus() {},
      parentNode: { appendChild() {} },
    };
  };
  const win: Record<string, unknown> = {
    addEventListener(type: string, fn: (e: object) => void) {
      if (type === "message") listener.onMessage = fn;
    },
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
  const origin = new URL(url).origin;
  for (const { from, ...data } of posts)
    listener.onMessage?.({ source: undefined, origin: from ?? origin, data });
  const sized = made.find((v) => v["--w"]);
  return sized
    ? { w: sized["--w"], h: sized["--h"], ...(sized["--fit"] ? { fit: sized["--fit"] } : {}) }
    : null;
}

const frame = (type: string, detail?: object) => ({ source: "tmb-embed", type, detail });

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

// A short page must not sit in a tall empty panel; a long one still stops at the maximum.
describe("embed loader pop-over height follows the page", () => {
  it("takes the height the page reports", () => {
    expect(panelVars("portal", U, {}, [frame("resize", { height: 612.4 })])).toEqual({
      w: "720px",
      h: "860px",
      fit: "613px",
    });
  });
  it("keeps the latest report, so the panel grows and shrinks with the page", () => {
    const posts = [frame("resize", { height: 500 }), frame("resize", { height: 700 })];
    expect(panelVars("checkout", U, {}, posts)?.fit).toBe("700px");
  });
  it("ignores a report with no usable height", () => {
    for (const detail of [undefined, { height: 0 }, { height: "640" }])
      expect(panelVars("portal", U, {}, [frame("resize", detail)])?.fit).toBeUndefined();
  });
  it("ignores a report from another origin", () => {
    const post = { ...frame("resize", { height: 400 }), from: "https://other.example" };
    expect(panelVars("portal", U, {}, [post])?.fit).toBeUndefined();
  });
  it("gives the full panel back to the new-tab notice", () => {
    const posts = [
      frame("resize", { height: 400 }),
      { source: "tmb-embed", type: "error", code: "cookies_blocked" },
    ];
    expect(panelVars("portal", U, {}, posts)?.fit).toBeUndefined();
  });
});
