// Payment method, Indian bank offers, price-drop badges and the Hindi language switch.
const { test, expect, inr, rupees, openHome, openSettings } = require("./helpers");

const card = (page, id) => page.locator(`#grid .card[data-id="${id}"]`);
const ID = "iphone-17";

// Serve prices.js with test data added (a bank offer and a 30-day low), the way the price bot writes them.
async function withPriceData(page, change) {
  await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const text = await res.text();
    const i = text.indexOf("window.PRICES = ");
    const data = JSON.parse(text.slice(i + 16).trim().replace(/;$/, ""));
    change(data);
    await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
  });
}
const product = (data, id = ID) => data.products.find((p) => p.id === id);
const addOffer = (banks = ["American Express", "Axis Bank", "ICICI Bank"]) => (data) => {
  product(data).cb = { a: 1000, banks, min: 10001, s: "https://www.apple.com/in/shop/buy-iphone/iphone-17", c: data.generatedAt };
};

test.describe("how you pay abroad", () => {
  test("a new visitor starts with the usual card fee, and other methods change the cost @mobile", async ({ page }) => {
    await openHome(page, "/", { all: true });
    await expect(page.locator("#settingsSum")).toContainText("4.13%");
    await openSettings(page);
    await expect(page.locator("#payMethod")).toHaveValue("card");
    await expect(page.locator("#forexInput")).toHaveValue("4.13");
    await expect(page.locator("#payHint")).toContainText("3.5%");
    const abroad = () => card(page, ID).locator(".price__val").nth(1).textContent().then(rupees);
    const withCard = await abroad();
    await page.selectOption("#payMethod", "zero");
    await expect(page.locator("#forexInput")).toHaveValue("0");
    await expect.poll(abroad).toBeLessThan(withCard);
  });

  test("typing your own % switches to 'My own %' and is remembered", async ({ page }) => {
    await openHome(page);
    await openSettings(page);
    await page.fill("#forexInput", "1.5");
    await expect(page.locator("#payMethod")).toHaveValue("custom");
    await page.reload();
    await openSettings(page);
    await expect(page.locator("#payMethod")).toHaveValue("custom");
    await expect(page.locator("#forexInput")).toHaveValue("1.5");
    await page.selectOption("#payMethod", "cash");
    await expect(page.locator("#forexInput")).toHaveValue("2");
  });

  test("the breakdown names the payment method and shows paying tips", async ({ page }) => {
    await openHome(page, "/", { all: true });
    await openSettings(page);
    await page.selectOption("#payMethod", "forexcard");
    await card(page, ID).locator('[data-action="detail"]').click();
    await expect(page.locator("#detailBody")).toContainText("prepaid forex card");
    await expect(page.locator("#detailBody")).toContainText("Always pay in the local currency");
  });
});

