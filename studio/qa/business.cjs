const { chromium } = require("playwright-core"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const origin = "http://127.0.0.1:3120",
      page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.name));
    page.setDefaultTimeout(7000);
    const api = origin + "/api/gestion";
    assert.equal((await page.request.get(api)).status(), 401);
    const stock = await (
      await page.request.get(origin + "/api/catalogo")
    ).json();

    assert.ok(
      stock.every(
        (x) => !x.plate && !x.opening && !x.internal && !x.tasks.length,
      ),
    );
    await page.goto(origin + "/gestion");
    await page
      .locator("input[name=key]")
      .fill(
        fs
          .readFileSync(
            path.join(process.env.LOCALAPPDATA, "YensenLocal", "Acceso.txt"),
            "utf8",
          )
          .trim(),
      );
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.locator(".operational-dashboard").waitFor();
    const response = await page.request.get(api);
    assert.equal(response.status(), 200);
    const data = await response.json();
    const { rows } = data;
    assert.equal(
      stock.length,
      rows.filter((r) => r.kind === "vehiculos" && r.v.state === "Disponible")
        .length,
    );
    assert.ok(!rows.some((r) => r.kind === "fichas"));
    assert.ok(rows.filter((r) => r.kind === "trabajos").every((r) => r.v.car));
    assert.ok(!data.sheets);
    assert.ok(
      !/excel|columna |pestaña|hoja de origen/i.test(JSON.stringify(data)),
    );
    assert.ok(rows.every((r) => r.v.amount == null || r.v.amount >= 0));

    assert.equal(
      rows.filter((x) => x.kind === "movimientos" && x.v.check).length,
      6,
    );
    const tabs = await page
      .locator(".sideNav a")
      .evaluateAll((a) => a.map((el) => el.getAttribute("href")));
    assert.equal(tabs.length, 6);
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 830 });
      for (const hash of tabs) {
        if (width < 1000)
          await page.locator(".sectionMenu").selectOption(hash.slice(1));
        else await page.locator('.sideNav a[href="' + hash + '"]').click();
        await page
          .locator('.sideNav a.here[href="' + hash + '"]')
          .waitFor({ state: "attached" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert.ok(overflow <= 1, hash + " overflow");

        if (!(await page.locator(".entry").count())) continue;
        const first = page.locator(".entry").first();
        await first.click();
        await page.locator("dialog").waitFor();
        const clipped = await page
          .locator("dialog")
          .evaluate((d) => d.scrollWidth - d.clientWidth);

        assert.ok(clipped <= 1, hash + " dialog overflow");
        if (hash === "#clientes") {
          assert.equal(await page.locator(".clientStats button").count(), 4);
          if (await page.locator(".planCard .payment").count()) {
            await page.locator(".planCard .payment").first().click();
            await page
              .locator("input[name=plan]")
              .waitFor({ state: "attached" });
            await page.locator("form > button.back").click();
            await page.locator(".planCard").waitFor();
          }
        }
        await page.keyboard.press("Escape");
      }

      await page.goto(origin + "/gestion#vehiculos");
      await page.locator(".entry").first().click();
      await page
        .locator("dialog")
        .getByRole("button", { name: "Nuevo arreglo" })
        .click();
      const repair = page.locator("dialog");
      assert.equal(await repair.locator("select[name=car]").count(), 0);
      assert.ok(
        await repair.getByLabel("Pagado al taller al registrar").isVisible(),
      );
      await repair.locator('[name="amount"]').fill("300000");
      assert.equal(
        await repair.locator('[name="amount"]').inputValue(),
        "300.000",
      );
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      for (const hash of [
        "agenda",
        "finanzas",
        "controles",

        "mecanicos",
        "cuentas",
        "creditos",
        "cheques",
        "mandatos",
        "stock",
      ]) {
        await page.goto(origin + "/gestion#" + hash);
        await page.locator(".subtabs .active[href='#" + hash + "']").waitFor();

        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          ),
          hash,
        );
      }

      await page.goto(origin + "/gestion#revision");
      await page.locator(".operational-dashboard").waitFor();
      assert.equal(await page.locator('a[href^="#revision"]').count(), 0);
      assert.ok(
        !/excel|hoja de origen|columna |#p52/i.test(
          await page.locator("body").innerText(),
        ),
      );
      await page.goto(origin + "/gestion#trabajos");
      await page.locator(".subtabs .active[href='#trabajos']").waitFor();
      assert.equal(await page.locator(".title .btn").count(), 0);
      console.log(width, "OK");
    }
    await page.getByRole("button", { name: "Salir" }).click();
    await page.locator(".access").waitFor();
    await page.waitForTimeout(300);
    assert.equal((await page.request.get(api)).status(), 401);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 350));
  process.exitCode = 1;
});
