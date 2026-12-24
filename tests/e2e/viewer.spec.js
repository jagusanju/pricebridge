// The full-screen photo viewer opened from the breakdown's photo.
const { test, expect, openHome, png } = require("./helpers");

const HOST = "https://img.example.com/";
// iPhone 17 with a main photo and extra angles; `broken` ones fail to load
async function withAngles(page, extra, broken = [], photo = { contentType: "image/png", body: png(300, 300, [60, 60, 240, 240]) }) {
  await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch(), text = await res.text();
    const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
    const p = data.products.find((x) => x.id === "iphone-17");
    p.image = `${HOST}main.png`; p.photos = extra;
    await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
  });
  await page.route(`${HOST}**`, (route) => (broken.some((b) => route.request().url().endsWith(b)) ? route.abort()
    : route.fulfill({ ...photo, headers: { "Access-Control-Allow-Origin": "*" } })));
  await openHome(page, "/#p=iphone-17");
  await page.locator("#detailBody .media__zoom").click();
  await expect(page.locator("#viewerDialog")).toBeVisible();
}
const shown = (page) => page.locator(".viewer__img");
const transform = (page) => shown(page).evaluate((el) => el.style.transform);

test("the breakdown's photo opens full screen, steps through the angles and closes @mobile", async ({ page }) => {
  await withAngles(page, [`${HOST}back.png`, `${HOST}side.png`]);
  await expect(shown(page)).toHaveAttribute("src", /main\.png$/);
  await expect(page.locator(".viewer__count")).toHaveText("1 / 3");
  const [photo, stage] = await Promise.all([shown(page), page.locator(".viewer__stage")].map((l) => l.boundingBox()));
  expect(photo.height).toBeLessThanOrEqual(stage.height);                         // the whole photo fits
  await page.locator(".viewer__next").click();
  await expect(shown(page)).toHaveAttribute("src", /back\.png$/);
  await page.keyboard.press("ArrowRight");
  await expect(shown(page)).toHaveAttribute("src", /side\.png$/);
  await page.locator(".viewer__next").click();                                    // round to the first again
  await expect(page.locator(".viewer__count")).toHaveText("1 / 3");
  await page.locator(".viewer__thumbs button").nth(1).click();
  await expect(page.locator('.viewer__thumbs [aria-current="true"]')).toHaveAttribute("data-i", "1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#viewerDialog")).toBeHidden();
  await expect(page.locator("#detailDialog")).toBeVisible();                      // back in the breakdown
  expect(page.url()).toContain("#p=iphone-17");
});

test("the photo tilts with the mouse, and zooms and pans", async ({ page }) => {
  await withAngles(page, []);
  await expect(page.locator(".viewer__next")).toBeHidden();                       // only one photo
  await expect.poll(() => shown(page).evaluate((el) => el.naturalWidth)).toBe(300);
  const box = await page.locator(".viewer__stage").boundingBox();
  const at = (x, y) => page.mouse.move(box.x + box.width * x, box.y + box.height * y);
  await at(0.9, 0.5);
  expect(await transform(page)).toMatch(/rotateY\(1[0-6]\.\d+deg\)/);
  await at(0.1, 0.5);
  expect(await transform(page)).toMatch(/rotateY\(-1[0-6]\.\d+deg\)/);
  await page.locator(".viewer__zoom").click();
  expect(await transform(page)).toContain("scale(2.5) rotateX(0deg) rotateY(0deg)");
  await at(0.5, 0.5); await page.mouse.down(); await at(0.6, 0.5); await page.mouse.up();
  expect(await transform(page)).toMatch(/translate\([1-9][\d.]*px, 0px\)/);
  await page.locator(".viewer__zoom").click();
  expect(await transform(page)).toContain("translate(0px, 0px) scale(1)");
  await at(0.5, 0.5); await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  expect(await transform(page)).toContain("scale(2.5)");
});

