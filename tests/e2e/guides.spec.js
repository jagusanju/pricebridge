// Forex card guide (forex.html) and celebrity style (celebrities.html).
const { test, expect, rupees, png } = require("./helpers");

// Serve prices.js with extra products added (the price bot adds them on its next run).
async function withProducts(page, extra) {
  await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const text = await res.text();
    const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
    data.products = data.products.filter((p) => !extra.some((x) => x.id === p.id)).concat(extra);
    await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
  });
}
const watch = (id, name, inr, usd) => ({
  id, name, brand: "Test", category: "watch", gst: 18, basis: "store", compat: [],
  variants: [{ label: "40mm", p: { in: { a: inr, m: true, s: "https://example.com/in" }, us: { a: usd, m: true, s: "https://example.com/us" } } }],
});

test.describe("forex card guide", () => {
  test("the calculator ranks the ways to pay and updates as you type @mobile", async ({ page }) => {
    await page.goto("/forex.html");
    const rows = page.locator("#fxTable tbody tr");
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("Zero-forex");
    await expect(rows.last()).toContainText("Credit / debit card");
    const totals = async () => (await page.locator("#fxTable tbody tr td:last-child").allTextContents()).map(rupees);
    const before = await totals();
    expect(before).toEqual([...before].sort((a, b) => a - b));
    await page.fill("#fxAmount", "2000");
    await expect.poll(async () => (await totals())[0]).toBeGreaterThan(before[0] * 1.9);
    await page.selectOption("#fxCur", "USD");
    await expect(page.locator("#fxRateNote")).toContainText("1 USD");
    await page.reload();                                         // remembered
    await expect(page.locator("#fxCur")).toHaveValue("USD");
    await expect(page.locator("#fxAmount")).toHaveValue("2000");
  });

  test("answers what people search for: per-country tips and an FAQ that matches its markup @mobile", async ({ page }) => {
    // Search Console (Dec 2026): the forex page showed for "forex card documents", "how to load", "ATM withdrawal
    // charges", "forex card for usa/uk/singapore" and so on at position ~71, without answering them directly.
    await page.goto("/forex.html");
    const tips = page.locator("#countries article h3");
    for (const c of ["the USA", "the UK", "Dubai (UAE)", "Singapore", "Thailand", "Europe"]) await expect(tips.filter({ hasText: `Forex card for ${c}` })).toHaveCount(1);
    const shown = (await page.locator("#faq article h3").allTextContents()).map((t) => t.trim());
    expect(shown.length).toBeGreaterThanOrEqual(6);
    for (const q of ["What documents are needed for a forex card?", "How do I load or recharge a forex card?", "How do I withdraw cash from a forex card abroad?"]) expect(shown).toContain(q);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity.map((q) => q.name)).toEqual(shown);                   // markup = what's on the page
    const answers = (await page.locator("#faq article p").allTextContents()).map((t) => t.trim());
    expect(ld.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(answers);
  });

  test("the forex card fee table links to each issuer", async ({ page }) => {
    await page.goto("/forex.html");
    const links = page.locator("#cardFees tbody a");
    await expect(links).toHaveCount(5);
    for (const a of await links.all()) {
      expect(await a.getAttribute("href")).toMatch(/^https:\/\//);
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", /noopener/);
    }
  });

  test("has illustrations that fit a phone and follow the theme @mobile", async ({ page }) => {
    await page.goto("/forex.html");
    for (const id of ["#figCard", "#figFlow", "#figDcc", "#figCost"]) {
      const fig = page.locator(id);
      await fig.scrollIntoViewIfNeeded();
      await expect(fig).toBeVisible();
      const box = await fig.boundingBox();
      expect(box.width).toBeGreaterThan(150);                         // actually drawn, not collapsed
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
    }
    // the pictures carry a text description for screen readers
    await expect(page.locator("#figCard svg[role=img] title")).toContainText("forex card");
    await expect(page.locator("#figDcc svg[role=img] title")).toContainText("US dollars");
    await expect(page.locator("#figFlow li")).toHaveCount(4);
    // the cost chart agrees with the comparison table: regular cards cost the most, zero-forex the least
    await expect(page.locator("#figCost .fx-bar__val").first()).toHaveText("0–2.36%");
    await expect(page.locator("#figCost .fx-bar--bad .fx-bar__val")).toHaveText("≈4.13%");
    await expect(page.locator("table.cmp--rules").last()).toContainText("about 4.13%");
    // drawn with the page colours, so they switch with dark/light mode
    const fill = () => page.locator("#figDcc .fx-screen").evaluate((el) => getComputedStyle(el).fill);
    const before = await fill();
    await page.click("#themeToggle");
    await expect.poll(fill).not.toBe(before);
  });

  test("the main page links to the forex guide", async ({ page }) => {
    await page.goto("/");
    await page.click("#settingsBtn");
    await page.click('.control--pay a[href="forex.html"]');
    await expect(page).toHaveURL(/forex\.html$/);
    await expect(page.locator("h1")).toContainText("Forex cards");
  });
});

test.describe("celebrity style", () => {
  test("lists looks with sources and filters by type and person @mobile", async ({ page }) => {
    await page.goto("/celebrities.html");
    const cards = page.locator("#looks .card");
    const total = await page.evaluate(() => window.PB_LOOKS.length);
    await expect(cards).toHaveCount(total);
    expect(total).toBeGreaterThanOrEqual(15);
    for (const a of await page.locator("#looks .celeb__src a").all()) {
      expect(await a.getAttribute("href")).toMatch(/^https:\/\//);
      await expect(a).toHaveAttribute("rel", /noopener/);
    }
    await page.click('#typeChips .chip[data-type="bag"]');
    const bags = await page.evaluate(() => window.PB_LOOKS.filter((l) => l.type === "bag").length);
    await expect(cards).toHaveCount(bags);
    await page.click('#typeChips .chip[data-type="all"]');
    await page.selectOption("#whoSelect", "Virat Kohli");
    await expect(cards.first()).toContainText("Virat Kohli");
    for (const t of await cards.locator(".card__brand").allTextContents()) expect(t).toBe("Virat Kohli");
  });

  test("the South Indian cinema tab lists only South Indian stars @mobile", async ({ page }) => {
    await page.goto("/celebrities.html");
    const south = await page.evaluate(() => window.PB_LOOKS.filter((l) => l.scene === "south").length);
    expect(south).toBeGreaterThanOrEqual(10);
    await page.click('#sceneTabs .rtab[data-scene="south"]');
    await expect(page.locator("#looks .card")).toHaveCount(south);
    const names = await page.locator("#looks .card .card__brand").allTextContents();
    for (const n of ["Jr NTR", "Allu Arjun", "Samantha Ruth Prabhu"]) expect(names).toContain(n);
    await page.click('#typeChips .chip[data-type="shoes"]');                 // South Indian stars' shoes too
    expect(await page.locator("#looks .card").count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator("#looks .card").first()).toContainText(/shoes|sneakers|sandals|slippers|chappals/i);
    await page.click('#typeChips .chip[data-type="all"]');
    expect(names).not.toContain("Virat Kohli");
    await page.goto("/celebrities.html#south");                 // shareable link straight to the tab
    await expect(page.locator('#sceneTabs .rtab[data-scene="south"]')).toHaveAttribute("aria-selected", "true");
  });

  test("a look sold in official stores links to its India-vs-abroad comparison", async ({ page }) => {
    await withProducts(page, [watch("cartier-santos-large", "Cartier Santos", 955000, 9200), watch("tissot-prx-powermatic-80", "Tissot PRX Powermatic 80", 83500, 850)]);
    await page.goto("/celebrities.html");
    await expect(page.locator('#looks a[href="./#p=tissot-prx-powermatic-80"]').first()).toContainText("Similar look for less");
    await page.locator('#looks a.btn--primary[href="./#p=cartier-santos-large"]').click();
    await expect(page.locator("#detailDialog")).toBeVisible();
    await expect(page.locator("#detailTitle")).toHaveText("Cartier Santos");
  });

  test("without that product's prices the compare button is hidden", async ({ page }) => {
    await page.route(/\/prices\.js(\?.*)?$/, (route) => route.fulfill({ body: "window.PRICES = {products: []};" }));
    await page.goto("/celebrities.html");
    await expect(page.locator("#looks .card").first()).toBeVisible();
    await expect(page.locator("#looks a.btn")).toHaveCount(0);
  });
});

test.describe("celebrity look photos", () => {
  const PNG = png(300, 200, [40, 110, 140, 190]);   // a dark "watch" low and to the left on white

  test("a look with an official photo shows it, centred in its frame", async ({ page }) => {
    await page.route(/patek-res\.cloudinary\.com/, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG, headers: { "Access-Control-Allow-Origin": "*" } }));
    await page.goto("/celebrities.html");
    await page.selectOption("#whoSelect", "Mammootty");
    const card = page.locator("#looks .card", { hasText: "5205R-011" });
    await card.scrollIntoViewIfNeeded();
    const img = card.locator(".media img");
    await expect(img).toHaveAttribute("src", /^https:\/\/patek-res\.cloudinary\.com\//);
    await expect(img).toHaveClass(/is-framed/);
    await expect(img).toHaveAttribute("alt", /Patek Philippe/);
  });

  test("looks without a known model, or whose photo fails, show the type icon @mobile", async ({ page }) => {
    await page.goto("/celebrities.html");                          // outside requests are blocked in tests
    const vague = page.locator("#looks .card", { hasText: "Gucci handbag (model not named)" });
    await expect(vague.locator(".media img")).toHaveCount(0);
    await expect(vague.locator(".media__fallback")).toContainText("👜");
    const blocked = page.locator("#looks .card", { hasText: "A700WG-9A" });
    await blocked.scrollIntoViewIfNeeded();
    await expect(blocked.locator(".media img")).toHaveCount(0);      // failed to load: removed
    await expect(blocked.locator(".media__fallback")).toBeVisible();
  });

  test("a look linked to a main-page product reuses that product's photo", async ({ page }) => {
    const santos = Object.assign(watch("cartier-santos-large", "Cartier Santos", 955000, 9200), { image: "https://www.cartier.com/test-santos.png" });
    await withProducts(page, [santos]);
    await page.route("https://www.cartier.com/test-santos.png", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG, headers: { "Access-Control-Allow-Origin": "*" } }));
    await page.goto("/celebrities.html");
    const card = page.locator("#looks .card", { hasText: "Santos de Cartier (large, steel)" });
    await expect(card.locator(".media img")).toHaveAttribute("src", "https://www.cartier.com/test-santos.png");
  });

  test("named watches show the brand's own photo, from the brand's own image host", async ({ page }) => {
    await page.route(/^https:\/\/(media\.rolex\.com|dynamicmedia\.audemarspiguet\.com|patek-res\.cloudinary\.com|media\.richardmille\.com|www-breitling\.eu\.saleor\.cloud|balenciaga\.dam\.kering\.com|bottega-veneta\.dam\.kering\.com|img\.alange-soehne\.com)\//,
      (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG, headers: { "Access-Control-Allow-Origin": "*" } }));
    await page.goto("/celebrities.html");
    const looks = await page.evaluate(() => window.PB_LOOKS.filter((l) => l.img).map((l) => ({ who: l.who, item: l.item, img: l.img })));
    expect(looks.length).toBeGreaterThanOrEqual(20);                  // 5 before 22 Dec 2026, 13 Rolex/AP/Patek/RM/Breitling + Balenciaga, Bottega Veneta (23 Dec)
    const OFFICIAL = ["media.rolex.com", "dynamicmedia.audemarspiguet.com", "patek-res.cloudinary.com", "media.richardmille.com",
      "www.casio.com", "www.cartier.com", "img.alange-soehne.com", "www-breitling.eu.saleor.cloud", "balenciaga.dam.kering.com", "bottega-veneta.dam.kering.com"];
    for (const l of looks) {
      const u = new URL(l.img);
      expect(u.protocol, `${l.who}: ${l.item}`).toBe("https:");
      expect(OFFICIAL, `${l.who}: ${l.item} (${u.hostname}) is not a brand's own image host`).toContain(u.hostname);
    }
    for (const item of ["Day-Date 40", "RM 67-02 Alexis Pinturault", "5968R-001", "67630BA", "Navitimer B01", "Triple S", "Getaway Briefcase", "Lange 1, white gold", "Day-Date 36"]) {
      const card = page.locator("#looks .card", { hasText: item }).first();
      await card.scrollIntoViewIfNeeded();                                  // photos load lazily
      await expect(card.locator(".media img")).toHaveCount(1);
    }
  });

  test("photos from hosts that don't allow CORS load plainly, with no refused request @mobile", async ({ page }) => {
    const host = "www-breitling.eu.saleor.cloud";
    const corsRequests = [];
    page.on("request", (r) => { if (r.url().includes(host) && r.headers()["origin"]) corsRequests.push(r.url()); });
    await page.route(new RegExp(host.replace(/\./g, "\\.")), (route) => {
      if (route.request().headers()["origin"]) return route.abort("accessdenied");   // like the real host: no CORS
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    });
    await page.goto("/celebrities.html");
    await page.selectOption("#whoSelect", "Allu Arjun");
    const card = page.locator("#looks .card", { hasText: "Navitimer B01" });
    await card.scrollIntoViewIfNeeded();
    const img = card.locator(".media img");
    await expect(img).not.toHaveAttribute("crossorigin", /.*/);
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(300);
    await expect(card.locator(".celeb__imgnote")).toContainText("dial wasn't reported");
    expect(corsRequests).toEqual([]);
  });

  test("a note says when the photo shows a close version, not the exact one", async ({ page }) => {
    await page.goto("/celebrities.html");
    await page.route(/cartier\.com\/dam/, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
    await page.reload();
    const card = page.locator("#looks .card", { hasText: "Tank Must de Cartier" });
    await expect(card.locator(".celeb__imgnote")).toContainText("exact version");
  });
});

