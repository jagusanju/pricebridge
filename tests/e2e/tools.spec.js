// Check a price (check.html), customs checker (customs.html), "ask someone abroad" in the trip basket,
// and the Hindi and Telugu product pages.
const { test, expect, inr, rupees, openHome, openSettings } = require("./helpers");

const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

// Put the product that's open into the trip basket, and wait until it has fully closed
async function addOpenProduct(page, count) {
  await page.locator('#detailBody [data-act="basket"]').click();
  await expect(page.locator("#basketCount")).toHaveText(String(count));
  await page.locator("#detailBody [data-close]").click();
  await expect(page.locator("#detailDialog")).toBeHidden();
  await expect(page).not.toHaveURL(/#p=/);
}

test.describe("check a price", () => {
  test("works out a US price and compares it with India @mobile", async ({ page }) => {
    await page.goto("/check.html");
    await expect(page.locator("#ckVerdict")).toContainText("Type the price you saw");
    await page.selectOption("#ckCountry", "us");
    await page.selectOption("#ckRegion", "OR");                                   // Oregon: no sales tax
    await page.fill("#ckPrice", "1,000");
    await page.selectOption("#ckPay", { index: 0 });
    const want = await page.evaluate(() => {
      const C = window.PB_CALC, fee = C.D.paymentMethods.filter((m) => m.fee !== null)[0].fee;
      const x = (1000 * C.fx.INR / C.fx.USD) * (1 + fee / 100);
      return x + Math.max(0, x - 75000) * 0.385;
    });
    await expect(page.locator("#ckResult .row--total")).toContainText(inr(want));
    await page.fill("#ckIndia", String(Math.round(want) + 10000));
    await expect(page.locator("#ckVerdict")).toContainText("saved by buying in the US");
    await page.fill("#ckIndia", "50000");
    await expect(page.locator("#ckVerdict")).toContainText("cheaper in India");
    expect(await noSideScroll(page)).toBe(true);
  });

  test("gives the same answer as the product page on the main site", async ({ page }) => {
    await openHome(page);
    const { local, india, region } = await page.evaluate(() => {
      const p = window.PRICES.products.find((x) => x.id === "airpods-pro-3").variants[0].p;
      return { local: p.us.a, india: p.in.a, region: "CA" };
    });
    await page.goto(`/check.html#cc=us&p=${local}&in=${india}&r=${region}`);
    const total = rupees(await page.locator("#ckResult .row--total span").last().textContent());
    await page.goto("/#p=airpods-pro-3&c=us");
    await page.reload();
    await expect(page.locator("#detailBody .row--total").first()).toContainText(inr(total));
  });

  test("TVs, laptops, drones and gold follow their own customs rules", async ({ page }) => {
    await page.goto("/check.html#cc=ae&p=8000");
    const duty = page.locator("#ckResult .row", { hasText: "Customs duty" });
    await expect(duty).toContainText("above ₹75,000");
    await page.selectOption("#ckKind", "laptop");
    await expect(duty).toContainText("₹0");
    await page.selectOption("#ckKind", "tv");
    await expect(duty).toContainText("TVs get no allowance");
    await page.selectOption("#ckKind", "drone");
    await expect(page.locator("#ckVerdict")).toContainText("Don't buy it abroad");
    await expect(page.locator("#ckShare")).toBeHidden();
    await page.selectOption("#ckKind", "gold");
    await expect(page.locator("#ckVerdict a").first()).toHaveAttribute("href", "gold.html");
  });

  test("a shared link fills the form in, and a bad one does no harm", async ({ page }) => {
    await page.goto("/check.html#cc=sg&p=500&in=40000");
    await expect(page.locator("#ckPrice")).toHaveValue("500");
    const share = decodeURIComponent(await page.locator("#ckWhatsApp").getAttribute("href"));
    expect(share).toContain("/check.html#cc=sg&p=500&in=40000");
    expect(share).toContain("₹");
    await page.goto("/check.html#cc=%3Cimg%20src%3Dx%3E&p=%3Cb%3E&k=__proto__");
    await page.reload();
    await expect(page.locator("#ckVerdict")).toContainText("Type the price you saw");
    await page.goto("/check.html#cc=us&p=-5&in=1e99&k=__proto__&r=%3Cb%3E");
    await page.reload();
    await expect(page.locator("#ckPrice")).toHaveValue("");
    await expect(page.locator("#ckRegion")).toHaveValue("CA");
  });
});

test.describe("customs checker", () => {
  const bag = (page, items, who = {}) => page.evaluate(([i, w]) => window.PB_CUSTOMS.check(i, { type: "resident", adult: true, stay: "0", ...w }), [items, who]);

  test("adds up a bag typed in by hand and remembers it @mobile", async ({ page }) => {
    await page.goto("/customs.html");
    await expect(page.locator("#cuResult")).toContainText("Add what's in your bag");
    await page.locator(".cu-v").first().fill("60,000");
    await expect(page.locator("#cuVerdict")).toContainText("Nothing to pay");
    await page.locator(".cu-v").nth(1).fill("25000");
    await expect(page.locator("#cuVerdict")).toContainText("₹3,850 duty");         // 38.5% of ₹10,000
    await expect(page.locator("#cuVerdict")).toContainText("Red Channel");
    await page.click("#cuAdd");
    await page.locator(".cu-type").last().selectOption("drone");
    await expect(page.locator("#cuVerdict")).toContainText("Don't bring the banned item");
    await page.reload();
    await expect(page.locator(".cu-item")).toHaveCount(3);
    await expect(page.locator(".cu-line").last()).toContainText("Banned");
    await page.getByRole("button", { name: "Remove item 3" }).click();
    await expect(page.locator("#cuVerdict")).toContainText("₹3,850 duty");
    expect(await noSideScroll(page)).toBe(true);
  });

  test("applies the Baggage Rules 2026", async ({ page }) => {
    await page.goto("/customs.html");
    const phone = { t: "phone", v: 80000 };
    expect((await bag(page, [phone])).duty).toBeCloseTo(1925);
    expect((await bag(page, [phone], { type: "tourist" })).duty).toBeCloseTo(21175);           // ₹25,000 allowance
    expect((await bag(page, [phone], { land: true })).duty).toBeCloseTo(30800);                // none by land
    expect((await bag(page, [{ t: "tv", v: 40000 }])).duty).toBeCloseTo(15400);                // no allowance for TVs
    expect((await bag(page, [{ t: "laptop", v: 200000 }])).duty).toBe(0);                      // one new laptop is free…
    expect((await bag(page, [{ t: "laptop", v: 200000 }], { adult: false })).duty).toBeCloseTo(48125);   // …for adults
    expect((await bag(page, [{ t: "laptop", v: 90000 }, { t: "laptop", v: 200000 }])).duty).toBeCloseTo(5775);   // the second counts
    const wine = await bag(page, [{ t: "alcohol", v: 9000, q: 3 }]);
    expect([wine.pool, wine.extra, wine.red]).toEqual([6000, true, true]);                    // 2 of the 3 litres
    const level = async (item, who) => (await bag(page, [item], who)).lines[0].level;
    expect(await level({ t: "alcohol", v: 5000, q: 2 })).toBe("ok");
    expect(await level({ t: "cigarettes", v: 1000, q: 101 })).toBe("pay");
    expect(await level({ t: "jewellery", q: 20 }, { stay: "12" })).toBe("ok");
    expect(await level({ t: "jewellery", q: 30 }, { stay: "12" })).toBe("declare");
    expect(await level({ t: "jewellery", q: 40 }, { stay: "12", woman: true })).toBe("ok");
    expect(await level({ t: "jewellery", q: 10 })).toBe("declare");
    expect(await level({ t: "cash", q: 5000 })).toBe("ok");
    expect(await level({ t: "cash", q: 5001 })).toBe("declare");
    for (const t of ["vape", "drone", "satphone", "gun"]) expect(await level({ t }), t).toBe("no");
  });
});

test.describe("customs duty on the main page", () => {
  // The catalog's "customs" mark reaches prices.js with the next price run, so these tests add it themselves.
  const mark = (page) => page.addInitScript(() => {
    let data;
    Object.defineProperty(window, "PRICES", { get: () => data, set: (v) => {
      for (const p of v.products) p.customs = p.id === "lg-oled-c6" ? "tv" : p.id === "macbook-air" ? "laptop" : p.customs;
      data = v;
    } });
  });

  test("TVs pay on the full price and one laptop is free", async ({ page }) => {
    await mark(page);
    await openHome(page);
    await openSettings(page);
    if (!(await page.locator("#customsToggle").isChecked())) await page.locator("label.switch:has(#customsToggle)").click();
    const duty = page.locator("#detailBody .row", { hasText: "Customs duty" });
    await page.goto("/#p=macbook-air&c=us");
    await expect(duty).toContainText("₹0");
    await addOpenProduct(page, 1);
    await page.goto("/#p=lg-oled-c6&c=us");
    await expect(duty).toContainText("TVs get no allowance");
    const rows = await page.locator("#detailBody .row").allTextContents();
    const rs = (want) => rupees(rows.find((r) => r.startsWith(want)).split("₹").pop());
    expect(rs("Customs duty") / rs("In rupees")).toBeCloseTo(0.385, 3);
    await addOpenProduct(page, 2);
    await page.click("#basketBtn");
    await expect(page.locator("#basketBody")).toContainText("New laptops, duty-free");
    await expect(page.locator("#basketBody")).toContainText("not for TVs");
  });
});

test.describe("ask someone abroad", () => {
  async function basketWith(page, links) {
    for (const [i, link] of links.entries()) {
      await page.goto(`/#p=${link}`);
      await addOpenProduct(page, i + 1);
    }
    await page.click("#basketBtn");
    await page.locator("#askBox summary").click();
  }

  test("writes a message for the right country, which can be changed and sent @mobile", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => { window.copied = t; return Promise.resolve(); } } });
    });
    await basketWith(page, ["airpods-pro-3&c=us", "airtag&c=ae"]);
    const text = page.locator("#askText");
    await expect(text).toHaveValue(/AirPods Pro 3/);
    await expect(text).not.toHaveValue(/AirTag/);
    const us = await page.evaluate(() => window.PRICES.products.find((p) => p.id === "airpods-pro-3").variants[0].p.us);
    expect(await text.inputValue()).toContain(`$${us.a}`);
    expect(await text.inputValue()).toContain(us.s);
    expect(await text.inputValue()).toContain("in the US");
    expect(await noSideScroll(page)).toBe(true);
    await page.selectOption("#askCc", "ae");
    await expect(text).toHaveValue(/AirTag/);                                       // still open, on the other country
    await text.fill("Hi & hello");
    await expect(page.locator("#askSend")).toHaveAttribute("href", "https://wa.me/?text=Hi%20%26%20hello");
    await page.click("[data-askcopy]");
    await expect(page.locator("[data-askcopy]")).toHaveText("✓ Message copied");
    expect(await page.evaluate(() => window.copied)).toBe("Hi & hello");
  });

  test("the price limit is where buying there stops being cheaper than India", async ({ page }) => {
    await basketWith(page, ["airpods-pro-3&c=ae"]);
    const said = await page.locator("#askText").inputValue();
    const { local, india, rate, fees } = await page.evaluate(() => {
      const p = window.PRICES.products.find((x) => x.id === "airpods-pro-3").variants[0].p, fx = window.PRICES.fx;
      return { local: p.ae.a, india: p.in.a, rate: fx.INR / fx.AED, fees: window.PRICE_DATA.paymentMethods.map((m) => m.fee) };
    });
    // no tourist refund: whoever lives there can't claim it
    const limits = fees.filter((f) => f !== null).map((f) => Math.floor(india / (rate * (1 + f / 100))));
    const m = /Worth it up to: AED ([\d,]+)/.exec(said);
    if (m) expect(limits).toContain(rupees(m[1]));
    else expect(Math.max(...limits)).toBeLessThanOrEqual(local * 1.05);
  });
});

test.describe("Hindi and Telugu pages", () => {
  for (const [lang, more, less] of [["hi", "और देश दिखाएँ", "कम दिखाएँ"], ["te", "దేశాలు చూపించు", "తక్కువ చూపించు"]]) {
    test(`/${lang}/ product page reads well and opens the app in that language @mobile`, async ({ page }) => {
      await page.goto(`/${lang}/`);
      await page.locator(`a[href="/${lang}/p/iphone-17/"]`).click();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const btn = page.locator("[data-more]");
      await expect(btn).toContainText(more);
      const before = await page.locator("table tr:visible").count();
      await btn.click();
      await expect(btn).toHaveText(less);
      expect(await page.locator("table tr:visible").count()).toBeGreaterThan(before);
      expect(await noSideScroll(page)).toBe(true);
      await page.locator(`a.btn--primary[href^="/?lang=${lang}"]`).click();
      await expect(page.locator("#detailDialog, dialog[open]").first()).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("#langSelect")).toHaveValue(lang);
      expect(page.url()).not.toContain("lang=");
    });
  }
});