test("a finger swipe changes the photo", async ({ page }) => {
  await withAngles(page, [`${HOST}back.png`]);
  await page.locator(".viewer__stage").evaluate((el) => {
    const r = el.getBoundingClientRect(), y = r.top + r.height / 2;
    el.setPointerCapture = () => {};
    const send = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", clientX: x, clientY: y, bubbles: true, cancelable: true }));
    send("pointerdown", 300); send("pointermove", 200); send("pointerup", 150);
  });
  await expect(shown(page)).toHaveAttribute("src", /back\.png$/);
});

test("with reduced motion the photo stays still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withAngles(page, []);
  const box = await page.locator(".viewer__stage").boundingBox();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.2);
  expect(await transform(page)).toContain("rotateX(0deg) rotateY(0deg)");
});

test("photos that fail or aren't https links are left out", async ({ page }) => {
  await withAngles(page, [`${HOST}gone.png`, "javascript:alert(1)", 5, `${HOST}side.png`], ["gone.png"]);
  await expect(page.locator(".viewer__thumbs button")).toHaveCount(2);
  await expect(page.locator(".viewer__count")).toHaveText("1 / 2");
  await page.locator(".viewer__next").click();
  await expect(shown(page)).toHaveAttribute("src", /side\.png$/);
});

test("a photo's near-white background blends into the page, so no box shows around it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });                           // no fade-in while the colours are read
  // like Apple's photos: a #f5f5f7 panel behind the product
  await withAngles(page, [], [], { contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#f5f5f7"/><rect x="60" y="60" width="180" height="180" fill="#222"/></svg>' });
  await expect.poll(() => shown(page).evaluate((el) => el.naturalWidth)).toBe(300);
  const photo = await shown(page).boundingBox();
  const colour = async (x, y) => (await page.screenshot({ clip: { x, y, width: 4, height: 4 } })).toString("base64");
  const side = Math.min(photo.width, photo.height);                               // the square photo, centred in its box
  const left = photo.x + (photo.width - side) / 2, y = photo.y + photo.height / 2;
  expect(await colour(left + side * 0.05, y)).toBe(await colour(left - 40, y));   // the photo's margin = the page beside it
});

test("no photo, no full-screen button", async ({ page }) => {
  await openHome(page, "/#p=iphone-17");                                          // outside photos are blocked in tests
  await expect(page.locator("#detailBody .media--sheet > img")).toHaveCount(0);
  await expect(page.locator("#detailBody .media__zoom")).toBeHidden();
});

// iPhone 17 with this 3D link, in the breakdown
async function with3d(page, view3d, hash = "/#p=iphone-17") {
  await page.route(/\/prices\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch(), text = await res.text();
    const data = JSON.parse(text.slice(text.indexOf("window.PRICES = ") + 16).trim().replace(/;$/, ""));
    data.products.find((x) => x.id === "iphone-17").view3d = view3d;
    await route.fulfill({ response: res, body: `window.PRICES = ${JSON.stringify(data)};\n` });
  });
  await openHome(page, hash);
  await expect(page.locator("#detailBody #detailTitle")).toBeVisible();
}

test("the breakdown links to the brand's own 3D view in a new tab @mobile", async ({ page }) => {
  await with3d(page, "https://www.apple.com/in/iphone-17/#product-gallery");
  const link = page.locator("#detailBody .view3d");
  await expect(link).toContainText("View in 3D on Apple's site");
  await expect(link).toHaveAttribute("href", "https://www.apple.com/in/iphone-17/#product-gallery");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener");
  const [a, box] = await Promise.all([link, page.locator("#detailBody")].map((l) => l.boundingBox()));
  expect(a.x).toBeGreaterThanOrEqual(box.x);
  expect(a.x + a.width).toBeLessThanOrEqual(box.x + box.width);
});

test("no 3D link without a safe address", async ({ page }) => {
  await with3d(page, "javascript:alert(1)");
  await expect(page.locator("#detailBody .view3d")).toHaveCount(0);
});
