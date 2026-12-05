// Shared setup for the browser tests.
const zlib = require("zlib");
const { test: base, expect } = require("@playwright/test");

// The site must work on its own: every outside request (live exchange rates, product photos,
// fonts) is blocked so the tests are fast and repeatable, and the fallbacks get exercised too.
// Every uncaught JS error, console error or Content-Security-Policy violation fails the test.
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const t = m.text();
      if (/Failed to load resource|net::ERR_FAILED|ERR_BLOCKED/.test(t)) return;   // the blocked outside requests
      errors.push(`console error: ${t}`);
    });
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    await use(page);
    expect(errors, errors.join("\n")).toEqual([]);
  },
});

// Same rupee format as the site (Indian digit grouping)
const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr = (n) => fmtINR.format(Math.round(n));
const rupees = (text) => Number(String(text).replace(/[^\d]/g, ""));

// Open the main page. The grid shows the first cards and a "Show more" button; pass { all: true }
// to keep clicking it until every card is on the page (for tests that need a particular product).
async function openHome(page, path = "/", { all = false } = {}) {
  await page.goto(path);
  await expect(page.locator("#grid .card").first()).toBeVisible();
  if (all) await showAll(page);
}
async function showAll(page) {
  const more = page.locator("#moreBtn");
  while (await more.isVisible()) await more.click();
}
// The calculation settings (country, card fee, refunds, customs, bank offers) are folded away.
async function openSettings(page) {
  if (await page.locator("#settingsPanel").isHidden()) await page.click("#settingsBtn");
  await expect(page.locator("#settingsPanel")).toBeVisible();
}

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

module.exports = { test, expect, inr, rupees, openHome, showAll, openSettings, png };
