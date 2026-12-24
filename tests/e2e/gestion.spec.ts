import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { localContainer } from "./local";
import { test, expect } from "@playwright/test";
import { financeDashboardData } from "../../app/gestion/financeDashboardData";
import { dashboardData, monthPeriod } from "../../app/gestion/dashboardData";
import { amountLabel } from "../../app/business";
import type { Store } from "../../app/business";
import { book } from "../../src/modules/treasury/application/contracts";
import { commercialUser } from "./commercial-user";

async function setup(page: import("@playwright/test").Page) {
  const { api, patente, hoy, run, email, password } =
    await commercialUser(page);
  const cash = await run("operar_caja", "cuenta", {
    nombre: "Efectivo " + patente,
    tipo: "caja",
  });
  const bank = await run("operar_caja", "cuenta", {
    nombre: "Cuenta " + patente,
    tipo: "banco",
    banco: "Prueba",
  });
  const login = await page.request.post("/api/panel", {
    data: { action: "login", email, key: password },
  });
  expect(login.status()).toBe(200);
  const panel = async (): Promise<Store> => {
    const r = await page.request.get("/api/panel");
    expect(r.ok()).toBeTruthy();
    return r.json();
  };
  const balance = async (id: string) =>
    Number(
      book
        .parse((await api.rpc("listar_caja", {})).data)
        .cuentas.find((c) => c.id === id)?.saldo,
    );
  const go = async (section: string) => {
    await page.goto("/gestion#" + section);
    await page.reload();
    await expect(page.locator(".sideNav")).toBeVisible();
  };
  const dialog = page.getByRole("dialog");
  const field = (name: string) => dialog.locator('[name="' + name + '"]');
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const open = async (section: string, id: string) => {
    await go(section);
    await page.getByPlaceholder("Buscar en esta sección").fill("#" + id);
    await page.locator("button.record-entry").click();
  };
  const save = async (name = "Guardar cambios", status = 200) => {
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/api/panel") && r.request().method() === "POST",
      { timeout: 12000 },
    );
    await dialog.getByRole("button", { name, exact: true }).click();
    const res = await response;
    expect(res.status(), res.ok() ? "" : await res.text()).toBe(status);
    return (await res.json()).row;
  };
  return {
    api,
    run,
    patente,
    hoy,
    cash,
    bank,
    balance,
    go,
    open,
    field,
    button,
    save,
    panel,
    dialog,
  };
}
test("Gestión registra caja, gastos y taller sin duplicar saldos", async ({
  page,
}) => {
  const {
    run,
    patente,
    hoy,
    cash,
    balance,
    go,
    open,
    field,
    button,
    save,
    panel,
    dialog,
  } = await setup(page);
  await test.step("Apertura única en la cuenta seleccionada", async () => {
    await go("cuentas");
    for (const expected of [200, 409]) {
      await button("Registrar saldo inicial").click();
      await dialog
        .locator(".adjustmentAccount select")
        .selectOption("existing:" + cash.id);
      await expect(field("category")).toHaveValue("Saldo inicial");
      await expect(field("operation")).toHaveValue("Ingreso");
      await field("name").fill("Apertura de prueba");
      await field("amount").fill("500000");
      await save(undefined, expected);
      expect(await balance(cash.id)).toBe(500000);
    }
  });
  await test.step("Gasto pendiente, pagos parciales y rechazo de sobrepago", async () => {
    await go("gastos");
    await button("Nuevo gasto").click();
    await field("category").selectOption({ label: "Fijo" });
    await field("name").fill("Servicio " + patente);
    await field("date").fill(hoy);
    await field("amount").fill("1500");
    await field("method").selectOption({ label: "Pendiente" });
    const expense = await save();
    expect(await balance(cash.id)).toBe(500000);
    for (const [amount, status, left] of [
      [500, 200, 1000],
      [1001, 409, 1000],
      [1000, 200, 0],
    ]) {
      await open("gastos", expense.id);
      await field("amount").fill(String(amount));
      await field("account").selectOption(cash.id);
      await save("Registrar pago de gasto", status);
      expect(await balance(cash.id)).toBe(498500 + left);
      expect(
        (await panel()).rows.find((r) => r.id === expense.id)?.v.outstanding,
      ).toBe(left);
    }
  });
  const car = await run("operar_stock", "ingresar", {
    marca: "Ford",
    modelo: "Focus",
    patente,
    fecha_ingreso: hoy,
    tipo: "propio",
  });
  let shopId = "";
  await test.step("Dos arreglos y dos pagos parciales para el primero", async () => {
    for (const amount of ["100000", "40000"]) {
      await open("vehiculos", car.id);
      await button("Nuevo arreglo").click();
      if (!shopId) {
        await dialog
          .getByRole("button", { name: "Nuevo taller", exact: true })
          .click();
        await expect(dialog).toHaveCount(1);
        await expect(field("shop")).toHaveCount(0);
        await field("newShop").fill("Taller " + patente);
      } else await field("shop").selectOption(shopId);
      await field("name").fill("Reparación " + amount);
      await field("date").fill(hoy);
      await field("amount").fill(amount);
      const work = await save();
      shopId = work.v.shop;
      expect(shopId).toBeTruthy();
    }
    const works = (await panel()).rows.filter(
      (r) => r.kind === "trabajos" && r.v.car === car.id,
    );
    expect(works.reduce((n, r) => n + Number(r.v.amount), 0)).toBe(140000);
    const first = works.find((r) => r.v.amount === 100000)!;
    for (const amount of ["30000", "20000"]) {
      await open("trabajos", first.id);
      await button("Registrar pago a taller").click();
      await field("amount").fill(amount);
      await field("account").selectOption(cash.id);
      await save();
    }
    expect(await balance(cash.id)).toBe(448500);
    await open("trabajos", first.id);
    await expect(dialog.locator(".balance")).toContainText("50.000");
    await dialog.locator(".history button.relation").first().click();
    await expect(dialog.locator(".history")).toHaveCount(0);
    await dialog.getByRole("button",{name:/Volver al registro anterior/}).click();
    await expect(dialog.locator(".balance")).toContainText("50.000");
  });
});
test("Gestión cobra con cheque y acredita una sola vez", async ({ page }) => {
  const {
    run,
    patente,
    hoy,
    cash,
    bank,
    balance,
    go,
    open,
    field,
    button,
    save,
    panel,
    dialog,
  } = await setup(page);
  const car = await run("operar_stock", "ingresar", {
    marca: "Ford",
    modelo: "Focus",
    patente,
    fecha_ingreso: hoy,
    tipo: "propio",
  });
  await test.step("Cobro de cuota con cheque, depósito y conciliación", async () => {
    await go("cheques");
    await button("Nuevo cheque").click();
    await field("category").selectOption("Tercero");
    await field("name").fill(patente);
    await field("amount").fill("2500");
    await field("due").fill(hoy);
    await field("bank").fill("Banco de prueba");
    await field("issuer").fill("Librador de prueba");
    const check = await save();
    expect(check.v.status).toBe("En cartera");
    const unit = await run("operar_stock", "disponible", car);
    const sale = await run("operar_comercio", "venta", {
      ingreso_id: car.id,
      version: unit.version,
      nuevo_comprador: "Cliente " + patente,
      fecha: hoy,
      precio_base: "5000",
      cantidad_cuotas: 2,
      primer_vencimiento: hoy,
      anticipos: [],
    });
    const plan = (await panel()).rows.find(
      (r) => r.kind === "planes" && r.v.sale === sale.id,
    )!;
    await open("clientes", String(plan.v.client));
    await dialog
      .locator(".relation.payment")
      .filter({ hasText: "Cuota 1" })
      .click();
    await field("status").selectOption({ label: "Registrado" });
    await field("date").fill(hoy);
    await field("method").selectOption({ label: "Cheque" });
    await field("check").selectOption(check.id);
    await save();
    expect(
      (await panel()).rows.filter(
        (r) =>
          r.kind === "cuotas" &&
          r.v.plan === plan.id &&
          r.v.status === "Programado",
      ),
    ).toHaveLength(1);
    await open("cheques", check.id);
    await expect(
      field("status").locator("option[value=Depositado]"),
    ).toHaveCount(1);
    await field("status").selectOption("Depositado");
    await save();
    expect(await balance(bank.id)).toBe(0);
    await open("cheques", check.id);
    await field("status").selectOption({ label: "Cobrado" });
    await field("settlementAccount").selectOption(bank.id);
    await field("settlementDate").fill(hoy);
    await save();
    expect(await balance(bank.id)).toBe(2500);
    expect(await balance(cash.id)).toBe(0);
    await open("clientes", String(plan.v.client));
    await dialog
      .locator(".relation.payment")
      .filter({ hasText: "Cuota 2" })
      .click();
    await field("status").selectOption("Registrado");
    await field("date").fill(hoy);
    await field("amount").fill("1000");
    await field("method").selectOption("Efectivo");
    await field("account").selectOption(cash.id);
    const payment = await save();
    const snapshot = await panel();
    const installment = snapshot.rows.find(
      (r) =>
        r.kind === "cuotas" &&
        r.v.plan === plan.id &&
        r.v.status === "Programado",
    );
    expect(installment?.v.amount).toBe(1500);
    expect(await balance(cash.id)).toBe(1000);
    const movement = snapshot.rows.filter(
      (r) => r.kind === "cuentas" && r.v.operationId === payment.id,
    );
    expect(movement).toHaveLength(1);
    const report = financeDashboardData([payment, ...movement], "month", hoy);
    expect(report.collected.total).toBe(1000);
    expect(report.collected.unverified).toBe(0);
  });
});
test("Gestión protege el saldo al debitar un cheque propio y revierte una apertura", async ({
  page,
}) => {
  const {
    patente,
    hoy,
    bank,
    cash,
    balance,
    go,
    open,
    field,
    button,
    save,
    panel,
    dialog,
  } = await setup(page);
  const move = async (account: string) => {
    await go("cuentas");
    await button("Registrar saldo inicial").click();
    await dialog
      .locator(".adjustmentAccount select")
      .selectOption("existing:" + account);
    await field("name").fill("Apertura " + patente);
    await field("amount").fill("1200");
    return save();
  };
  await move(bank.id);
  await go("cheques");
  await button("Nuevo cheque").click();
  await field("category").selectOption("Propio");
  await field("account").selectOption(bank.id);
  await field("beneficiary").fill("Proveedor");
  await field("name").fill(patente);
  await field("amount").fill("1200");
  await field("date").fill(hoy);
  await field("due").fill(hoy);
  const check = await save();
  expect(check.v.status).toBe("Emitido");
  await go("gastos");
  await button("Nuevo gasto").click();
  await field("category").selectOption("Variable");
  await field("name").fill("Compra " + patente);
  await field("date").fill(hoy);
  await field("amount").fill("1200");
  await field("method").selectOption("Cheque");
  await field("check").selectOption(check.id);
  const expense = await save();
  expect(expense.v.outstanding).toBe(0);
  await open("cheques", check.id);
  await expect(field("status").locator("option[value=Anulado]")).toHaveCount(0);
  expect(await balance(bank.id)).toBe(1200);
  await field("status").selectOption("Entregado");
  await save();
  expect(await balance(bank.id)).toBe(1200);
  await open("cheques", check.id);
  await field("status").selectOption("Debitado");
  await expect(field("bankMovement")).toHaveCount(0);
  await field("settlementDate").fill(hoy);
  const settled = await save();
  expect(settled.v.status).toBe("Debitado");
  expect(await balance(bank.id)).toBe(0);
  expect(
    (await panel()).rows.find((r) => r.id === settled.v.bankMovement)?.v
      .reversible,
  ).toBe(0);
  const adjustment = await move(cash.id);
  expect(await balance(cash.id)).toBe(1200);
  await go("cuentas");
  await page.getByPlaceholder("Buscar movimiento").fill("#" + adjustment.id);
  await page.locator(".cash-movement-row").click();
  await field("reason").fill("Corrección de prueba");
  await save("Revertir movimiento");
  expect(await balance(cash.id)).toBe(0);
  expect(
    (await panel()).rows.find((r) => r.id === adjustment.id)?.v.reversible,
  ).toBe(0);
});

