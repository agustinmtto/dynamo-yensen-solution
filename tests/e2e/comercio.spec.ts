import type { Store } from "../../app/business";
import { book } from "../../src/modules/treasury/application/contracts";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { commercialUser } from "./commercial-user";

test("Anuncio, foto privada, venta con plan y cobro en caja", async ({
  page,
  request,
}) => {
  const { api, patente, hoy, run, email, password } =
    await commercialUser(page);
  const stock = await run("operar_stock", "ingresar", {
    marca: "Unidad",
    modelo: "Sintética",
    patente,
    fecha_ingreso: hoy,
    tipo: "propio",
  });
  const unit = await run("operar_stock", "disponible", stock);
  const caja = await run("operar_caja", "cuenta", {
    tipo: "caja",
    nombre: "Caja " + patente,
  });
  await page.goto("/personas");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await page.getByRole("link", { name: "Anuncios" }).click();
  const card = page.locator("section").filter({ hasText: patente });
  await card
    .getByLabel("Descripción pública")
    .fill("Prueba portal " + patente.slice(1));
  await card.getByRole("button", { name: "Crear borrador" }).click();
  await card.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(card).toContainText("Visible en el portal");
  await card.getByText("Fotos y retiro").click();
  await card.locator("input[type=file]").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await card.getByRole("button", { name: "Agregar foto" }).click();
  await expect(card.locator("img")).toHaveCount(1);
  const photo = (await card.locator("img").getAttribute("src"))!;
  const get = async () => await (await request.get("/api/catalogo")).json();
  expect(JSON.stringify(await get())).not.toContain(patente);
  expect((await request.get(photo)).status()).toBe(200);
  const reservation = await run("operar_stock", "reservar", unit);
  expect((await request.get(photo)).status()).toBe(404);
  const internal = photo.replace("/catalogo/", "/panel/");
  expect((await page.request.get(internal)).status()).toBe(200);
  expect((await request.get(internal)).status()).toBe(404);
  await run("operar_stock", "liberar", reservation);
  expect((await request.get(photo)).status()).toBe(200);
  expect((await request.post("/api/catalogo")).status()).toBe(405);
  expect((await request.get("/api/gestion")).status()).toBe(410);
  await page.goto("/comercio");
  await page.getByText("Registrar venta").click();
  await page
    .getByLabel("Ingreso de stock")
    .selectOption({ label: "Unidad Sintética " + patente + " propio" });
  await page.getByLabel("O nuevo comprador").fill("Persona " + patente);
  await page.getByLabel("Precio base").fill("1000");
  await page.getByText("Agregar anticipo").click();
  const saleForm = page
    .locator("form")
    .filter({ has: page.getByLabel("Precio base") });
  await saleForm.getByLabel("Importe en ARS").fill("300");
  await saleForm
    .getByRole("combobox", { name: "Cuenta", exact: true })
    .selectOption(caja.id);
  await page.getByLabel("Cuotas mensuales").fill("2");
  await page.getByLabel("Primer vencimiento").fill(hoy);
  await saleForm
    .getByRole("button", { name: "Confirmar", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Operación registrada");
  expect((await request.get(photo)).status()).toBe(404);
  await page.getByRole("link", { name: "Financiación" }).click();
  const plan = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: new RegExp(patente) }) });
  await expect(plan).toContainText("Saldo ARS 700,00");
  await plan.getByText("Registrar cobro").click();
  await plan.getByLabel("Importe en ARS").first().fill("350");
  await plan
    .getByRole("combobox", { name: "Cuenta", exact: true })
    .selectOption(caja.id);
  await plan.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(plan).toContainText("350,00");
  await page.goto("/comercio/pagos");
  const payment = page
    .locator("section")
    .filter({ hasText: "Caja " + patente })
    .filter({ hasText: "cobro" });
  await payment.getByText("Anular pago").click();
  await payment.getByLabel("Motivo").fill("Importe incorrecto");
  await payment.getByRole("button", { name: "Confirmar anulación" }).click();
  await expect(page.getByRole("status")).toContainText("Pago anulado");
  await page.goto("/comercio?vista=cobro");
  await expect(plan).toContainText("Saldo ARS 700,00");
  await page.goto("/informes");
  await expect(
    page.getByRole("heading", { name: "Inicio y finanzas" }),
  ).toBeVisible();
  const pdf = Buffer.from("%PDF-1.4\n% acuerdo de prueba\n%%EOF");
  const response = await page.request.post("/api/panel", {
    headers: { "x-peticion": randomUUID() },
    data: {
      kind: "vehiculos",
      rev: 0,
      id: "",
      v: {
        brand: "Ford",
        model: "Fiesta",
        plate: "M" + patente,
        state: "Disponible",
        entryType: "Mandato de venta",
        price: 1000000,
      },
      mandate: {
        name: "Responsable de prueba",
        tax: "20" + String(parseInt(patente, 16)).padStart(10,"0").slice(-9),
        phone: "1111111111",
        date: hoy,
        due: "2099-01-01",
        agreedPrice: 1000000,
        commissionType: "Porcentaje",
        commission: 12,
      },
      agreementFile: "data:application/pdf;base64," + pdf.toString("base64"),
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  const { row, updates } = await response.json();
  const agreement = updates.find(
    (item: { kind: string; v: { car?: string } }) =>
      item.kind === "mandatos" && item.v.car === row.id,
  );
  expect(agreement.v.agreementFile).toContain("/stock/documento?ruta=");
  expect(
    await (await page.request.get(agreement.v.agreementFile)).body(),
  ).toEqual(pdf);
  expect((await request.get(agreement.v.agreementFile)).status()).toBe(401);
  await test.step("Reintento de acuerdo, reemplazo y consulta del anterior", async () => {
    const secondPdf = Buffer.from("%PDF-1.4\n% segunda copia\n%%EOF");
    const attempt = {
      headers: { "x-peticion": randomUUID() },
      data: {
        id: agreement.id,
        kind: "mandatos",
        rev: agreement.rev,
        v: {
          agreement: "Contrato actualizado",
          phone: "1111111112",
          holderRev: agreement.v.holderRev,
        },
        agreementFile:
          "data:application/pdf;base64," + secondPdf.toString("base64"),
      },
    };
    const invalid = await page.request.post("/api/panel", {
      ...attempt,
      data: {
        ...attempt.data,
        agreementFile: "data:application/pdf;base64,QUJD",
      },
    });
    expect(invalid.status()).toBe(409);
    const oversized = await page.request.post("/api/panel", {
      ...attempt,
      data: {
        ...attempt.data,
        agreementFile:
          "data:application/pdf;base64," +
          Buffer.concat([pdf, Buffer.alloc(700001), pdf]).toString("base64"),
      },
    });
    expect(oversized.status()).toBe(409);
    // Storage ya recibió el objeto, la versión incorrecta impide el vínculo.
    const stale = await page.request.post("/api/panel", {
      ...attempt,
      data: { ...attempt.data, rev: agreement.rev + 1 },
    });
    expect(stale.status()).toBe(409);
    const receipt = async () =>
      (
        await page.request.get("/api/panel", {
          headers: { "x-recibo": attempt.headers["x-peticion"] },
        })
      ).json();
    expect(await receipt()).toEqual({ confirmed: false });
    const replacement = await page.request.post("/api/panel", attempt);
    expect(replacement.status(), await replacement.text()).toBe(200);
    expect(await receipt()).toEqual({ confirmed: true });
    const retry = await page.request.post("/api/panel", attempt);
    expect(retry.status(), await retry.text()).toBe(200);
    const saved = (await retry.json()).row;
    expect(saved.rev).toBe(agreement.rev + 1);
    expect(saved.v.phone).toBe("1111111112");
    expect(saved.v.agreement).toBe("Contrato actualizado");
    expect(saved.v.agreementFile).not.toBe(agreement.v.agreementFile);
    expect(
      await (await page.request.get(saved.v.agreementFile)).body(),
    ).toEqual(secondPdf);
    expect(
      await (await page.request.get(agreement.v.agreementFile)).body(),
    ).toEqual(pdf);
    expect((await request.get(saved.v.agreementFile)).status()).toBe(401);
  });
  const history = await page.request.get("/api/panel?history=" + row.id);
  expect((await history.json()).length).toBeGreaterThan(0);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/gestion#resumen");
    await expect(page.locator(".sideNav")).toBeVisible();
    for (const hash of ["stock", "finanzas", "ventas"]) {
      await page.goto("/gestion#" + hash);
      await expect(page.locator(".sideNav")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await page.getByRole("button", { name: "Registrar venta" }).click();
    await expect(page.getByRole("dialog")).toContainText("Forma de pago");
    await page.goto("/informes");
  }
  await test.step("Venta mixta desde Gestión con dos cajas y un banco vacío", async () => {
    const car = await run("operar_stock", "ingresar", {
      marca: "Ford",
      modelo: "Ka",
      patente: "V" + patente,
      fecha_ingreso: hoy,
      tipo: "propio",
    });
    await run("operar_stock", "disponible", car);
    const cash = await run("operar_caja", "cuenta", {
      tipo: "caja",
      nombre: "Salón " + patente,
    });
    const bank = await run("operar_caja", "cuenta", {
      tipo: "banco",
      nombre: "Banco " + patente,
      banco: "Prueba",
    });
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto("/gestion#ventas");
    await page.getByRole("button", { name: "Registrar venta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Vehículo *").selectOption(row.id);
    await expect(dialog.getByLabel("Precio base")).toHaveValue("1.000.000");
    await dialog.getByLabel("Vehículo *").selectOption(car.id);
    await expect(dialog.getByLabel("Precio base")).toHaveValue("");
    await expect(dialog.getByLabel("Precio base")).toHaveAttribute("placeholder","Sin precio definido");
    await dialog.getByRole("button", { name: "Nuevo cliente" }).click();
    await dialog.getByLabel("Nombre *").fill("Cliente " + patente);
    await dialog.getByLabel("Teléfono *").fill("1112345678");
    await dialog.getByLabel("Precio base").fill("1000000");
    const next = dialog.getByRole("button", { name: "Continuar" });
    await next.click();
    const add = dialog.getByRole("button", { name: "Agregar pago" });
    await add.click();
    const payments = dialog.locator(".paymentCard");
    const first = payments.first();
    await expect(first.getByLabel("Caja de ingreso")).toHaveValue("");
    await first.getByLabel("Medio *").selectOption({ label: "Transferencia" });
    await first.getByLabel("Cuenta bancaria").selectOption(bank.id);
    await first.getByLabel("Medio *").selectOption({ label: "Efectivo" });
    await first.getByLabel("Caja de ingreso").selectOption(cash.id);
    await first.getByLabel("Importe (ARS)").fill("200000");
    await first.getByLabel("Referencia opcional").fill("CONTROL-123");
    await add.click();
    const trade = payments.nth(1);
    await trade
      .getByLabel("Medio *")
      .selectOption({ label: "Vehículo recibido" });
    await trade.getByLabel("Importe (ARS)").fill("300000");
    await trade.getByLabel("Marca *").selectOption({ label: "Ford" });
    await trade.getByLabel("Modelo *").fill("Fiesta");
    await trade.getByLabel("Patente *").fill("P" + patente);
    await dialog
      .locator('[name="interestMode"]')
      .selectOption({ label: "Porcentaje" });
    await dialog.locator('[name="interestValue"]').fill("10");
    await dialog.getByLabel("Cuotas *").fill("3");
    await dialog.getByLabel("Primer vencimiento").fill(hoy);
    await next.click();
    await expect(dialog.locator(".confirmation")).toContainText("1.050.000");
    await expect(dialog.locator(".confirmation")).toContainText(
      "1 cuota de $ 183.333,34 y 2 cuotas de $ 183.333,33",
    );
    await page.setViewportSize({ width: 390, height: 850 });
    await dialog.getByRole("button", { name: /Atrás/ }).click();
    await expect(first.getByLabel("Referencia opcional")).toHaveValue(
      "CONTROL-123",
    );
    await next.click();
    await expect(dialog.locator(".confirmation")).toContainText("183.333,34");
    const result = page.waitForResponse(
      (r) => r.url().endsWith("/api/panel") && r.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Confirmar venta" }).click();
    const response = await result;
    if (!response.ok()) throw Error(await response.text());
    const submitted = response.request();
    const replay = await page.request.post("/api/panel", {
      headers: { "x-peticion": submitted.headers()["x-peticion"] },
      data: submitted.postDataJSON(),
    });
    expect(replay.status(), replay.ok() ? "" : await replay.text()).toBe(200);
    await expect(dialog).toHaveCount(0);
    await page.reload();
    const { rows }: Store = await (await page.request.get("/api/panel")).json();
    const sales = rows.filter((r) => r.kind === "ventas" && r.v.car === car.id);
    expect(sales).toHaveLength(1);
    const deposits = rows.filter(
      (r) => r.kind === "pagos" && r.v.sale === sales[0].id,
    );
    expect(deposits.find((r) => r.v.method === "Efectivo")?.v.reference).toBe(
      "CONTROL-123",
    );
    const tradeCar = deposits.find((r) => r.v.method === "Vehículo recibido")?.v
      .tradeCar;
    expect(rows.find((r) => r.id === tradeCar)?.v.plate).toBe("P" + patente);
    await page
      .getByPlaceholder("Buscar en esta sección")
      .fill("#" + sales[0].id);
    await page.locator("button.record-entry").click();
    await expect(dialog).toContainText("CONTROL-123");
    await expect(dialog).toContainText("Ford Fiesta P" + patente);
    expect(sales[0].v).toMatchObject({
      amount: 1050000,
      interestAmount: 50000,
    });
    expect(rows.find((r) => r.id === car.id)?.v.state).toBe("Vendido");
    expect(
      rows.filter((r) => r.kind === "vehiculos" && r.v.plate === "P" + patente),
    ).toHaveLength(1);
    const plans = rows.filter(
      (r) => r.kind === "planes" && r.v.sale === sales[0].id,
    );
    expect(plans).toHaveLength(1);
    expect(plans[0].v.opening).toBe(550000);
    const charges = rows.filter(
      (r) => r.kind === "cuotas" && r.v.plan === plans[0].id,
    );
    expect(charges).toHaveLength(3);
    expect(
      charges
        .sort((a, b) => String(a.v.due).localeCompare(String(b.v.due)))
        .map((q) => q.v.amount),
    ).toEqual([183333.34, 183333.33, 183333.33]);
    await page.setViewportSize({ width: 1280, height: 850 });
    expect(
      charges.reduce((sum, r) => sum + Math.round(Number(r.v.amount) * 100), 0),
    ).toBe(55000000);
    const balances = book.parse(
      (await api.rpc("listar_caja", {})).data,
    ).cuentas;
    expect(Number(balances.find((a) => a.id === cash.id)?.saldo)).toBe(200000);
    expect(Number(balances.find((a) => a.id === bank.id)?.saldo)).toBe(0);
  });
  await test.step("Gestión liquida fondos de mandato y rechaza el exceso", async () => {
    const sale = await run("operar_comercio", "venta", {
      ingreso_id: row.id,
      version: row.rev,
      fecha: hoy,
      nuevo_comprador: "Cliente mandato " + patente,
      precio_base: "1000000",
      anticipos: [
        { medio: "efectivo", cuenta_id: caja.id, importe: "1000000" },
      ],
    });
    await page.reload();
    await page.getByPlaceholder("Buscar en esta sección").fill("#" + sale.id);
    await page.locator("button.record-entry").click();
    const dialog = page.getByRole("dialog");
    const held = dialog
      .getByText("Fondos del titular en caja y bancos")
      .locator("..");
    const settled = dialog.getByText("Liquidado por Yensen").locator("..");
    await expect(held).toContainText("880.000");
    const pay = async (amount: string) => {
      await dialog
        .getByRole("button", { name: "Registrar liquidación al titular" })
        .click();
      await dialog.getByLabel("Importe", { exact: true }).fill(amount);
      await dialog
        .getByRole("combobox", { name: "Cuenta", exact: true })
        .selectOption(caja.id);
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/panel") && r.request().method() === "POST",
      );
      await dialog.getByRole("button", { name: "Guardar liquidación" }).click();
      return (await response).status();
    };
    expect(await pay("600000")).toBe(200);
    await expect(held).toContainText("280.000");
    await expect(settled).toContainText("600.000");
    expect(await pay("280001")).toBe(409);
    const { rows }: Store = await (await page.request.get("/api/panel")).json();
    expect(rows.find((r) => r.id === sale.id)?.v).toMatchObject({
      ownerPending: 280000,
      ownerHeld: 280000,
      ownerSettled: 600000,
    });
  });
});