test.describe("new pages", () => {
  for (const path of ["/forex.html", "/celebrities.html"]) {
    test(`${path} fits a phone and links every section @mobile`, async ({ page }) => {
      await page.goto(path);
      for (const href of ["./", "gold.html", "silver.html", "celebrities.html", "forex.html"])
        await expect(page.locator(`.section-tabs a[href="${href}"]`)).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.click("#themeToggle");
      await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);
    });
  }
});

test.describe("about, contact, privacy and money pages", () => {
  for (const name of ["about", "contact", "privacy", "disclosure"]) {
    test(`${name}.html reads well on a phone and links the others @mobile`, async ({ page }) => {
      await page.goto(`/${name}.html`);
      await expect(page.locator("h1")).toHaveCount(1);
      for (const other of ["about", "contact", "privacy", "disclosure"])
        await expect(page.locator(`.footer a[href="/${other}.html"]`)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await page.click("#themeToggle");
      await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);
    });
  }

  test("the home page footer leads there in every language, and the last-run date is real", async ({ page }) => {
    const raw = await (await page.request.get("/index.html")).text();
    expect(raw).toMatch(/<span id="updated">[^<]+<\/span>/);                       // never blank, even without JavaScript
    await page.goto("/");
    await expect(page.locator("#updated")).toHaveText(/\d{4}/);
    await page.locator('.footer a[href="privacy.html"]').click();
    await expect(page.locator("h1")).toHaveText("Privacy policy");
  });
});

test("the section menu is the same size and in the same place on article pages as on the main pages", async ({ page }) => {
  // Trip guides, product pages and About have a narrower text column, which used to push the menu onto two lines.
  const menu = async (url) => {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    return page.locator(".section-tabs").evaluate((n) => {
      const r = n.getBoundingClientRect();
      const rows = new Set([...n.children].map((a) => Math.round(a.getBoundingClientRect().top))).size;
      return { rows, left: Math.round(r.left), width: Math.round(r.width), overflow: document.documentElement.scrollWidth - innerWidth };
    });
  };
  for (const width of [1500, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const main = await menu("/gold.html");
    expect(main.rows).toBe(1);
    for (const url of ["/trip/", "/trip/dubai/", "/p/macbook-air/", "/about.html"]) {
      const m = await menu(url);
      expect(m.rows, url).toBe(1);
      expect(Math.abs(m.left - main.left), url).toBeLessThanOrEqual(1);
      expect(m.width, url).toBe(main.width);
      expect(m.overflow, url).toBeLessThanOrEqual(0);
    }
  }
});
