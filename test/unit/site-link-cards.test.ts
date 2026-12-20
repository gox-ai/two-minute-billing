import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { linkPreview } from "../../docs-site/app/utils/link-previews";

const read = (p: string) =>
  readFileSync(new URL(`../../docs-site/app/${p}`, import.meta.url), "utf8");

describe("site link cards: the '+' beside an in-text link", () => {
  const link = read("components/marketing/MkLink.vue");
  const card = read("components/marketing/MkLinkCard.vue");

  it("MkLink draws the mk-link-plus button for a link that has a preview", () => {
    expect(link).toContain('class="mk-link-plus"');
    expect(link).toMatch(/v-if="preview"/);
    expect(link).toContain("linkPreview(props.to)");
  });

  it("MkLink can drop the '+' where the text must stay word for word", () => {
    expect(link).toMatch(/preview\?: boolean/);
    expect(link).toMatch(/\{ preview: true \}/);
  });

  it("MkLinkCard opens the previewed page and closes on Escape or an outside click", () => {
    expect(card).toContain('class="mk-lk-open"');
    expect(card).toContain(':to="p.path"');
    expect(card).toContain('e.key !== "Escape"');
    expect(card).toContain('addEventListener("click", onDoc)');
  });

  it("an internal page has a preview and an unknown path has none", () => {
    const p = linkPreview("/pricing");
    expect(p?.path).toBe("/pricing");
    expect(p?.title).toBeTruthy();
    expect(linkPreview("/no-such-page")).toBeUndefined();
  });
});