test.describe("Indian bank offers", () => {
  test("the cashback is shown, and counted when switched on @mobile", async ({ page }) => {
    await withPriceData(page, addOffer());
    await openHome(page, "/", { all: true });
    const c = card(page, ID);
    const list = await page.evaluate((id) => window.PRICES.products.find((p) => p.id === id).variants[0].p.in.a, ID);
    await expect(c.locator(".price__val").first()).toHaveText(inr(list));
    const saving = await c.locator(".verdict").textContent();
    await c.locator('[data-action="detail"]').click();                                  // the offer is listed in the breakdown
    await expect(page.locator("#detailBody")).toContainText("Instant cashback with American Express, Axis Bank, ICICI Bank cards");
    await page.locator("#detailBody [data-close]").click();

    await openSettings(page);
    await page.locator("label.switch:has(#bankToggle)").click();
    await expect(page.locator("#settingsSum")).toContainText("bank offers on");
    await expect(c.locator(".price__val").first()).toHaveText(inr(list - 1000));
    await expect(c.locator(".price__sub").first()).toContainText("bank cashback");
    await expect(c.locator(".verdict")).not.toHaveText(saving);

    await c.locator('[data-action="detail"]').click();
    await expect(page.locator("#detailBody")).toContainText("With bank offer");
    await expect(page.locator("#detailBody")).toContainText("American Express, Axis Bank, ICICI Bank");
    await page.locator("#detailBody [data-close]").click();
    await expect(page.locator("#detailDialog")).toBeHidden();

    await page.reload();                                      // the choice is remembered
    await openHome(page, "/", { all: true });
    await openSettings(page);
    await expect(page.locator("#bankToggle")).toBeChecked();
    await expect(card(page, ID).locator(".price__val").first()).toHaveText(inr(list - 1000));
  });

  test("bank names from the store can't inject HTML", async ({ page }) => {
    await withPriceData(page, addOffer(['<img src=x data-x="1" onerror="window.__pwned=1">', "Axis Bank"]));
    await openHome(page, "/", { all: true });
    await openSettings(page);
    await page.locator("label.switch:has(#bankToggle)").click();
    await card(page, ID).locator('[data-action="detail"]').click();
    await expect(page.locator("#detailBody")).toContainText("<img src=x");     // shown as text
    await expect(page.locator("#detailBody img[data-x]")).toHaveCount(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  });
});

test.describe("price drops", () => {
  test("a 30-day low gets a badge and shows under 'Price drops'", async ({ page }) => {
    await withPriceData(page, (data) => {
      for (const p of data.products) for (const v of p.variants) for (const e of Object.values(v.p)) delete e.lo;
      const e = product(data).variants[0].p.in;
      e.lo = { d: 30, was: e.a + 5000 };
    });
    await openHome(page, "/", { all: true });
    await expect(card(page, ID).locator(".price__drop")).toContainText("Lowest in 30 days");
    await expect(page.locator('#moreSelect option[value="drops"]')).toHaveText(/\(1\)/);
    await page.selectOption("#moreSelect", "drops");
    await expect(page.locator("#grid .card")).toHaveCount(1);
    await expect(page.locator("#grid .card")).toHaveAttribute("data-id", ID);
  });

  test("no drops shows a friendly empty state", async ({ page }) => {
    await withPriceData(page, (data) => {
      for (const p of data.products) for (const v of p.variants) for (const e of Object.values(v.p)) delete e.lo;
    });
    await openHome(page);
    await page.selectOption("#moreSelect", "drops");
    await expect(page.locator("#empty")).toBeVisible();
    await expect(page.locator("#emptyTitle")).toHaveText("No price drops right now");
  });
});

test.describe("Telugu", () => {
  test("the language picker switches the page to Telugu, without reloading @mobile", async ({ page }) => {
    await openHome(page);
    await page.evaluate(() => { window.__sameDocument = true; });
    await page.selectOption("#langSelect", "te");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page.locator("h1")).toContainText("విదేశాల్లోనా, భారత్‌లోనా?");
    await expect(page.locator("#grid .card .price__flag").first()).toContainText("భారత్");
    await expect(page.locator('#chips .chip[data-cat="phone"]')).toContainText("ఫోన్లు");
    await expect(page.locator("#settingsBtn")).toContainText("సెట్టింగ్స్");
    await expect(page.locator("#search")).toHaveAttribute("placeholder", /వెతకండి/);
    expect(await page.evaluate(() => window.__sameDocument)).toBe(true);   // no page reload
    await page.locator("#grid .card [data-action=detail]").first().click();
    await expect(page.locator("#detailBody")).toContainText("ఎక్కడ అత్యంత చౌక?");
    await page.locator("#detailBody [data-close]").click();
    await expect(page).not.toHaveURL(/#p=/);
    await page.reload();                                                   // remembered
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page.locator("#langSelect")).toHaveValue("te");
  });
});

