import { expect, test } from "@playwright/test";

// A click on the header logo from a scrolled homepage must land at the top of the page.
test("header logo returns a scrolled homepage to the top", async ({ page }) => {
  await page.goto("/");
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 800);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);

  await page.locator(".mk-site-header a[href='/']").first().click();
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBe(0);
});