test("Gestión respeta permisos revocados al anular pagos y concilia con informes", async ({
  page,
}) => {
  const { api, run, cash, hoy, balance, go, panel, field, save, button } =
    await setup(page);
  const operator = await commercialUser(page);
  const auth = await api.auth.getUser();
  const destino = execFileSync(
    "docker",
    [
      "exec",
      localContainer,
      "psql",
      "-U",
      "postgres",
      "-Atc",
      "select id from privado.usuarios where auth_user_id='" +
        auth.data.user!.id +
        "'",
    ],
    { encoding: "utf8" },
  ).trim();
  const grants = (await panel()).permissions!;
  const grant = async (nuevos: string[]) => {
    const anteriores = (await panel()).permissions!;
    const { error } = await operator.api.rpc("actualizar_permisos", {
      destino,
      anteriores,
      nuevos,
    });
    expect(error).toBeNull();
  };
  await run("operar_caja", "apertura", {
    cuenta_id: cash.id,
    fecha: hoy,
    importe: "800.25",
    sentido: "ingreso",
    motivo: "Prueba",
  });
  const expense = await run("operar_comercio", "gasto", {
    fecha: hoy,
    importe: "1200.50",
    concepto: "Servicio",
    categoria: "Fijo",
  });
  const payment = await run("operar_comercio", "pagar_gasto", {
    id: expense.id,
    fecha: hoy,
    importe: "800.25",
    medio: "efectivo",
    cuenta_id: cash.id,
  });
  const id = (await panel()).rows.find(
    (r) => r.kind === "cuentas" && r.v.cancelPayment === payment.id,
  )!.id;
  const inspect = async () => {
    const snapshot = await panel();
    const report = financeDashboardData(
      snapshot.rows,
      "month",
      hoy,
      undefined,
      snapshot.accounts,
    );
    const { data, error } = await api.rpc("informes", {});
    expect(error).toBeNull();
    expect(report.cash.net).toBe(Number(data.saldo));
    expect(report.cash.available).toBe(Number(data.disponible));
    expect(report.pendingExpenses.total).toBe(Number(data.deudas.gastos));
    expect(report.payableToOwners.held).toBe(Number(data.reservado));
    expect(report.receivables.total).toBe(Number(data.deudas.cobrar));
    expect(report.sales.count).toBe(data.periodo.operaciones);
    expect(report.sales.gross.total).toBe(Number(data.periodo.ventas));
    expect(report.sales.revenue.total).toBe(
      Number(data.periodo.ingreso_comercial),
    );
    return snapshot.rows.find((r) => r.id === expense.id)?.v.outstanding;
  };
  expect(await inspect()).toBe(400.25);
  const openPayment = async () => {
    await go("cuentas");
    await page.getByPlaceholder("Buscar movimiento").fill("#" + id);
    await page.locator(".cash-movement-row").click();
  };
  await openPayment();
  await field("reason").fill("Importe incorrecto");
  await grant(["caja.ver", "comercio.ver"]);
  // La misma sesión pierde temporalmente el permiso de subir a Storage.
  const photoKey = randomUUID();
  const plate = randomUUID().slice(0, 8).toUpperCase();
  const webp = async (red: number) =>
    "data:image/webp;base64," +
    (
      await sharp({
        create: {
          width: 32,
          height: 32,
          channels: 3,
          background: { r: red, g: 90, b: 50 },
        },
      })
        .webp()
        .toBuffer()
    ).toString("base64");
  const picture = await webp(10);
  const upload = (photo: string) =>
    page.request.post("/api/panel", {
      headers: { "x-peticion": photoKey },
      data: {
        kind: "vehiculos",
        id: "",
        rev: 0,
        v: {
          brand: "Ford",
          model: "Ka",
          entryType: "Propio",
          plate,
          state: "En preparación",
          price: "5000000.00",
          photo,
        },
      },
    });
  const receipt = async () =>
    (
      await page.request.get("/api/panel", {
        headers: { "x-recibo": photoKey },
      })
    ).json();
  expect((await upload("data:image/webp;base64,QUJD")).status()).toBe(409);
  const deniedUpload = await upload(picture);
  expect(deniedUpload.status()).toBe(503);
  expect(await deniedUpload.json()).toEqual({
    error: "No se pudo subir la foto.",
  });
  expect(await receipt()).toEqual({ confirmed: false });
  await save("Anular pago", 403);
  expect(await balance(cash.id)).toBe(0);
  expect((await api.rpc("informes", {})).error?.code).toBe("42501");
  expect(
    (
      await api.rpc("anular_pago", {
        pago: payment.id,
        clave_peticion: randomUUID(),
        razon: "Sin permiso",
      })
    ).error?.code,
  ).toBe("42501");
  await openPayment();
  await expect(button("Anular pago")).toHaveCount(0);
  await expect(button("Registrar saldo inicial")).toHaveCount(0);
  await go("finanzas");
  await expect(
    page.getByText("Sin permiso para consultar Finanzas."),
  ).toBeVisible();
  await grant(["finanzas.ver"]);
  await go("finanzas");
  await expect(page.getByText("El detalle requiere permisos de caja y comercio.")).toBeVisible();
  await expect(page.locator('a[href="/informes"]')).toHaveCount(0);
  expect((await panel()).rows).toHaveLength(0);
  await grant(grants);
  const created = await upload(picture);
  expect(created.status(), created.ok() ? "" : await created.text()).toBe(200);
  const first = (await created.json()).row;
  expect(await receipt()).toEqual({ confirmed: true });
  const retry = await upload(picture);
  expect(retry.status()).toBe(200);
  expect((await retry.json()).row).toEqual(first);
  expect((await upload(await webp(200))).status()).toBe(409);
  const vehicles = (await panel()).rows.filter(
    (row) => row.kind === "vehiculos" && row.v.plate === plate,
  );
  expect(vehicles).toHaveLength(1);
  expect(vehicles[0].v.photoCount).toBe(1);
  const photo = String(vehicles[0].v.photo);
  expect(photo).toMatch(/^\/api\/panel\/foto\//);
  expect((await page.request.get(photo)).status()).toBe(200);
  expect(
    (await page.request.get(photo.replace("/panel/", "/catalogo/"))).status(),
  ).toBe(404);
  await openPayment();
  await field("reason").fill("Importe incorrecto");
  await save("Anular pago");
  expect(await balance(cash.id)).toBe(800.25);
  expect(await inspect()).toBe(1200.5);
  expect(
    (
      await api.rpc("anular_pago", {
        pago: payment.id,
        clave_peticion: randomUUID(),
        razon: "Segundo intento",
      })
    ).error,
  ).not.toBeNull();
  expect(await balance(cash.id)).toBe(800.25);
});

test("Inicio y Finanzas concilian períodos y saldos actuales con Supabase", async ({
  page,
}) => {
  const { run, api, cash, hoy, go, panel, button } = await setup(page);
  const prior = monthPeriod(hoy, -1).end;
  await run("operar_caja", "apertura", {
    cuenta_id: cash.id,
    fecha: prior,
    sentido: "ingreso",
    importe: "2750.32",
    motivo: "Apertura anterior",
  });
  await run("operar_caja", "ajuste", {
    cuenta_id: cash.id,
    fecha: hoy,
    sentido: "egreso",
    importe: "20.12",
    motivo: "Ajuste actual",
  });
  const snapshot = await panel();
  const home = dashboardData(snapshot.rows, hoy);
  await go("finanzas");
  await expect(page.getByText("Deuda con talleres")).toBeVisible();
  let firstBalance: number | undefined;
  for (const [period, label] of [
    ["month", "Este mes"],
    ["quarter", "Últimos 3 meses"],
    ["year", "Este año"],
  ] as const) {
    const report = financeDashboardData(
      snapshot.rows,
      period,
      hoy,
      undefined,
      snapshot.accounts,
    );
    const { data, error } = await api.rpc("informes", {
      desde: report.range.start,
      hasta: hoy,
    });
    expect(error).toBeNull();
    expect(report.flows.incoming.total).toBe(Number(data.periodo.entradas));
    expect(report.flows.outgoing.total).toBe(Number(data.periodo.salidas));
    expect(report.cash.net).toBe(Number(data.saldo));
    firstBalance ??= report.cash.net;
    expect(report.cash.net).toBe(firstBalance);
    expect(report.cash.available).toBe(Number(data.disponible));
    expect(report.payableToOwners.held).toBe(Number(data.reservado));
    expect(report.workshops.total).toBe(Number(data.deudas.taller));
    expect(report.credits.total).toBe(Number(data.deudas.creditos));
    expect(report.pendingExpenses.total).toBe(Number(data.deudas.gastos));
    expect(report.receivables.total).toBe(Number(data.deudas.cobrar));
    expect(report.sales.gross.total).toBe(Number(data.periodo.ventas));
    expect(report.sales.revenue.total).toBe(
      Number(data.periodo.ingreso_comercial),
    );
    expect(data.meses).toHaveLength(6);
    for (const [i, m] of home.months.entries()) {
      expect(m.start).toBe(data.meses[i].mes);
      expect(m.own).toBe(data.meses[i].propios);
      expect(m.mandates).toBe(data.meses[i].mandatos);
    }
    await button(label).click();
    await expect(button(label)).toHaveAttribute("aria-pressed", "true");
    await page.getByText("Desglose del período").click();
    const bookSection = page
      .locator(".finance-breakdown-grid section")
      .filter({ hasText: "Libro de caja y bancos" });
    await expect(bookSection).toContainText(
      amountLabel(Number(data.periodo.entradas), "$"),
    );
    await expect(bookSection).toContainText(
      amountLabel(Number(data.periodo.salidas), "$"),
    );
  }
});
test("Gestión reintenta un pago con respuesta perdida sin duplicar el egreso", async ({
  page,
}) => {
  const { run, hoy, cash, balance, open, field, panel, dialog, save } =
    await setup(page);
  await run("operar_caja", "apertura", {
    cuenta_id: cash.id,
    fecha: hoy,
    importe: "500",
    sentido: "ingreso",
    motivo: "Prueba",
  });
  const expense = await run("operar_comercio", "gasto", {
    fecha: hoy,
    importe: "3000",
    concepto: "Servicio pendiente",
    categoria: "Variable",
  });
  await open("gastos", expense.id);
  await field("amount").fill("500");
  await field("account").selectOption(cash.id);
  const keys: string[] = [];
  await page.route("**/api/panel", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    keys.push(route.request().headers()["x-peticion"]);
    if (keys.length > 1) return route.continue();
    const committed = await route.fetch();
    expect(committed.status()).toBe(200);
    await route.abort("connectionreset");
  });
  const pay = dialog.getByRole("button", { name: "Registrar pago de gasto" });
  await pay.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "No se recibió confirmación",
  );
  expect(await balance(cash.id)).toBe(0);
  await field("amount").fill("800");
  await pay.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "El envío anterior quedó sin confirmar",
  );
  expect(keys).toHaveLength(1);
  await field("amount").fill("500");
  await save("Registrar pago de gasto");
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(await balance(cash.id)).toBe(0);
  const snapshot = await panel();
  expect(snapshot.rows.find((r) => r.id === expense.id)?.v.outstanding).toBe(
    2500,
  );
  expect(
    snapshot.rows.filter(
      (r) =>
        r.kind === "cuentas" &&
        r.v.accountId === cash.id &&
        r.v.operation === "Egreso",
    ),
  ).toHaveLength(1);
});

