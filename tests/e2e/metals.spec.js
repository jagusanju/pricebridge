// Gold and silver pages, and the static product pages that search engines and share previews use.
const { test, expect, rupees } = require("./helpers");

for (const metal of ["gold", "silver"]) {
  test.describe(`${metal} page`, () => {
    test(`rates table and calculator render @mobile`, async ({ page }) => {
      await page.goto(`/${metal}.html`);
      await expect(page.locator("#ratesTable tbody tr").first()).toBeVisible();
      // countries that only use the international price share one "Rest of world" row
      const world = page.locator("#ratesTable tr.row-world");
      await expect(world).toHaveCount(1);
      expect(await world.locator(".world-flags span").count()).toBeGreaterThanOrEqual(15);
      expect(await page.locator("#ratesTable tbody tr").count()).toBeLessThanOrEqual(6);
      await expect(page.locator("#results")).toContainText("Buy in India");
      // top 5 countries shown, the rest behind "Show all"
      await expect(page.locator("#results > .gres:not(.gres--india)")).toHaveCount(5);
      const more = page.locator("#results .gres-more");
      await expect(more.locator("> summary")).toContainText("Show all");
      await more.locator("> summary").click();
      expect(await page.locator("#results .gres:not(.gres--india)").count()).toBeGreaterThan(5);
      await expect(page.locator("#customsBox")).toContainText("customs");
    });

    test(`India cost scales with weight`, async ({ page }) => {
      await page.goto(`/${metal}.html`);
      const india = () => page.locator("#results .gres--india .gres__v").textContent().then(rupees);
      if (await page.locator("#making").isVisible()) await page.fill("#making", "0");   // jewellery only
      await page.fill("#grams", "10");
      await expect.poll(india).toBeGreaterThan(0);
      const ten = await india();
      await page.fill("#grams", "20");
      await expect.poll(india).toBeGreaterThan(ten);
      const twenty = await india();
      expect(Math.abs(twenty - 2 * ten)).toBeLessThanOrEqual(2);   // rounding only
    });

    test(`empty weight shows a prompt instead of errors`, async ({ page }) => {
      await page.goto(`/${metal}.html`);
      await page.fill("#grams", "");
      await expect(page.locator("#results")).toContainText("Enter a weight");
    });
  });
}

test.describe("static product pages", () => {
  test("a product page lists prices and links to the full comparison @mobile", async ({ page }) => {
    await page.goto("/p/iphone-17/");
    await expect(page.locator("h1")).toContainText("iPhone 17");
    await expect(page.locator("table tr")).not.toHaveCount(0);
    await expect(page.locator("table")).toContainText("India");
    await page.click("a.btn");
    await expect(page.locator("#detailDialog")).toBeVisible();
  });

  test("gold and silver summary pages load", async ({ page }) => {
    for (const m of ["gold", "silver"]) {
      await page.goto(`/p/${m}/`);
      await expect(page.locator("table")).toBeVisible();
    }
  });

  test("every product page responds", async ({ page, request }) => {
    await page.goto("/");
    const ids = await page.evaluate(() => window.PRICES.products.map((p) => p.id));
    for (const id of ids) {
      const r = await request.get(`/p/${id}/`);
      expect(r.status(), id).toBe(200);
      expect(await r.text(), id).toContain("Content-Security-Policy");
    }
  });
});