test.describe("Hindi", () => {
  test("the language button switches the page to Hindi and back, without reloading @mobile", async ({ page }) => {
    await openHome(page);
    await page.evaluate(() => { window.__sameDocument = true; });
    await page.selectOption("#langSelect", "hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.locator("h1")).toContainText("विदेश में या भारत में?");
    await expect(page.locator("#grid .card .price__flag").first()).toContainText("भारत");
    await expect(page.locator("#freshness")).toContainText("आधिकारिक स्टोर");
    await expect(page.locator('#chips .chip[data-cat="phone"]')).toContainText("फ़ोन");
    await expect(page.locator("#search")).toHaveAttribute("placeholder", /खोजें/);
    expect(await page.evaluate(() => window.__sameDocument)).toBe(true);   // no page reload

    await page.locator("#grid .card [data-action=detail]").first().click();
    await expect(page.locator("#detailBody")).toContainText("सबसे सस्ता कहाँ?");
    await page.locator("#detailBody [data-close]").click();
    await expect(page.locator("#detailDialog")).toBeHidden();
    await expect(page).not.toHaveURL(/#p=/);

    await page.reload();                                                   // remembered
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.locator("h1")).toContainText("विदेश");
    await expect(page.locator("#langSelect")).toHaveValue("hi");
    await page.selectOption("#langSelect", "en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("h1")).toContainText("abroad or in India?");
    await expect(page.locator("#grid .card .price__flag").first()).toContainText("India");
  });

  test("prices stay the same in both languages", async ({ page }) => {
    await openHome(page);
    const prices = () => page.locator("#grid .card .price__val").allTextContents();
    const en = await prices();
    await page.selectOption("#langSelect", "hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    expect(await prices()).toEqual(en);
    await page.selectOption("#langSelect", "te");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    expect(await prices()).toEqual(en);
  });
});

test.describe("buy now or wait?", () => {
  // The price bot writes v.w; the tests give iPhone 17 a known signal so they don't depend on today's history.
  async function withSignal(page, w) {
    await page.addInitScript((w) => {
      let P;
      Object.defineProperty(window, "PRICES", {
        configurable: true,
        get: () => P,
        set: (v) => { const p = v.products.find((x) => x.id === "iphone-17"); if (p) p.variants[0].w = w; P = v; },
      });
    }, w);
  }

  test("the breakdown says whether to wait, and why @mobile", async ({ page }) => {
    await withSignal(page, { lv: "wait", f: [
      { k: "above", since: "2026-11-26", by: 4000, on: "2026-12-03" },
      { k: "soon", brand: "Apple", line: "iPhones", months: [9], n: 2, when: "2027-09" },
      { k: "nope", junk: "<img src=x>" },                                   // unknown facts are ignored
    ] });
    await openHome(page, "/#p=iphone-17&v=256GB");
    const box = page.locator("#waitBox");
    await expect(box).toBeVisible();
    await expect(box).toHaveClass(/waitbox--wait/);
    await expect(box.locator(".waitbox__title")).toContainText("Buy now or wait?");
    await expect(box.locator(".waitbox__title b")).toHaveText("Consider waiting");
    await expect(box.locator("li")).toHaveCount(2);
    await expect(box.locator("li").nth(0)).toHaveText("The India price is ₹4,000 more than on 3 Dec 2026, the lowest since we started tracking it on 26 Nov 2026, so it may come down again.");
    await expect(box.locator("li").nth(1)).toContainText("Apple usually announces new iPhones in September: the next ones are likely in September 2027, about 2 months away.");
    await expect(box.locator("img")).toHaveCount(0);
  });

  test("it follows the language picker", async ({ page }) => {
    await withSignal(page, { lv: "buy", f: [{ k: "later", brand: "Apple", line: "iPhones", months: [9], n: 9, when: "2027-09" }] });
    await openHome(page, "/#p=iphone-17&v=256GB");
    await expect(page.locator("#waitBox .waitbox__title b")).toHaveText("Fine to buy now");
    await page.locator("#detailBody [data-close]").click();
    await page.selectOption("#langSelect", "hi");
    await page.goto("/#p=iphone-17&v=256GB");
    await expect(page.locator("#waitBox .waitbox__title b")).toHaveText("अभी खरीदना ठीक है");
    await expect(page.locator("#waitBox li")).toContainText("सितंबर 2027");
  });

  test("no signal, no box", async ({ page }) => {
    await withSignal(page, undefined);
    await openHome(page, "/#p=iphone-17&v=256GB");
    await expect(page.locator("#detailDialog")).toBeVisible();
    await expect(page.locator("#waitBox")).toHaveCount(0);
  });
});

test.describe("price-drop alerts", () => {
  test("the breakdown links to the product's alert sign-up, which explains the feed @mobile", async ({ page }) => {
    await openHome(page, "/#p=iphone-17&v=256GB");
    const link = page.locator(".alertlink a");
    await expect(link).toHaveText("🔔 Get an alert when the price drops");
    await expect(link).toHaveAttribute("href", "p/iphone-17/#alerts");
    await link.click();
    await expect(page.locator("#alerts")).toHaveText("Get an alert when the price drops");
    await expect(page.locator("a[href='/p/iphone-17/feed.xml']")).toBeVisible();
    await page.locator("a[href='/drops/']").first().click();
    await expect(page.locator("h1")).toHaveText("Price drops");
    await expect(page.locator("a[href='/drops.xml']")).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(wide).toBe(false);
  });

  test("feeds are served as valid Atom", async ({ page, request }) => {
    for (const path of ["/drops.xml", "/p/iphone-17/feed.xml"]) {
      const res = await request.get(path);
      expect(res.ok(), path).toBe(true);
      const xml = await res.text();
      expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom">');
      await page.goto("/");
      const ok = await page.evaluate((x) => !new DOMParser().parseFromString(x, "application/xml").querySelector("parsererror"), xml);
      expect(ok, path).toBe(true);
    }
  });

  test("the alert link is translated", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("pb:lang", JSON.stringify("hi")));
    await openHome(page, "/#p=iphone-17&v=256GB");
    await expect(page.locator(".alertlink a")).toHaveText("🔔 कीमत गिरने पर सूचना पाएँ");
  });
});

test.describe("product photo", () => {
  test("clicking the photo opens the full breakdown @mobile", async ({ page }) => {
    await openHome(page);
    const first = page.locator("#grid .card").first();
    const name = await first.locator(".card__name").textContent();
    await first.locator(".media").click();
    await expect(page.locator("#detailDialog")).toBeVisible();
    await expect(page.locator("#detailTitle")).toHaveText(name);
  });

  test("not-sold-in-India cards have no breakdown, so their photo isn't clickable", async ({ page }) => {
    await openHome(page);
    await page.locator('[data-cat="notinindia"]').first().click();
    const c = page.locator("#grid .card--abroad").first();
    await expect(c).toBeVisible();
    await expect(c.locator(".media[data-action]")).toHaveCount(0);
  });
});

test.describe("alert and price-drop pages match the site", () => {
  test("the alert address can be copied @mobile", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => { window.copied = t; return Promise.resolve(); } } });
    });
    await page.goto("/p/iphone-17/#alerts");
    const btn = page.locator(".alertbox [data-copy]");
    await btn.click();
    await expect(btn).toHaveText("✓ Copied");
    expect(await page.evaluate(() => window.copied)).toBe("https://pricebridge.co.in/p/iphone-17/feed.xml");
  });

  test("they have the site's menu, dark mode and a readable current tab @mobile", async ({ page }) => {
    await page.goto("/drops/");
    await expect(page.locator(".section-tabs a")).toHaveCount(8);
    const before = await page.locator("html").getAttribute("data-theme");
    await page.click("#themeToggle");
    const after = await page.locator("html").getAttribute("data-theme");
    expect(after).not.toBe(before);
    await page.goto("/trip/");                                                  // the choice carries over
    await expect(page.locator("html")).toHaveAttribute("data-theme", after);
    await expect(page.locator(".section-tabs a[aria-current=page]")).toHaveText("✈️ Trip guides");
    await expect(page.locator(".section-tabs a[aria-current=page]")).toHaveCSS("color", "rgb(255, 255, 255)");
    for (const path of ["/drops/", "/p/iphone-17/", "/p/gold/", "/p/silver/"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), path).toBe(false);
    }
  });
});

