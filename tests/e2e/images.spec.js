// Product photos: off-centre store photos are re-centred, and photos from hosts that don't allow
// measuring (no CORS) still show normally.
const { test, expect, openHome, png } = require("./helpers");

// Give the first product a photo served by a test host (outside requests are otherwise blocked).
async function withPhoto(page, url, cors) {
  let id;
  await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const text = await res.text();
    const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
    for (const p of data.products) delete p.image;
    const p = data.products.find((x) => !x.notInIndia);
    p.image = url; id = p.id;
    await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
  });
  await page.route(url, (route) => {
    // A host without CORS: the browser's CORS request fails (Playwright would otherwise add CORS
    // headers to a faked response), and only the plain image request succeeds.
    if (!cors && route.request().headers()["origin"]) return route.abort("accessdenied");
    return route.fulfill({ status: 200, contentType: "image/png", body: png(400, 200, [20, 120, 100, 190]),   // product low and left
      headers: cors ? { "Access-Control-Allow-Origin": "*" } : {} });
  });
  return () => id;
}

test.describe("product photos", () => {
  test("an off-centre photo is re-centred in its frame @mobile", async ({ page }) => {
    const id = await withPhoto(page, "https://img.example.com/offcentre.png", true);
    await openHome(page);
    const img = page.locator(`#grid .card[data-id="${id()}"] .media img`);
    await page.locator(`#grid .card[data-id="${id()}"]`).scrollIntoViewIfNeeded();   // photos load lazily (scroll the card: scrolling the over-wide photo would scroll its clipped frame)
    await expect(img).toHaveClass(/is-framed/);
    // where the dark product ends up, relative to the frame (0..1)
    const pos = await img.evaluate((el) => {
      const box = el.parentElement.getBoundingClientRect(), r = el.getBoundingClientRect();
      const sx = r.width / el.naturalWidth, sy = r.height / el.naturalHeight;
      return { cx: (r.left + (20 + 100) / 2 * sx - box.left) / box.width, cy: (r.top + (120 + 190) / 2 * sy - box.top) / box.height,
               w: (80 * sx) / box.width, h: (70 * sy) / box.height };
    });
    expect(Math.abs(pos.cx - 0.5)).toBeLessThan(0.04);
    expect(Math.abs(pos.cy - 0.5)).toBeLessThan(0.04);
    expect(Math.max(pos.w, pos.h)).toBeGreaterThan(0.6);   // scaled up to fill the frame, not left tiny
    expect(Math.max(pos.w, pos.h)).toBeLessThanOrEqual(0.83);
  });

  test("a photo from a host that doesn't allow measuring still shows", async ({ page }) => {
    const id = await withPhoto(page, "https://img.example.com/nocors.png", false);
    await openHome(page);
    const img = page.locator(`#grid .card[data-id="${id()}"] .media img`);
    await page.locator(`#grid .card[data-id="${id()}"]`).scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(400);
    await expect(img).not.toHaveClass(/is-framed/);
    await expect(img).toBeVisible();
  });

  test("photos from hosts known to refuse measuring load plainly, without a CORS error", async ({ page }) => {
    // e.g. Longchamp: a CORS request would be refused and logged as a console error (which fails the test)
    const id = await withPhoto(page, "https://www.longchamp.com/test-bag.png", false);
    const corsRequests = [];
    page.on("request", (r) => { if (r.url().includes("longchamp.com") && r.headers()["origin"]) corsRequests.push(r.url()); });
    await openHome(page);
    const img = page.locator(`#grid .card[data-id="${id()}"] .media img`);
    await page.locator(`#grid .card[data-id="${id()}"]`).scrollIntoViewIfNeeded();
    await expect(img).not.toHaveAttribute("crossorigin", /.*/);
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(400);
    expect(corsRequests).toEqual([]);                       // never asked with CORS, so no refused request in the console
  });

  // other live photo hosts that send no Access-Control-Allow-Origin header (checked 9 Dec 2026; Nikon USA's commercetools CDN checked 17 Dec 2026; Motorola's static.pub CDNs checked 21 Dec 2026; Gentle Monster checked 29 Dec 2026)
  for (const host of ["www.tissotwatches.com", "jetayugadgets.com", "lookaside.fbsbx.com", "india.ray-ban.com", "images.cdn.us-central1.gcp.commercetools.com", "p1-ofp.static.pub", "p4-ofp.static.pub", "gm-prd-resource.gentlemonster.com"]) {
    test(`${host} photos load without a CORS request`, async ({ page }) => {
      const id = await withPhoto(page, `https://${host}/test-photo.png`, false);
      const corsRequests = [];
      page.on("request", (r) => { if (r.url().includes(host) && r.headers()["origin"]) corsRequests.push(r.url()); });
      await openHome(page);
      const card = page.locator(`#grid .card[data-id="${id()}"]`);
      await card.scrollIntoViewIfNeeded();
      const img = card.locator(".media img");
      await expect(img).not.toHaveAttribute("crossorigin", /.*/);
      await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(400);
      expect(corsRequests).toEqual([]);
    });
  }

  test("a photo that fails to load falls back to the category icon", async ({ page }) => {
    let id;
    await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const text = await res.text();
      const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
      const p = data.products.find((x) => !x.notInIndia);
      p.image = "https://img.example.com/missing.png"; id = p.id;
      await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
    });
    await openHome(page);
    const card = page.locator(`#grid .card[data-id="${id}"]`);
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator(".media img")).toHaveCount(0);
    await expect(card.locator(".media__fallback svg")).toBeVisible();
  });
});
