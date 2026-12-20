import { expect, test } from "@playwright/test";

// The "+" link-preview marker stays glued to the link's last word: it never starts a line alone.
// A word joiner alone does not hold it (measured: 62 of 724 widths broke), the no-wrap slot does.
test("the + marker never wraps away from its link", async ({ page }) => {
  await page.goto("/pricing");
  for (let width = 320; width <= 480; width += 8) {
    await page.setViewportSize({ width, height: 900 });
    const loose = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>(".mk-link-plus")].filter((plus) => {
          const link =
            plus.closest(".mk-lk-card-slot")?.previousElementSibling ?? plus.previousElementSibling;
          if (!link || plus.offsetParent === null) return false;
          const rects = link.getClientRects();
          const last = rects[rects.length - 1];
          return !last || Math.abs(plus.getBoundingClientRect().top - last.top) > 8;
        }).length,
    );
    expect(loose, `width ${width}`).toBe(0);
  }
});
