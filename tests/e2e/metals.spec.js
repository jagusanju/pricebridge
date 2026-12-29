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
      // top 4 countries shown, the rest behind "Show more"
      await expect(page.locator("#results > .gres:not(.gres--india)")).toHaveCount(4);
      const more = page.locator("#results .gres-more");
      await expect(more.locator("> summary")).toContainText("more countries");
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

    test(`has illustrations that fit a phone and follow the theme @mobile`, async ({ page }) => {
      await page.goto(`/${metal}.html`);
      const ids = metal === "gold" ? ["#figKarat", "#figBill", "#figStay"] : ["#figPurity", "#figTax", "#figStay"];
      for (const id of ids) {
        const fig = page.locator(id);
        await fig.scrollIntoViewIfNeeded();
        await expect(fig).toBeVisible();
        const box = await fig.boundingBox();
        expect(box.width).toBeGreaterThan(150);
        expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
      }
      // ring labels are plain filled text, not outlined by the site's icon stroke
      expect(await page.locator(".mx-ring__k").first().evaluate((el) => getComputedStyle(el).stroke)).toBe("none");
      // drawn with the page colours, so they switch with dark/light mode
      const track = () => page.locator(".mx-ring").first().evaluate((el) => getComputedStyle(el).stroke);
      const before = await track();
      await page.click("#themeToggle");
      await expect.poll(track).not.toBe(before);
    });
  });
}

test.describe("metal illustrations match the site's rules", () => {
  test("gold: the customs and jewellery-bill figures use the calculator's numbers", async ({ page }) => {
    await page.goto("/gold.html");
    const R = await page.evaluate(() => window.PRICE_DATA.gold);
    const stay = page.locator("#figStay .mx-stay__rate");
    await expect(stay.nth(0)).toHaveText(`~${R.otherRate}%`);
    await expect(stay.nth(1)).toHaveText(`~${R.eligibleRate}%`);
    await expect(stay.nth(2)).toHaveText(`${R.jewelFreeGrams.woman} g / ${R.jewelFreeGrams.other} g free`);
    await expect(page.locator("#figStay")).toContainText(`${R.eligibleMaxGrams / 1000} kg`);
    // the bill: ₹100 of gold + default making + GST on each part
    const making = R.defaultMaking, gst = R.gstGold + (making * R.gstMaking) / 100;
    const bill = page.locator("#figBill");
    await expect(bill).toContainText(`Making charges (${making}%) ₹${making}`);
    await expect(bill).toContainText(`GST (${R.gstGold}% on gold + ${R.gstMaking}% on making) ₹${gst.toFixed(2)}`);
    await expect(bill).toContainText(`You pay ₹${(100 + making + gst).toFixed(2)}`);
  });

  test("silver: the tax chart lists every country with its tax on bars", async ({ page }) => {
    await page.goto("/silver.html");
    const { silver, customs } = await page.evaluate(() => window.PRICE_DATA);
    const rows = await page.locator("#figTax .fx-bar[data-cc]").evaluateAll((els) =>
      els.map((el) => ({ cc: el.dataset.cc.split(" "), pct: +el.dataset.pct, val: el.querySelector(".fx-bar__val").textContent })));
    const seen = [];
    for (const r of rows) {
      expect(r.val).toBe(`${r.pct}%`);
      for (const cc of r.cc) {
        seen.push(cc);
        expect(cc === "in" ? silver.gst : silver.tax[cc].bar, cc).toBe(r.pct);
      }
    }
    expect(seen.sort()).toEqual(["in", ...Object.keys(silver.tax)].sort());   // every country, once
    const stay = page.locator("#figStay .mx-stay__rate");
    await expect(stay.nth(0)).toHaveText(`~${silver.otherRate}%`);
    await expect(stay.nth(1)).toHaveText(`~${silver.eligibleRate}%`);
    await expect(stay.nth(2)).toHaveText(`₹${customs.allowanceInr.toLocaleString("en-IN")} free`);
    await expect(page.locator("#figStay")).toContainText(`${silver.eligibleMaxGrams / 1000} kg`);
  });
});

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

test.describe("trip guides and one-country pages", () => {
  test("the menu leads to a trip guide, and on to a product's one-country page @mobile", async ({ page }) => {
    await page.goto("/");
    await page.locator(".section-tabs a[href='trip/']").click();
    await expect(page.locator("h1")).toContainText("country by country");
    await page.locator("a[href='/trip/dubai/']").first().click();
    await expect(page.locator("h1")).toHaveText("Going to Dubai? What's cheaper than in India");
    await expect(page.locator(".verdict")).toContainText("products compared");
    const first = page.locator(".scroll table a").first();
    await expect(first).toHaveAttribute("href", /^\/p\/[a-z0-9-]+\/dubai\/$/);
    await first.click();
    await expect(page.locator("h1")).toContainText("price in Dubai vs India");
    await expect(page.locator(".verdict.yes")).toContainText("saves about");    // listed as worth buying, so it says yes
    await expect(page.locator("tr.total")).toContainText("₹");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(wide).toBe(false);                                                  // nothing spills sideways on a phone
  });

  test("the footer leads to a cheapest-country guide with every size and country @mobile", async ({ page }) => {
    await page.goto("/");
    await page.locator("footer a[href='cheapest/']").click();
    await page.locator("main a[href='/cheapest/iphone/']").click();
    await expect(page.locator("h1")).toHaveText("Which country is cheapest to buy an iPhone?");
    await expect(page.locator(".verdict")).toContainText("₹");
    const [sizes, countries] = [page.locator(".scroll table").nth(0), page.locator(".scroll table").nth(1)];
    for (const [table, label] of [[sizes, /more sizes/], [countries, /more countries/]]) {
      const before = await table.locator("tr:visible").count();
      await page.locator("button.more", { hasText: label }).click();           // the button after a side-scrolling table
      expect(await table.locator("tr:visible").count()).toBeGreaterThan(before);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(wide).toBe(false);
  });

  test("every cheapest-country guide shows what you pay on a phone without scrolling sideways", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    for (const slug of ["ps5", "iphone", "samsung-galaxy-z-fold", "dyson"]) {
      await page.goto(`/cheapest/${slug}/`);
      const cut = await page.evaluate(() => [...document.querySelectorAll(".scroll")].map((box) => {
        const th = [...box.querySelectorAll("th")].find((t) => t.textContent === "You pay");
        return Math.max(0, Math.round(th.getBoundingClientRect().right - box.getBoundingClientRect().right));
      }));
      expect(cut, slug).toEqual([0, 0]);
    }
  });

  test("a product page links to its one-country pages", async ({ page }) => {
    await page.goto("/p/iphone-17/");
    await page.locator("a[href='/p/iphone-17/usa/']").click();
    await expect(page.locator("h1")).toContainText("iPhone 17 price in USA vs India");
    await expect(page.locator("a[href='/trip/usa/']")).toBeVisible();
  });
});

