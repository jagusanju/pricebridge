// Main page (index.html): product grid, filters, variant switching, detail view, sharing,
// compare, watchlist, trip basket and themes.
const { test, expect, inr, rupees, openHome, showAll, openSettings } = require("./helpers");

const card = (page, id) => page.locator(`#grid .card[data-id="${id}"]`);

test.describe("home page", () => {
  test("loads the product grid with prices @mobile", async ({ page }) => {
    await openHome(page);
    await expect(page.locator("#grid .card")).toHaveCount(15);                  // first page of cards
    await expect(page.locator("#moreBtn")).toBeVisible();
    await expect(page.locator("#freshness")).toContainText("Prices checked");
    await expect(page.locator("#stats")).not.toBeEmpty();
    await expect(page.locator("#settingsSum")).toBeHidden();                       // the summary isn't on the main screen…
    await openSettings(page);
    await expect(page.locator("#settingsSum")).toBeVisible();                      // …it heads the settings panel
    await expect(page.locator("#settingsSum")).toContainText("cheapest country");   // what the prices assume
    await expect(page.locator("#regionTabs .rtab")).toHaveCount(6);
    await expect(page.locator("#rulesTable tr").first()).toBeVisible();
  });

  test("every card shows the India price from prices.js", async ({ page }) => {
    await openHome(page, "/", { all: true });
    const expected = await page.evaluate(() =>
      Object.fromEntries(window.PRICES.products.filter((p) => !p.notInIndia).map((p) => [p.id, p.variants[0].p.in.a])));
    const shown = await page.locator("#grid .card").evaluateAll((cards) =>
      cards.map((c) => [c.dataset.id, c.querySelector(".price__val").textContent]));
    expect(shown.length).toBe(Object.keys(expected).length);
    for (const [id, text] of shown) expect(text, id).toBe(inr(expected[id]));
  });

  test("every card compares against a country abroad", async ({ page }) => {
    await openHome(page, "/", { all: true });
    const missing = await page.locator("#grid .card").evaluateAll((cards) =>
      cards.filter((c) => c.querySelectorAll(".price__val")[1]?.classList.contains("price__val--na")).map((c) => c.dataset.id));
    expect(missing).toEqual([]);
  });

  test("switching a variant updates only that card, in place @mobile", async ({ page }) => {
    await openHome(page);
    const id = await page.locator("#grid .card").evaluateAll((cards) =>
      cards.find((c) => c.querySelectorAll('[data-action="variant"]').length > 1).dataset.id);
    const c = card(page, id);
    const order = () => page.locator("#grid .card").evaluateAll((cs) => cs.map((x) => x.dataset.id));
    const before = await order();
    const priceBefore = await c.locator(".price__val").first().textContent();
    const neighbour = page.locator("#grid .card").nth(before.indexOf(id) === 0 ? 1 : 0);
    await neighbour.evaluate((el) => { el.dataset.untouched = "1"; });

    const buttons = c.locator('[data-action="variant"]');
    await buttons.last().click();
    await expect(buttons.last()).toHaveAttribute("aria-pressed", "true");
    await expect(buttons.first()).toHaveAttribute("aria-pressed", "false");
    expect(await c.locator(".price__val").first().textContent()).not.toBe(priceBefore);
    expect(await order()).toEqual(before);                                  // nothing moved
    await expect(page.locator("[data-untouched]")).toHaveCount(1);          // other cards weren't redrawn
    expect(page.url()).not.toContain("#p=");                                // no navigation
  });

  test("search filters products and shows an empty state", async ({ page }) => {
    await openHome(page);
    await page.fill("#search", "galaxy");
    await expect.poll(async () => {
      const names = await page.locator("#grid .card .card__name").allTextContents();
      return names.length > 0 && names.every((n) => /galaxy/i.test(n));
    }).toBe(true);
    await page.fill("#search", "zzzz-no-such-product");
    await expect(page.locator("#empty")).toBeVisible();
    await page.fill("#search", "");
    await expect(page.locator("#empty")).toBeHidden();
  });

  test("category chips filter the grid", async ({ page }) => {
    await openHome(page);
    await expect(page.locator("#chips .chip")).toHaveCount(9);                  // a short row (8 categories + "Not sold in India"), the rest under "More"
    await page.click('#chips .chip[data-cat="computer"]');
    await expect(page.locator('#chips .chip[data-cat="computer"]')).toHaveAttribute("aria-selected", "true");
    const cats = await page.evaluate(() => Object.fromEntries(window.PRICES.products.map((p) => [p.id, p.category])));
    const ids = await page.locator("#grid .card").evaluateAll((cs) => cs.map((c) => c.dataset.id));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(["laptop", "desktop"], id).toContain(cats[id]);   // merged group
    await page.selectOption("#moreSelect", "tv");                                 // the "More" menu
    const tvs = await page.locator("#grid .card").evaluateAll((cs) => cs.map((c) => c.dataset.id));
    expect(tvs.length).toBeGreaterThan(0);
    for (const id of tvs) expect(cats[id], id).toBe("tv");
  });

  test("handbags have their own entry in the More menu, with a bag icon", async ({ page }) => {
    // a bag product with no photo (the price bot adds the real ones on its next run)
    await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const text = await res.text();
      const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
      data.products = data.products.filter((p) => p.category !== "bag").concat([{
        id: "test-tote", name: "Test Tote", brand: "Test", category: "bag", gst: 18, basis: "store", compat: [],
        variants: [{ label: "L", p: { in: { a: 18000, m: true, s: "https://example.com/in" }, us: { a: 185, m: true, s: "https://example.com/us" } } }] }]);
      await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
    });
    await openHome(page);
    await expect(page.locator('#moreSelect option[value="bags"]')).toHaveText(/Handbags/);
    await page.selectOption("#moreSelect", "bags");
    await expect(page.locator("#grid .card")).toHaveCount(1);
    await expect(card(page, "test-tote").locator(".media__fallback svg")).toBeVisible();   // its own icon, not blank
  });

  test("smart rings are under Watches & wearables, with a ring icon", async ({ page }) => {
    await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const text = await res.text();
      const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
      data.products = data.products.filter((p) => p.category !== "ring").concat([{
        id: "test-ring", name: "Test Ring", brand: "Test", category: "ring", gst: 18, basis: "store", compat: [],
        variants: [{ label: "Any size", p: { in: { a: 28900, m: true, s: "https://example.com/in" }, us: { a: 349, m: true, s: "https://example.com/us" } } }] }]);
      await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
    });
    await openHome(page);
    await page.click('#chips .chip[data-cat="watch"]');
    await showAll(page);
    const ring = card(page, "test-ring");
    await expect(ring).toBeVisible();
    await expect(ring.locator(".media__fallback svg ellipse")).toHaveCount(2);   // the ring icon, not the watch one
  });

  test("sunglasses have their own group in the More menu, with a glasses icon", async ({ page }) => {
    await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const text = await res.text();
      const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
      data.products = data.products.filter((p) => p.category !== "eyewear").concat([{
        id: "test-shades", name: "Test Shades", brand: "Test", category: "eyewear", gst: 18, basis: "store", compat: [],
        variants: [{ label: "Black", p: { in: { a: 14990, s: "https://example.com/in" }, us: { a: 203, m: true, s: "https://example.com/us" } } }] }]);
      await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
    });
    await openHome(page);
    await expect(page.locator('#moreSelect option[value="eyewear"]')).toHaveText("Sunglasses (1)");
    await page.selectOption("#moreSelect", "eyewear");
    const shades = card(page, "test-shades");
    await expect(shades).toBeVisible();
    await expect(page.locator("#grid .card")).toHaveCount(1);
    await expect(shades.locator(".media__fallback svg circle")).toHaveCount(2);   // two lenses, not the generic icon
  });

  test("medical devices have their own group, and a tax-free price gets no tourist refund @mobile", async ({ page }) => {
    await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const text = await res.text();
      const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
      const item = (id, extra) => ({ id, name: id, brand: "Test", category: "medical", gst: 5, basis: "store", compat: [],
        variants: [{ label: "Standard", p: { in: { a: 34999, s: "https://example.com/in" }, au: { a: 1100, s: "https://example.com/au", ...extra } } }] });
      data.products = data.products.filter((p) => p.category !== "medical").concat([{ ...item("test-cpap", { nt: true }), tagline: "Helps you <b>breathe</b>" }, item("test-taxed", {})]);
      await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
    });
    await openHome(page);
    await expect(page.locator('#moreSelect option[value="medical"]')).toHaveText("Medical devices (2)");
    await page.selectOption("#moreSelect", "medical");
    await expect(page.locator("#grid .card")).toHaveCount(2);
    await expect(card(page, "test-cpap").locator(".media__fallback svg rect")).toHaveCount(1);   // the medical cross, not a blank
    await expect(card(page, "test-cpap").locator(".card__name + .card__tagline")).toHaveText("Helps you <b>breathe</b>");   // shown as text
    await expect(card(page, "test-taxed").locator(".card__tagline")).toHaveCount(0);              // no description, no empty line
    const abroad = (id) => card(page, id).locator(".price__val").nth(1).textContent().then(rupees);
    expect(await abroad("test-cpap")).toBeGreaterThan(await abroad("test-taxed"));               // the taxed one gets its GST back
    await card(page, "test-cpap").getByRole("button", { name: "Full breakdown" }).click();
    const sheet = page.locator("#detailBody");
    await expect(sheet.locator("#detailTitle + .card__tagline")).toHaveText("Helps you <b>breathe</b>");
    await expect(sheet).toContainText("Store price (tax-free)");
    await expect(sheet).toContainText("there's no tourist refund to claim");
    await expect(sheet).not.toContainText("Tourist GST refund");
  });

  test("a square photo from a host that can't be measured fits its frame @mobile", async ({ page }) => {
    const { png } = require("./helpers");
    await page.route("https://www.omronbrandshop.com/**", (route) => route.fulfill({ contentType: "image/png", body: png(300, 300, [60, 60, 240, 240]) }));
    await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch(), text = await res.text();
      const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
      data.products.find((x) => x.id === "iphone-17").image = "https://www.omronbrandshop.com/square.png";
      await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
    });
    await openHome(page, "/", { all: true });
    const photo = card(page, "iphone-17").locator(".media > img");
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate((i) => i.naturalWidth)).toBe(300);
    await expect(photo).not.toHaveAttribute("data-frame");                                        // shown plainly, not measured
    const over = await photo.evaluate((i) => i.offsetHeight - i.parentElement.clientHeight);
    expect(over).toBeLessThanOrEqual(1);                                                          // it used to overflow and lose its lower half
  });

  test("picking a country compares every card with that country @mobile", async ({ page }) => {
    await openHome(page);
    await openSettings(page);
    await page.click('#regionTabs .rtab[data-region="europe"]');
    await page.click('#countryChips .cchip[data-cc="de"]');
    await expect(page.locator('#countryChips .cchip[data-cc="de"]')).toHaveAttribute("aria-selected", "true");
    const flags = await page.locator("#grid .card").evaluateAll((cs) =>
      cs.map((c) => c.querySelectorAll(".price__flag")[1]?.textContent || ""));
    const germany = flags.filter((f) => f.includes("Germany")).length;
    expect(germany).toBeGreaterThan(flags.length / 2);
    await page.click('#regionTabs .rtab[data-region="best"]');
    await expect(page.locator('#regionTabs .rtab[data-region="best"]')).toHaveAttribute("aria-selected", "true");
  });

  test("sorting by India price orders the cards", async ({ page }) => {
    await openHome(page);
    await page.selectOption("#sortSelect", "priceAsc");
    const prices = (await page.locator("#grid .card .price__val").evaluateAll((els) =>
      els.filter((_, i) => i % 2 === 0).map((e) => e.textContent))).map(rupees);
    expect(prices.length).toBeGreaterThan(10);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test("card fee and customs settings change the abroad cost", async ({ page }) => {
    await openHome(page, "/", { all: true });
    await openSettings(page);
    await page.click('#regionTabs .rtab[data-region="americas"]');
    await page.click('#countryChips .cchip[data-cc="us"]');
    await showAll(page);                                                          // a new country starts the grid from the top
    const abroad = (id = "macbook-air") => card(page, id).locator(".price__val").nth(1).textContent().then(rupees);
    await page.fill("#forexInput", "0");
    const base = await abroad();
    await page.fill("#forexInput", "5");
    await expect.poll(() => abroad()).toBeGreaterThan(base);
    await page.fill("#forexInput", "0");
    await expect.poll(() => abroad()).toBe(base);
    // Customs: a dear phone pays above the allowance, a TV on its full price, and one new laptop is free
    if (await page.locator("#customsToggle").isChecked()) await page.locator("label.switch:has(#customsToggle)").click();
    const ids = ["iphone-18-pro-max", "lg-oled-c6", "macbook-air"];
    const [phone, tv, laptop] = [await abroad(ids[0]), await abroad(ids[1]), await abroad(ids[2])];
    expect(phone).toBeGreaterThan(75000);
    await page.locator("label.switch:has(#customsToggle)").click();        // the switch people tap
    await expect(page.locator("#customsToggle")).toBeChecked();
    await expect.poll(() => abroad(ids[0])).toBeGreaterThan(phone);
    expect(Math.abs(await abroad(ids[0]) - (phone + (phone - 75000) * 0.385))).toBeLessThan(3);
    expect(Math.abs(await abroad(ids[1]) - tv * 1.385)).toBeLessThan(3);
    expect(await abroad(ids[2])).toBe(laptop);
  });

  test("detail view opens, switches variant and closes @mobile", async ({ page }) => {
    await openHome(page, "/", { all: true });
    await card(page, "iphone-17").locator('[data-action="detail"]').click();
    const dlg = page.locator("#detailDialog");
    await expect(dlg).toBeVisible();
    await expect(page.locator("#detailTitle")).toHaveText("iPhone 17");
    expect(await page.locator("#detailBody .rank").count()).toBeGreaterThan(5);
    await expect(page).toHaveURL(/#p=iphone-17&v=/);
    const v = page.locator('#detailBody [data-act="variant"]');
    if (await v.count() > 1) {
      await v.nth(1).click();
      await expect(page.locator('#detailBody [data-act="variant"]').nth(1)).toHaveAttribute("aria-pressed", "true");
      await expect(card(page, "iphone-17").locator('[data-action="variant"]').nth(1)).toHaveAttribute("aria-pressed", "true");
    }
    await page.locator("#detailBody [data-close]").click();
    await expect(dlg).toBeHidden();
    await expect(page).not.toHaveURL(/#p=/);
  });

  test("a link with #p= opens that product's detail view", async ({ page }) => {
    await page.goto("/#p=galaxy-s26-ultra&v=512GB&c=ae");
    await expect(page.locator("#detailDialog")).toBeVisible();
    await expect(page.locator("#detailTitle")).toHaveText("Galaxy S26 Ultra");
    await expect(page.locator('#detailBody [data-act="variant"][aria-pressed="true"]')).toHaveText("512GB");
  });

  test("shared product links forward to the exact view @mobile", async ({ page }) => {
    await page.goto("/p/galaxy-s26-ultra/#v=512GB&c=ae");
    await expect(page).toHaveURL(/\/#p=galaxy-s26-ultra&v=512GB&c=ae$/);
    await expect(page.locator("#detailDialog")).toBeVisible();
  });

  test("opening a product right after closing another keeps its buttons working", async ({ page }) => {
    await openHome(page, "/", { all: true });
    await card(page, "iphone-17").locator('[data-action="detail"]').click();
    await expect(page.locator("#detailDialog")).toBeVisible();
    // Close and reopen in one go: the browser sends the first dialog's "close" event only afterwards
    await page.evaluate(() => new Promise((done) => {
      document.querySelector("#detailDialog").addEventListener("close", () => setTimeout(done), { once: true });
      document.querySelector("#detailBody [data-close]").click();
      document.querySelector('#grid .card[data-id="iphone-air"] [data-action="detail"]').click();
    }));
    await expect(page).toHaveURL(/#p=iphone-air/);
    await page.locator('#detailBody [data-act="basket"]').click();
    await expect(page.locator("#basketCount")).toHaveText("1");
  });

  test("share button offers a link to the product page", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openHome(page, "/", { all: true });
    await card(page, "iphone-17").locator('[data-action="detail"]').click();
    await page.locator('#detailBody [data-act="share"]').click();
    const bar = page.locator("#shareBar");
    if (await bar.isVisible()) {
      await expect(bar.locator('a[href*="wa.me"], a[href*="whatsapp"]').first()).toHaveAttribute("href", /p%2Fiphone-17%2F/);
    }
  });

  test("Save picture downloads a square share card of the comparison", async ({ page }) => {
    await openHome(page, "/", { all: true });
    await card(page, "iphone-17").locator('[data-action="detail"]').click();
    await page.locator('#detailBody [data-act="share"]').click();
    const save = page.locator('#shareBar [data-act="savecard"]');
    await expect(save).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    expect(download.suggestedFilename()).toBe("iphone-17-pricebridge.png");
    const png = require("fs").readFileSync(await download.path());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);   // square, for WhatsApp/Instagram
    await expect(page.locator("#toast")).toContainText("Picture saved");
  });

  test("on a phone, Share sends the picture with the link as its caption @mobile", async ({ page, isMobile }) => {
    await page.addInitScript(() => {
      window.__shared = [];
      navigator.canShare = (d) => !!(d && d.files && d.files.every((f) => f.type === "image/png"));
      navigator.share = async (d) => { window.__shared.push({ text: d.text, files: (d.files || []).map((f) => [f.name, f.type, f.size]) }); };
    });
    await openHome(page, "/", { all: true });
    await card(page, "iphone-17").locator('[data-action="detail"]').click();
    await page.locator('#detailBody [data-act="share"]').click();
    if (!isMobile) {                                          // computers get the row of buttons instead
      await expect(page.locator('#shareBar [data-act="savecard"]')).toBeVisible();
      expect(await page.evaluate(() => window.__shared.length)).toBe(0);
      return;
    }
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const shared = await page.evaluate(() => window.__shared[0]);
    expect(shared.files).toHaveLength(1);
    expect(shared.files[0].slice(0, 2)).toEqual(["iphone-17-pricebridge.png", "image/png"]);
    expect(shared.files[0][2]).toBeGreaterThan(10000);
    expect(shared.text).toMatch(/iPhone 17 .*₹.* in India vs ₹.*\/p\/iphone-17\//);
  });

  test("compare tray and compare table", async ({ page }) => {
    await openHome(page);
    const ids = await page.locator("#grid .card").evaluateAll((cs) => cs.slice(0, 2).map((c) => c.dataset.id));
    for (const id of ids) {                                                       // "Compare" lives in the breakdown
      await card(page, id).locator('[data-action="detail"]').click();
      await page.locator('#detailBody [data-act="compare"]').click();
      await expect(page.locator('#detailBody [data-act="compare"]')).toHaveAttribute("aria-pressed", "true");
      await page.locator("#detailBody [data-close]").click();
    }
    await expect(page.locator("#tray")).toBeVisible();
    await expect(page.locator("#trayCount")).toHaveText("(2)");
    await page.click("#trayCompare");
    await expect(page.locator("#compareDialog")).toBeVisible();
    expect(await page.locator("#compareBody tr").count()).toBeGreaterThan(5);
  });

  test("watchlist keeps watched products after reload", async ({ page }) => {
    await page.goto("/#p=airtag");                                                // "Watch" lives in the breakdown
    await page.locator('#detailBody [data-act="watch"]').click();
    await expect(page.locator('#detailBody [data-act="watch"]')).toHaveClass(/is-on/);
    await page.goto("/");
    await page.selectOption("#moreSelect", "watching");
    await expect(page.locator("#grid .card")).toHaveCount(1);
    await expect(card(page, "airtag")).toBeVisible();
  });

  test("trip basket adds items and shows a total", async ({ page }) => {
    await page.goto("/#p=airpods-pro-3");                                         // "Add to trip basket" lives in the breakdown
    await page.locator('#detailBody [data-act="basket"]').click();
    await page.locator("#detailBody [data-close]").click();
    await expect(page.locator("#basketCount")).toHaveText("1");
    await page.click("#basketBtn");
    await expect(page.locator("#basketDialog")).toBeVisible();
    await expect(page.locator("#basketBody")).toContainText("AirPods Pro 3");
    await expect(page.locator("#basketBody")).toContainText("₹");
  });

  test("not-sold-in-India products have their own pill and compare countries with each other @mobile", async ({ page }) => {
    await openHome(page);
    await expect(page.locator('#moreSelect option[value="notinindia"]')).toHaveCount(0);   // out of the More menu
    const pill = page.locator('#chips .chip[data-cat="notinindia"]');
    const total = await page.evaluate(() => window.PRICES.products.filter((p) => p.notInIndia).length);
    await expect(pill).toHaveText(new RegExp(`Not sold in India\\s*${total}\\s*$`));
    await pill.scrollIntoViewIfNeeded();
    await pill.click();
    await expect(pill).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".abroad-intro")).toBeVisible();
    await expect(page.locator("#grid .card--abroad")).toHaveCount(total);
    await expect(page.locator("#moreSelect")).toHaveValue("");                    // the More menu isn't showing a pick
  });

  test("not-sold-in-India cards list 4 countries, and Show more opens the rest @mobile", async ({ page }) => {
    await openHome(page);
    await page.click('#chips .chip[data-cat="notinindia"]');
    const cards = page.locator("#grid .card--abroad");
    const n = await cards.count();
    let checked = 0;
    for (let i = 0; i < n; i++) {
      const card = cards.nth(i);
      const total = await card.locator(".rank").count();
      const more = card.locator(".rank-more");
      if (total <= 4) { await expect(more).toHaveCount(0); continue; }
      await expect(card.locator(".rank:visible")).toHaveCount(4);                  // the 4 cheapest first
      await expect(card.locator(".rank__n:visible").last()).toHaveText("4");
      await expect(more).toHaveText(`Show ${total - 4} more countries`);
      await expect(more).toHaveAttribute("aria-expanded", "false");
      await more.click();
      await expect(card.locator(".rank:visible")).toHaveCount(total);
      await expect(card.locator(".rank-more")).toHaveText("Show less");
      await expect(card.locator(".rank-more")).toHaveAttribute("aria-expanded", "true");
      await card.locator(".rank-more").click();
      await expect(card.locator(".rank:visible")).toHaveCount(4);
      checked++;
    }
    expect(checked, "at least one card has more than 4 countries").toBeGreaterThan(0);
  });

  test("the More menu lists plain names, so its entries line up", async ({ page }) => {
    await openHome(page);
    const names = await page.locator("#moreSelect option").allTextContents();
    expect(names.length).toBeGreaterThan(3);
    for (const name of names) expect(name, name).toMatch(/^[\p{L}\p{N}]/u);      // no emoji or symbol in front
  });

  test("each card shows just the essentials, with one button @mobile", async ({ page }) => {
    await openHome(page);
    const c = page.locator("#grid .card").first();
    await expect(c.locator(".media")).toHaveCount(1);                             // the product photo stays
    await expect(c.locator(".card__name")).toBeVisible();
    await expect(c.locator(".price__val")).toHaveCount(2);                        // India + best landed price
    await expect(c.locator(".verdict")).toBeVisible();
    await expect(c.locator("button:not(.variant)")).toHaveCount(1);              // just "Full breakdown"
    await expect(c.locator(".badge, .hint, .mini-btn")).toHaveCount(0);
    await expect(c).not.toContainText("incl. 18% GST");
  });

  test("Show more adds cards, and a new filter starts again from the top", async ({ page }) => {
    await openHome(page);
    const total = await page.evaluate(() => window.PRICES.products.filter((p) => !p.notInIndia).length);
    await page.click("#moreBtn");
    await expect(page.locator("#grid .card")).toHaveCount(Math.min(30, total));
    await showAll(page);
    await expect(page.locator("#grid .card")).toHaveCount(total);
    await expect(page.locator("#moreBtn")).toBeHidden();
    await page.click('#chips .chip[data-cat="phone"]');
    await page.click('#chips .chip[data-cat="all"]');
    await expect(page.locator("#grid .card")).toHaveCount(15);
  });

  test("the filter bar stays on screen while scrolling @mobile", async ({ page }) => {
    await openHome(page);
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
    const top = await page.locator("#filterbar").evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(120);                                                // stuck just under the top bar
    await expect(page.locator("#search")).toBeInViewport();
  });

  test("picking a category after scrolling down shows the first products @mobile", async ({ page }) => {
    await openHome(page);
    await showAll(page);                                                          // a long page to scroll
    const gridTop = () => page.evaluate(() => {
      const bar = document.querySelector("#filterbar").getBoundingClientRect().bottom;
      return document.querySelector("#grid").getBoundingClientRect().top - bar;
    });
    for (const pick of [
      () => page.click('#chips .chip[data-cat="phone"]'),
      () => page.selectOption("#sortSelect", "name"),
      () => page.selectOption("#moreSelect", { index: 1 }),
    ]) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));  // down at the footer
      await expect.poll(gridTop).toBeLessThan(-500);
      await pick();
      // the list starts just under the sticky filter bar, with its first card on screen
      await expect.poll(gridTop).toBeGreaterThanOrEqual(0);
      expect(await gridTop()).toBeLessThan(40);
      await expect(page.locator("#grid .card").first()).toBeInViewport();
    }
  });

  test("filtering near the top of the page doesn't move it", async ({ page }) => {
    await openHome(page);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.click('#chips .chip[data-cat="phone"]');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  for (const width of [1400, 960]) {
    test(`settings line up their dropdowns and switches at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openHome(page);
      await openSettings(page);
      const tops = (sels) => page.evaluate((s) => s.map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top)), sels);
      // the dropdowns start on one line, even when a label wraps or the payment hint sits below
      const selects = await tops(["#stateSelect", "#provSelect", "#payMethod"]);
      expect(new Set(selects).size, `dropdown tops ${selects}`).toBe(1);
      // the three switches start on one line too, whatever the length of their text
      const switches = await tops(["#refundToggle + .switch__track", "#customsToggle + .switch__track", "#bankToggle + .switch__track"]);
      expect(new Set(switches).size, `switch tops ${switches}`).toBe(1);
      // and get equal room, so no description is squeezed into a narrow column
      const widths = await page.locator(".control--toggle").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(2);
    });
  }

  test("festive effects stay in the header", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("pb:season", JSON.stringify("christmas")));
    await openHome(page);
    const fx = page.locator("#pb-fx");
    if (await fx.count()) {                                                       // effects are skipped for reduced motion
      expect(await fx.evaluate((el) => el.closest(".topbar") !== null)).toBe(true);
    }
    const pageAccent = await page.evaluate(() => getComputedStyle(document.querySelector("#grid")).getPropertyValue("--accent").trim());
    const barAccent = await page.evaluate(() => getComputedStyle(document.querySelector(".topbar")).getPropertyValue("--accent").trim());
    expect(barAccent).toBe("#c8233a");                                           // festive red in the header…
    expect(pageAccent).not.toBe("#c8233a");                                      // …everyday colours around the prices
  });

  test("dark mode and theme picker", async ({ page }) => {
    await openHome(page);
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
    const before = await theme();
    await page.click("#themeToggle");
    expect(await theme()).not.toBe(before);
    await page.click("#themePickerBtn");
    await expect(page.locator("#themeMenu")).toBeVisible();
    await page.click('#themeMenu .theme-menu__opt[data-season="classic"]');
    expect(await page.evaluate(() => document.documentElement.dataset.season)).toBe("classic");
    await page.click('#themeMenu .theme-menu__opt[data-season="diwali"]');
    expect(await page.evaluate(() => document.documentElement.dataset.season)).toBe("diwali");
  });

  test("page fits a phone screen without sideways scrolling @mobile", async ({ page }) => {
    await openHome(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("works offline from the built-in exchange rates", async ({ page }) => {
    await openHome(page);   // outside requests are blocked, so this is the fallback path
    await expect(page.locator("#rateText")).toContainText("₹");
  });

  test("malicious links can't run code", async ({ page }) => {
    let dialog = false;
    page.on("dialog", (d) => { dialog = true; d.dismiss(); });
    await page.goto('/#p=iphone-17&v="><img src=x onerror=alert(1)>&c=<script>alert(1)</script>');
    await expect(page.locator("#grid .card").first()).toBeVisible();
    await page.waitForTimeout(300);
    expect(dialog).toBe(false);
    await expect(page.locator('#detailBody img[src="x"]')).toHaveCount(0);
  });
});
