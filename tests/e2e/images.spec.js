// Product photos: off-centre store photos are re-centred, and photos from hosts that don't allow
// measuring (no CORS) still show normally.
const zlib = require("zlib");
const { test, expect, openHome } = require("./helpers");

// A tiny PNG encoder: width x height, white background, a dark "product" in the given rectangle.
function png(width, height, [x0, y0, x1, y1]) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;   // filter: none
    for (let x = 0; x < width; x++) {
      const inside = x >= x0 && x < x1 && y >= y0 && y < y1;
      const i = y * (width * 4 + 1) + 1 + x * 4;
      raw[i] = raw[i + 1] = raw[i + 2] = inside ? 30 : 255;
      raw[i + 3] = 255;
    }
  }
  const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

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