test("a product page shows a few countries first, and the rest on a click @mobile", async ({ page }) => {
  await page.goto("/p/galaxy-watch-9/");
  const rows = page.locator(".gen table tr:visible");
  await expect(rows).toHaveCount(6);                                            // heading, India and the 4 cheapest
  const btn = page.locator("[data-more]");
  await expect(btn).toHaveText(/^Show \d+ more countries$/);
  await btn.click();
  expect(await rows.count()).toBeGreaterThan(10);
  await expect(btn).toHaveText("Show less");
  await btn.click();
  await expect(rows).toHaveCount(6);

  const text = page.locator("details.more", { has: page.locator("h3") }), h3 = text.locator("h3").first();
  await expect(h3).toBeHidden();
  await text.locator("summary").click();
  await expect(h3).toBeVisible();
});

test.describe("country lists show 4, then Show more", () => {
  test("the breakdown's ranking @mobile", async ({ page }) => {
    await openHome(page, "/#p=iphone-17&v=256GB");
    const abroad = page.locator("#detailBody .breakdown--rank .rank:not(.is-india):visible");
    const all = await page.locator("#detailBody .breakdown--rank .rank:not(.is-india)").count();
    await expect(abroad).toHaveCount(4);
    await expect(page.locator("#detailBody .rank.is-india")).toBeVisible();       // India's place always shows
    const btn = page.locator("#detailBody [data-foldbtn]");
    await expect(btn).toHaveText(`Show ${all - 4} more countries`);
    await btn.click();
    await expect(abroad).toHaveCount(all);
    await abroad.last().click();                                                  // picking a country keeps the list open
    await expect(abroad).toHaveCount(all);
    await btn.click();
    await expect(abroad).toHaveCount(5);                                          // the 4 cheapest and the one picked
    await expect(page.locator("#detailBody .rank.is-sel")).toBeVisible();
  });

  test("the tax rules table", async ({ page }) => {
    await openHome(page);
    const rows = page.locator("#rulesTable tbody tr:visible");
    await expect(rows).toHaveCount(5);                                            // India and 4 countries
    await page.click("#rulesMore button");
    await expect(rows).toHaveCount(19);
  });

  test("the side-by-side table never hides the cheapest country", async ({ page }) => {
    await openHome(page);
    for (const id of await page.locator("#grid .card").evaluateAll((cs) => cs.slice(0, 2).map((c) => c.dataset.id))) {
      await card(page, id).locator('[data-action="detail"]').click();
      await page.locator('#detailBody [data-act="compare"]').click();
      await page.locator("#detailBody [data-close]").click();
    }
    await page.click("#trayCompare");
    const rows = page.locator("#compareBody tbody tr:visible");
    await expect(rows).toHaveCount(6);                                            // India, 4 countries, best saving
    await expect(page.locator("#compareBody td.is-good:visible", { hasText: "★" })).toHaveCount(2);
    await page.click("#compareBody [data-foldbtn]");
    expect(await rows.count()).toBeGreaterThan(6);
  });

  test("trip guides, gold, silver and forex pages @mobile", async ({ page }) => {
    await page.goto("/trip/");
    await expect(page.locator(".gen li:visible")).toHaveCount(4);
    await page.locator("details.more summary").click();
    await expect(page.locator(".gen li:visible")).toHaveCount(18);
    for (const m of ["gold", "silver"]) {
      await page.goto(`/p/${m}/`);
      await expect(page.locator(".gen table tr:visible")).toHaveCount(6);         // heading, India and 4 countries
      await page.click("[data-more]");
      expect(await page.locator(".gen table tr:visible").count()).toBeGreaterThan(15);
    }
    await page.goto("/forex.html");
    const tips = page.locator("article:visible h3", { hasText: "Forex card for" });
    await expect(tips).toHaveCount(4);
    await page.locator(".tips-more summary").click();
    await expect(tips).toHaveCount(9);
  });
});

