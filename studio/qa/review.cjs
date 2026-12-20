const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      hasTouch: true,
    });
    const site = "http://127.0.0.1:3120";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.setDefaultTimeout(6500);
    const shot = async (name) => {
      await page.waitForTimeout(350);
      await page.screenshot({
        path: "studio/qa/" + name + ".jpg",
        quality: 91,
      });
      console.log(name, await page.evaluate(() => document.body.scrollWidth));
    };
    const top = async (selector) =>
      page
        .locator(selector)
        .first()
        .evaluate((el) =>
          el.scrollIntoView({ block: "start", behavior: "instant" }),
        );
    await page.goto(site);
    await page.locator(".film video").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await shot("movil-cronos");
    assert.equal(await page.locator(".card").count(), 23);
    await page.locator(".film .playback").click();
    await page.waitForFunction(
      () => document.querySelector("video").currentTime > 0.1,
    );
    console.log(
      await page
        .locator(".film video")
        .evaluate((v) => [v.currentSrc, v.duration]),
    );
    await page.locator(".film .playback").click();
    await page.getByLabel("Vehículo siguiente").click();
    await shot("movil-titano");
    await top(".makes");
    await shot("marcas-stock");
    await page.locator(".cardButton").first().click();
    await shot("ficha-s10");
    await page.locator(".thumbs button").last().click();
    assert.match(
      await page.locator(".fullShot img").getAttribute("src"),
      /4425-3/,
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "0 km", exact: true }).click();
    assert.equal(await page.locator(".card").count(), 2);
    await page.locator(".cardButton").first().click();
    await shot("titano");
    await page.keyboard.press("Escape");
    await page.goto(site + "/gestion#vehiculos");
    await page.locator(".entry").first().click();
    await shot("editor");
    await page.locator("input[name=km]").fill("15200");
    await page.locator("input[name=price]").fill("34500000");
    await page
      .locator("dialog form")
      .first()
      .locator("button.btn")
      .last()
      .click();
    await page.goto(site);
    await page.locator(".card").first().getByText("15.200 km").waitFor();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await shot("portal-cronos");
    await top(".selection");
    await shot("destacados");
    await page.goto(site + "/gestion");
    await shot("gestion");
    await page.goto(site + "/gestion#vehiculos");
    await page.locator(".entry").first().click();
    await shot("trabajos");
    console.log("Errors", errors);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
