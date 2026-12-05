// Shared setup for the browser tests.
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

async function openHome(page, path = "/") {
  await page.goto(path);
  await expect(page.locator("#grid .card").first()).toBeVisible();
}

module.exports = { test, expect, inr, rupees, openHome };