test.describe("affiliate links", () => {
  // Serve affiliate.js with a made-up link format, the way it looks once an account is connected.
  const switchOn = (page) => page.route(/\/affiliate\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    let body = (await res.text()).replace(/^    link: ".*",$/m, '    link: "https://go.example.com/?id=1&url={url}",');
    expect(body).toContain("go.example.com");
    body = body.replace("stores: [", 'stores: [{ name: "Apple", host: "www.apple.com", path: "/in/" },');   // a store with sizes and a bank offer
    await route.fulfill({ response: res, body });
  });
  const seen = async (page) => {                        // every card, every country in the breakdown, and the message to a friend
    await openHome(page, "/", { all: true });
    const grid = await page.locator("#grid").innerText();
    await page.goto(`/#p=${ID}&v=256GB`);
    await page.reload();
    await expect(page.locator(".breakdown__title", { hasText: "Price sources" })).toBeVisible();
    return { grid, ranks: await page.locator(".rank").allInnerTexts() };
  };

  test("every India store gets the same button, unless its last check failed @mobile", async ({ page }) => {
    await withPriceData(page, (data) => { product(data, "ps-vr2").variants[0].p.in.stale = true; });
    for (const [id, site] of [["iphone-17", "apple.com"], ["dji-osmo-pocket-3", "videolinks.com"]]) {     // could be paid / never paid
      await page.goto(`/#p=${id}`);
      await page.reload();
      const box = page.locator(".breakdown", { hasText: "Buying in India" });
      await expect(box.locator("[data-store]")).toHaveText(`See it on ${site} ↗`);
      await expect(box.locator("[data-store]")).toHaveAttribute("href", new RegExp(`^https://(www\\.)?${site.replace(".", "\\.")}/`));
      const [btn, wide] = [await box.locator("[data-store]").boundingBox(), page.viewportSize().width];
      expect(btn.x + btn.width).toBeLessThanOrEqual(wide);
    }
    await page.goto("/#p=ps-vr2");
    await page.reload();
    await expect(page.locator(".breakdown", { hasText: "Buying in India" })).toBeVisible();
    await expect(page.locator("[data-store]")).toHaveCount(0);
  });

  test("as published: only Dyson and Ultrahuman links are paid, and each says so @mobile", async ({ page }) => {
    const paid = page.locator("a[href*='linksredirect.com']");
    for (const [id, shop] of [["dyson-v8-cyclone", "https://www.dyson.in/"], ["ultrahuman-ring", "https://www.ultrahuman.com/in/"]]) {
      await page.goto(`/#p=${id}`);
      await page.reload();
      await expect(page.locator("[data-store]")).toBeVisible();
      const href = await page.locator("[data-store]").getAttribute("href");
      expect(href.startsWith("https://linksredirect.com/?cid=346724&source=linkkit&url=" + encodeURIComponent(shop))).toBe(true);
      await expect(page.locator("[data-store]")).toHaveAttribute("rel", "noopener sponsored nofollow");
      await expect(page.locator("[data-affiliate]")).toHaveCount(await paid.count());
      if (id === "ultrahuman-ring") await expect(page.locator("a[href*='linksredirect.com']:not([href*='%2Fin%2F'])")).not.toHaveCount(0);   // abroad too
      await expect(page.getByText("we may earn a commission")).toBeVisible();
    }
    await page.goto(`/#p=${ID}`);
    await page.reload();
    await expect(page.locator("[data-store]")).toHaveAttribute("href", /^https:\/\/www\.apple\.com\/in\//);
    await expect(paid).toHaveCount(0);
    await expect(page.locator("[data-affiliate]")).toHaveCount(0);
  });

  test("trip guides: travel links are labelled and fit the screen @mobile", async ({ page }) => {
    await page.goto("/trip/dubai/");
    const box = page.locator(".travelbox"), links = box.locator("a[target='_blank']");
    await expect(links).toHaveCount(2);
    await expect(box.locator("[data-affiliate]")).toHaveCount(2);
    await expect(links.first()).toHaveAttribute("href", /^https:\/\/linksredirect\.com\/\?cid=346724&source=linkkit&url=https%3A%2F%2Fwww\.airalo\.com%2Funited-arab-emirates-esim$/);
    await expect(box.locator("a[href='/disclosure.html']")).toBeVisible();
    const b = await box.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width);
  });

  test("switched on: labelled, explained, and nothing else on the page changes @mobile", async ({ page, context }) => {
    test.setTimeout(60000);
    const other = await context.newPage();
    await other.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
    await other.route(/\/affiliate\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace(/^    link: ".*",$/m, '    link: "",') });
    });
    const plain = await seen(other);
    await expect(other.locator("[data-affiliate]")).toHaveCount(0);
    await other.close();

    await withPriceData(page, addOffer());
    await switchOn(page);
    const paid = await seen(page);
    expect(paid.ranks).toEqual(plain.ranks);                                    // same countries, order and sums
    expect(paid.grid.replace(/\s+/g, " ")).toBe(plain.grid.replace(/\s+/g, " "));

    const links = page.locator("a[href^='https://go.example.com/']");
    expect(await links.count()).toBeGreaterThan(0);
    await expect(page.locator("[data-affiliate]")).toHaveCount(await links.count());   // every one is labelled
    await expect(page.locator("[data-store]")).toHaveAttribute("href", /^https:\/\/go\.example\.com\//);
    await expect(links.first()).toHaveAttribute("rel", "noopener sponsored nofollow");
    expect(await links.first().getAttribute("href")).toMatch(/^https:\/\/go\.example\.com\/\?id=1&url=https%3A%2F%2Fwww\.apple\.com%2Fin%2F/);
    await expect(page.getByText("we may earn a commission")).toBeVisible();
    await expect(page.locator("a[href='disclosure.html']", { hasText: "How we make money" }).first()).toBeVisible();
  });
});
