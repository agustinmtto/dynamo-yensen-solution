const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const site = "http://127.0.0.1:3120";
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [375, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400 || r.url().includes("gt208"))
          errors.push(r.url());
      });
      page.setDefaultTimeout(8000);
      await page.goto(site);
      const titles = ["Fiat Cronos", "Fiat Titano"];
      const check = async (selector, index) => {
        const video = page.locator(selector);
        await video.evaluate(
          (v) =>
            v.readyState >= 2 && !v.paused
              ? true
              : new Promise((resolve) =>
                  v.addEventListener("playing", resolve, { once: true }),
                ),
          undefined,
          { timeout: 7000 },
        );
        const meta = await video.evaluate((v) => [
          v.currentSrc,
          v.duration,
          v.videoWidth,
          v.muted,
        ]);
        assert.deepEqual(meta, [
          site +
            "/" +
            ["cronos", "titano"][index] +
            (width < 700 ? "-mobile.mp4" : "-hero.mp4"),
          8.2,
          width < 700 ? 800 : 1440,
          true,
        ]);
        assert.equal(
          await page
            .locator("video")
            .evaluateAll((videos) => videos.filter((v) => !v.paused).length),
          1,
        );
      };
      assert.deepEqual(
        await page.locator(".pickCopy strong").allTextContents(),
        titles,
      );
      assert.equal(await page.locator(".card").count(), 23);
      for (const [i, title] of titles.entries()) {
        if (i) await page.getByLabel("Vehículo siguiente").click();
        assert.equal(await page.locator("h1").innerText(), title);
        await check(".film video", i);
        assert.ok(
          decodeURIComponent(
            await page.locator(".intro .wa").getAttribute("href"),
          ).includes(title),
        );
        await page.locator(".intro .btn.primary").click();
        assert.equal(await page.locator(".detail h2").innerText(), title);
        await page.keyboard.press("Escape");
      }
      for (const [i, title] of titles.entries()) {
        await page.locator(".pick .playback").nth(i).click();
        await check(".pick:nth-child(" + (i + 1) + ") video", i);
        await page.locator(".pick > button").nth(i).click();
        assert.equal(await page.locator(".detail h2").innerText(), title);
        await page.keyboard.press("Escape");
      }
      assert.deepEqual(errors, []);
      for (const id of ["y-4739", "y-4624"]) {
        await page.evaluate((id) => {
          const key = "yensen.catalogo.v2";
          const data = JSON.parse(localStorage.getItem(key));
          data.cars.find((c) => c.id === id).state = "Reservado";
          localStorage.setItem(key, JSON.stringify(data));
        }, id);
        await page.reload();
        await page
          .locator("h1")
          .filter({ hasText: id === "y-4739" ? "Fiat Titano" : "Yensen" })
          .waitFor();
        assert.equal(
          await page.locator(".pick").count(),
          id === "y-4739" ? 1 : 0,
        );
      }
      console.log(width, "OK");
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
