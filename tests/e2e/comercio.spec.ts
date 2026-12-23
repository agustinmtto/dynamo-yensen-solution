import sharp from "sharp";
import { login, confirmPanel } from "./gestion-ui";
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
  await login(page, email, password);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  const field = (name: string) => modal.locator('[name="' + name + '"]');
  const save = () =>
    confirmPanel(
      page,
      modal.getByRole("button", { name: "Guardar cambios", exact: true }),
    );
  const snapshot = async (): Promise<Store> =>
    (await page.request.get("/api/panel")).json();
  const find = async (section: string, id: string) => {
    await page.goto("/gestion#" + section);
    await page.getByPlaceholder("Buscar en esta sección").fill("#" + id);
  };
  const createCar = async (
    model: string,
    plate: string,
    agreement?: Buffer,
  ) => {
    await page.goto("/gestion#vehiculos");
    await button("Nuevo vehículo").click();
    if (agreement) {
      await modal
        .getByRole("button", { name: "Mandato de venta", exact: true })
        .click();
      await field("mandate_commissionType").selectOption({
        label: "Porcentaje",
      });
      for (const [key, value] of Object.entries({
        name: "Responsable de prueba",
        phone: "1111111111",
        tax: "20" + String(parseInt(patente, 16)).padStart(10, "0").slice(-9),
        date: hoy,
        due: "2099-01-01",
        agreedPrice: "1000000",
        commission: "12",
      }))
        await field("mandate_" + key).fill(value);
      await field("agreementFile").setInputFiles({
        name: "acuerdo.pdf",
        mimeType: "application/pdf",
        buffer: agreement,
      });
    }
    for (const [key, value] of Object.entries({
      brand: "Ford",
      body: "Auto",
      gear: "Manual",
      state: "Disponible",
    }))
      await field(key).selectOption({ label: value });
    await field("model").fill(model);
    await field("plate").fill(plate);
    await field("price").fill(agreement ? "1000000" : "1000");
    await field("note").fill("Prueba portal " + patente.slice(1));
    await field("photo").setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 60, height: 40, channels: 3, background: "#ddbc33" },
      })
        .png()
        .toBuffer(),
    });
    const result = await save();
    await expect(modal).toHaveCount(0);
    return result;
  };
  await page.goto("/gestion#cuentas");
  await button("Registrar saldo inicial").click();
  await modal.locator(".adjustmentAccount select").first().selectOption("new");
  await field("accountType").selectOption("caja");
  await field("account").fill("Caja " + patente);
  await field("name").fill("Apertura");
  await field("amount").fill("100");
  const { row: opening } = await save();
  const caja = { id: opening.v.accountId };
  expect(caja.id).toBeTruthy();
  await expect(modal).toHaveCount(0);
  const { row: stock } = await createCar("Ka", patente);
  const photo = stock.v.photo as string;
  expect(photo).toMatch(/^\/api\/catalogo\/foto\//);
  const get = async () => await (await request.get("/api/catalogo")).json();
  expect(JSON.stringify(await get())).not.toContain(patente);
  expect((await request.get(photo)).status()).toBe(200);
  await find("vehiculos", stock.id);
  const vehicle = page.locator(".vehicleRow");
  await expect(vehicle).toHaveCount(1);
  await confirmPanel(page, vehicle.locator(".reserveIcon"));
  expect((await request.get(photo)).status()).toBe(404);
  const internal = photo.replace("/catalogo/", "/panel/");
  await expect(vehicle.locator("img.photo")).toHaveAttribute("src", internal);
  expect((await page.request.get(internal)).status()).toBe(200);
  expect((await request.get(internal)).status()).toBe(404);
  await confirmPanel(page, vehicle.locator(".reserveIcon"));
  expect((await request.get(photo)).status()).toBe(200);
  expect((await request.post("/api/catalogo")).status()).toBe(405);
  expect((await request.get("/api/gestion")).status()).toBe(410);

  async function sell(
    car: string,
    customer: string,
    price: string,
    deposit: string,
    financed: boolean,
  ) {
    await find("vehiculos", car);
    await vehicle.locator(".sellIcon").click();
    await modal.getByRole("button", { name: "Nuevo cliente" }).click();
    await modal.getByLabel("Nombre *").fill(customer);
    await modal.getByLabel("Teléfono *").fill("1112345678");
    await expect(modal.getByLabel("Precio base")).toHaveValue(price);
    await button("Continuar").click();
    await button("Agregar pago").click();
    await modal.getByLabel("Caja de ingreso").selectOption(caja.id);
    await modal
      .locator(".paymentCard")
      .getByLabel("Importe (ARS)")
      .fill(deposit);
    if (financed) {
      await modal.getByLabel("Cuotas *").fill("2");
      await modal.getByLabel("Primer vencimiento").fill(hoy);
    }
    await button("Continuar").click();
    await confirmPanel(page, button("Confirmar venta"));
    await expect(modal).toHaveCount(0);
    return (await snapshot()).rows.find(
      (item) => item.kind === "ventas" && item.v.car === car,
    )!;
  }
  const saleWithPlan = await sell(
    stock.id,
    "Persona " + patente,
    "1.000",
    "300",
    true,
  );
  expect((await request.get(photo)).status()).toBe(404);
  const plan = (await snapshot()).rows.find(
    (item) => item.kind === "planes" && item.v.sale === saleWithPlan.id,
  )!;
  expect(plan.v.opening).toBe(700);
  await find("clientes", String(plan.v.client));
  await page.locator("button.record-entry").click();
  await modal
    .locator(".relation.payment")
    .filter({ hasText: "Cuota 1" })
    .click();
  await field("amount").fill("350");
  await field("account").selectOption(caja.id);
  await save();
  const remaining = async () =>
    (await snapshot()).rows
      .filter(
        (item) =>
          item.kind === "cuotas" &&
          item.v.plan === plan.id &&
          item.v.status === "Programado",
      )
      .reduce((sum, item) => sum + Number(item.v.amount), 0);
  expect(await remaining()).toBe(350);
  const paid = (await snapshot()).rows.find(
    (item) =>
      item.kind === "cuentas" &&
      item.v.accountId === caja.id &&
      item.v.amount === 350 &&
      item.v.cancelPayment,
  )!;
  await page.goto("/gestion#cuentas");
  await page.getByPlaceholder("Buscar movimiento").fill("#" + paid.id);
  await page.locator(".cash-movement-row").click();
  await field("reason").fill("Importe incorrecto");
  await confirmPanel(page, button("Anular pago"));
  expect(await remaining()).toBe(700);
  await page.goto("/gestion#finanzas");
  await expect(
    page.getByRole("heading", { name: "Saldos actuales" }),
  ).toBeVisible();
  const pdf = Buffer.from("%PDF-1.4\n% acuerdo de prueba\n%%EOF");
  const { row, updates } = await createCar("Fiesta", "M" + patente, pdf);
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
    await modal.getByRole("button", { name: "Cerrar", exact: true }).click();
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
    // Los datos de preparación se crearon con la sesión ya abierta.
    await page.goto("/gestion#ventas");
    await page.reload();
    await page.getByRole("button", { name: "Registrar venta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Vehículo *").selectOption(row.id);
    await expect(dialog.getByLabel("Precio base")).toHaveValue("1.000.000");
    await dialog.getByLabel("Vehículo *").selectOption(car.id);
    await expect(dialog.getByLabel("Precio base")).toHaveValue("");
    await expect(dialog.getByLabel("Precio base")).toHaveAttribute(
      "placeholder",
      "Sin precio definido",
    );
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
    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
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
    const sale = await sell(
      row.id,
      "Cliente mandato " + patente,
      "1.000.000",
      "1000000",
      false,
    );
    await page.goto("/gestion#ventas");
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