for (const width of [390, 1280]) {
  test(`Gestión · crédito, desembolso parcial y Agenda a ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    const {
      go,
      open,
      button,
      dialog,
      field,
      hoy,
      patente,
      save,
      panel,
      balance,
      cash,
    } = await setup(page);
    await go("creditos");
    await button("Nuevo crédito").click();
    await expect(field("category")).toHaveCount(0);
    await field("name").fill("Financiera " + patente);
    await field("amount").fill("10000");
    await field("date").fill(hoy);
    await field("due").fill(hoy);
    const credit = await save();
    expect(await balance(cash.id)).toBe(0);
    await open("creditos", credit.id);
    await expect(button("Guardar cambios")).toHaveCount(0);
    await dialog.getByLabel("Importe recibido").fill("3000");
    await dialog.getByLabel("Cuenta de ingreso").selectOption(cash.id);
    await save("Registrar ingreso del crédito");
    expect(await balance(cash.id)).toBe(3000);
    const snapshot = await panel();
    expect(snapshot.rows.find((r) => r.id === credit.id)?.v.receivable).toBe(
      7000,
    );
    const scheduled = snapshot.rows.find(
      (r) => r.v.credit === credit.id && r.v.status === "Programado",
    )!;
    await open("agenda", scheduled.id);
    await expect(field("credit")).toHaveValue(credit.id);
    await expect(dialog.getByRole("button", {name:"Nuevo crédito"})).toHaveCount(0);
    await expect(
      field("status").locator("option[value=Programado]"),
    ).toHaveCount(0);
    await field("amount").fill("500");
    await field("account").selectOption(cash.id);
    await save();
    expect(await balance(cash.id)).toBe(2500);
    await open("agenda", scheduled.id);
    expect(
      (await panel()).rows.find((r) => r.id === scheduled.id)?.v.amount,
    ).toBe(9500);
  });
}
test("Gestión consulta el recibo tras recargar y evita repetir un pago confirmado", async ({
  page,
}) => {
  const { run, hoy, cash, balance, open, field, dialog } = await setup(page);
  await run("operar_caja", "apertura", {
    cuenta_id: cash.id,
    fecha: hoy,
    importe: "500",
    sentido: "ingreso",
    motivo: "Prueba",
  });
  const expense = await run("operar_comercio", "gasto", {
    fecha: hoy,
    importe: "3000",
    concepto: "Recibo tras corte",
    categoria: "Variable",
  });
  let sent = 0;
  await page.route("**/api/panel", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent++;
    const result = await route.fetch();
    expect(result.status()).toBe(200);
    await route.abort("connectionreset");
  });
  for (const message of [
    "No se recibió confirmación",
    "El envío anterior ya se registró",
    "El envío anterior ya se registró",
  ]) {
    await open("gastos", expense.id);
    await field("amount").fill("500");
    await field("account").selectOption(cash.id);
    await dialog
      .getByRole("button", { name: "Registrar pago de gasto" })
      .click();
    await expect(dialog.getByRole("alert")).toContainText(message);
    expect(await balance(cash.id)).toBe(0);
  }
  expect(sent).toBe(1);
});

test("Una ficha abierta no confirma en nombre de otra sesión", async ({
  page,
}) => {
  const { go, button, field, save, panel, patente } = await setup(page);
  await go("creditos");
  await button("Nuevo crédito").click();
  await field("name").fill("Sesión " + patente);
  await field("amount").fill("100");
  const other = await commercialUser(page);
  const login = await page.request.post("/api/panel", {
    data: { action: "login", email: other.email, key: other.password },
  });
  expect(login.ok()).toBeTruthy();
  await save("Guardar cambios", 409);
  await expect(field("amount")).toHaveValue("100");
  expect(
    (await panel()).rows.some((r) => r.v.name === "Sesión " + patente),
  ).toBe(false);
});

test("Cheque vencido sin venta, edición, cobro único y cuenta renombrada", async ({
  page,
}) => {
  const {
    go,
    open,
    button,
    field,
    save,
    bank,
    balance,
    hoy,
    patente,
    dialog,
    panel,
  } = await setup(page);
  await go("cuentas");
  await button("Editar cuenta").click();
  await dialog.getByLabel("Cuenta a editar").selectOption(bank.id);
  await field("name").fill("Banco " + patente);
  await save();
  expect((await panel()).accounts?.find((a) => a.id === bank.id)?.nombre).toBe(
    "Banco " + patente,
  );
  await go("cheques");
  await button("Nuevo cheque").click();
  await field("category").selectOption("Tercero");
  await field("name").fill(patente);
  await field("bank").fill("Entidad");
  await field("amount").fill("1300");
  await field("due").fill("2020-01-01");
  const check = await save();
  await open("cheques", check.id);
  await expect(field("status").locator("option:checked")).toHaveText("Vencido");
  await field("amount").fill("1300,25");
  expect((await save()).v.amount).toBe(1300.25);
  await open("cheques", check.id);
  await field("status").selectOption("Cobrado");
  await field("settlementAccount").selectOption(bank.id);
  await field("settlementDate").fill(hoy);
  const settled = await save();
  expect(settled.v.bankMovement).toBeTruthy();
  expect(await balance(bank.id)).toBe(1300.25);
  await open("cheques", check.id);
  await expect(button("Guardar cambios")).toHaveCount(0);
});

test("Conciliación con dos asientos iguales y anulación de un cheque libre", async ({ page }) => {
  const { run, bank, balance, hoy, open, field, save, panel, button, patente } =
    await setup(page);
  const amount = "321.75";
  const statement = (motivo: string) =>
    run("operar_caja", "bancario", {
      cuenta_id: bank.id, fecha: hoy, sentido: "ingreso", importe: amount, motivo,
    });
  const first = await statement("Extracto A");
  const second = await statement("Extracto B");
  const check = (numero: string) =>
    run("operar_caja", "tercero", {
      numero, banco: "Prueba", importe: amount, vencimiento: hoy,
    });
  const paid = await check(patente + "1");
  const cancelled = await check(patente + "2");
  expect(await balance(bank.id)).toBe(643.5);
  await open("cheques", paid.id);
  await field("status").selectOption("Cobrado");
  await field("settlementAccount").selectOption(bank.id);
  const candidates = field("settlementMovement");
  await expect(candidates.locator("option")).toHaveCount(3);
  await expect(candidates).toHaveValue("");
  expect(await candidates.evaluate((el: HTMLSelectElement) => el.validity.valueMissing)).toBe(true);
  await candidates.selectOption(second.id);
  expect((await save()).v.bankMovement).toBe(second.id);
  const rows = (await panel()).rows;
  expect(rows.find(r => r.id === first.id)?.v.reversible).toBe(1);
  expect(rows.find(r => r.id === second.id)?.v.reversible).toBe(0);
  await open("cheques", cancelled.id);
  await field("status").selectOption("Anulado");
  await field("chequeReason").fill("Error de carga sintético");
  expect((await save()).v.status).toBe("Anulado");
  await open("cheques", cancelled.id);
  await expect(button("Guardar cambios")).toHaveCount(0);
  expect(await balance(bank.id)).toBe(643.5);
});

test("Gasto futuro pendiente y egreso rechazado sin fondos", async ({
  page,
}) => {
  const { go, button, field, save, dialog, hoy, cash, balance, patente } =
    await setup(page);
  await go("gastos");
  await button("Nuevo gasto").click();
  await field("category").selectOption("Variable");
  await field("name").fill("Servicio " + patente);
  await field("date").fill(hoy);
  await field("amount").fill("1200");
  await field("method").selectOption("Efectivo");
  await field("account").selectOption(cash.id);
  await save(undefined, 409);
  await expect(dialog.getByRole("alert")).toContainText("Saldo insuficiente");
  await field("method").selectOption("Pendiente");
  await field("date").fill("2099-01-01");
  expect((await save()).v.outstanding).toBe(1200);
  expect(await balance(cash.id)).toBe(0);
});
