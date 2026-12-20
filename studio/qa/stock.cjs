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
    await page.goto("http://127.0.0.1:3120/");
    await page.locator(".film").waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [
      320, 360, 390, 601, 768, 801, 900, 970, 1024, 1280, 1480,
    ]) {
      await page.setViewportSize({ width, height: 834 });
      const issues = await page.evaluate(() => [
        document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        ...[
          ...new Set(
            [
              ...document.querySelectorAll(
                ".card, .intro, .makes,.priceRow,.stockTop,.controls,header",
              ),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 2)
              .map((el) => el.className),
          ),
        ],
      ]);
      console.log(width, issues);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [i, item] of require("../../app/catalog.json").entries()) {
      const card = page.locator(".card").nth(i);
      const msg = new URL(
        await card.locator("a").getAttribute("href"),
      ).searchParams.get("text");
      assert.ok(msg.includes(item.name));
      if (item.year) assert.ok(msg.includes(String(item.year)));
      await card.locator(".cardButton").click();
      const detail = page.locator(".detail");
      if (item.note) assert.ok((await detail.innerText()).includes(item.note));
      for (let n = 0; n < 3; n++) {
        await detail.locator(".thumbs button").nth(n).click();
        const img = detail.locator(".fullShot img");
        await img.evaluate((el) => el.decode());
        assert.equal(
          await img.getAttribute("src"),
          "/catalogo/" + item.src + "-" + (n + 1) + ".webp",
        );
      }
      await page.keyboard.press("Escape");
    }
    console.log("23 fichas OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
