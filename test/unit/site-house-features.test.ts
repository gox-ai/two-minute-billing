/**
 * Rule 156, one data-driven guard: every built marketing page keeps its house features and its
 * FAQPage markup. Reads the production build (docs-site/.output/public, or SITE_BUILD_DIR) and
 * skips when there is none. A page that loses a feature fails by name.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const candidates = [process.env.SITE_BUILD_DIR, join(root, "docs-site/.output/public")].filter(
  (d): d is string => !!d,
);
const build = candidates.find((d) => existsSync(join(d, "index.html")));

// Pages that are not marketing pages, or are redirects.
const SKIP_DIRS = /^(help|blog|raw|brand|customers|logos|fonts|illustrations|_|\.|__)/;
const LEGAL = new Set(["terms", "privacy", "sub-processors", "changelog", "contact"]);

function pages(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (dir === base && SKIP_DIRS.test(name)) continue;
    out.push(...pages(p, base));
  }
  if (existsSync(join(dir, "index.html"))) out.push(dir);
  return out;
}

function faqPage(html: string): { questions: number } | undefined {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/gs)) {
    const d = JSON.parse(m[1]!);
    for (const n of d["@graph"] ?? [d]) {
      const types = [n["@type"]].flat();
      if (types.includes("FAQPage")) return { questions: (n.mainEntity ?? []).length };
    }
  }
  return undefined;
}

describe.skipIf(!build)("house features and FAQPage on every built marketing page", () => {
  const list = build
    ? pages(build)
        .map((d) => ({
          path: "/" + relative(build, d),
          html: readFileSync(join(d, "index.html"), "utf8"),
        }))
        .filter((p) => !/http-equiv="refresh"/.test(p.html))
    : [];

  it("finds the marketing pages", () => {
    expect(list.length).toBeGreaterThan(20);
  });

  for (const p of list) {
    const legal = LEGAL.has(p.path.slice(1));
    const home = p.path === "/";
    it(`${p.path} keeps its house features`, () => {
      // Every page: the shared frame and the footer call row.
      expect(p.html, "footer call row").toContain("mk-foot-call");
      // Breadcrumbs on every page but the home page; the home page carries the byline.
      if (home) expect(p.html, "byline").toContain('class="mk-byline"');
      else expect(p.html, "breadcrumbs").toContain('class="mk-crumbs"');
      if (legal) return;
      expect(p.html, "sticky call bar").toContain('class="sticky-cta');
      expect(p.html, "call dialog").toContain("call-dialog");
      expect(p.html, "exit offer").toContain("exit-offer");
      expect(p.html, "FAQ box").toContain("mk-faqbox");
    });

    it(`${p.path} FAQPage JSON-LD equals the FAQ box`, () => {
      const faq = faqPage(p.html);
      if (legal) return;
      expect(faq, "FAQPage JSON-LD").toBeDefined();
      const shown = (p.html.match(/<li[^>]*>\s*<details/g) ?? []).length;
      expect(shown, "questions in the FAQ box").toBeGreaterThan(0);
      expect(faq!.questions, "FAQPage questions match the FAQ box").toBe(shown);
    });
  }
});
