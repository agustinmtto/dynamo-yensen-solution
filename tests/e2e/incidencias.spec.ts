import { expect, test } from "@playwright/test";
import type { Item, Store } from "../../app/business";
import { paginatePanelList, type ListPage } from "../../app/gestion/listData";
import { commercialUser } from "./commercial-user";

const unit = (
  id: string,
  name: string,
  state: string,
  date: string,
  entryType = "Propio",
  entryLoadedAt = date,
): Item => ({
  id,
  kind: "vehiculos",
  rev: 1,
  issue: "",
  suggest: "",
  v: {
    name,
    brand: "Ford",
    model: name,
    plate: id,
    state,
    date,
    entryType,
    entryLoadedAt,
    price: 600000,
    publicationStatus: "publicado",
  },
});
const rows: Item[] = [
  unit("R1", "Reservado", "Reservado", "2026-12-23"),
  unit("D1", "Disponible anterior", "Disponible", "2026-12-22"),
  unit("F1", "Retirado", "Fuera de stock", "2026-12-23"),
  unit("M1", "Por mandato", "Disponible", "2026-12-23", "Mandato de venta"),
  unit("P1", "Preparación", "En preparación", "2026-12-23"),
  unit("D2", "Disponible reciente", "Disponible", "2026-12-23"),
  unit(
    "D3",
    "Disponible último",
    "Disponible",
    "2026-12-23",
    "Propio",
    "2026-12-23T12:00:00Z",
  ),
  {
    id: "M2",
    kind: "mandatos",
    rev: 1,
    issue: "",
    suggest: "",
    v: {
      car: "M1",
      name: "Titular sintético",
      status: "Activo",
      agreedPrice: 500000,
      commission: 10,
      commissionType: "Porcentaje",
      date: "2026-12-23",
      tax: "20123456789",
    },
  },
];

test("Listado real de stock · filtro, orden, dos páginas y recarga", async ({ page }) => {
  const { run, email, password, patente } = await commercialUser(page);
  const prefix = "Lote" + patente;
  const models = Array.from({ length: 31 }, (_, i) =>
    prefix + " " + String(31 - i).padStart(2, "0"),
  );
  for (const model of models) {
    await run("operar_stock", "ingresar", {
      tipo: "propio", marca: "Ford", modelo: model,
      fecha_ingreso: "2024-01-" + model.slice(-2),
    });
  }
  const extra = await run("operar_stock", "ingresar", {
    tipo: "propio", marca: "Ford", modelo: prefix + " reservado", fecha_ingreso: "2024-01-01",
  });
  await run("operar_stock", "reservar", { id: extra.id, version: 1 });
  const login = await page.request.post("/api/panel", {
    data: { action: "login", email, key: password },
  });
  expect(login.ok()).toBeTruthy();
  await page.goto("/gestion#vehiculos");
  const entries = page.locator(".record-entry .mainText");
  const nav = page.getByRole("navigation", { name: "Paginación de registros" });
  const search = page.getByPlaceholder("Buscar en esta sección");
  const filter = page.getByLabel("Filtrar", { exact: true });
  for (let pass = 0; pass < 2; pass++) {
    if (pass) await page.reload();
    await search.fill(prefix);
    await expect(nav).toContainText("32 registros");
    await filter.selectOption("En preparación");
    await expect(nav).toContainText("Página 1 de 2 · 31 registros");
    await expect(entries).toHaveCount(30);
    await expect(entries).toContainText(models.slice(0, 30));
    await nav.getByText("Siguiente").click();
    await expect(entries).toHaveCount(1);
    await expect(entries).toContainText(models[30]);
    await expect(nav.getByText("Siguiente")).toBeDisabled();
    await nav.getByText("Anterior").click();
    await expect(entries).toHaveCount(30);
    await filter.selectOption("Reservado");
    await expect(entries).toHaveCount(1);
    await expect(entries).toContainText(prefix + " reservado");
    await expect(nav).toHaveCount(0);
  }
});

for (const width of [390, 1280]) {
  test(`Incidencias · orden, fichas, modales y precios de mandato a ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/panel**", async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.has("list")) return route.fulfill({ json: paginatePanelList(rows, params.get("list") as ListPage, params.get("query") ?? "", params.get("filter") ?? "", Number(params.get("page") ?? 0)) });
      if (new URL(route.request().url()).searchParams.has("history"))
        return route.fulfill({ json: [] });
      return route.fulfill({
        json: {
          actor: "sintético",
          rows,
          accounts: [],
          creditors: [],
          permissions: [
            "stock.ver",
            "stock.editar",
            "personas.ver",
            "mandatos.gestionar",
            "comercio.ver",
            "ventas.registrar",
            "caja.ver",
          ],
        },
      });
    });
    await page.goto("/gestion#vehiculos");
    const entries = page.locator(".record-entry .mainText");
    const names = [
      "Disponible último",
      "Disponible reciente",
      "Disponible anterior",
      "Por mandato",
      "Reservado",
      "Preparación",
      "Retirado",
    ];
    for (const [index, name] of names.entries())
      await expect(entries.nth(index)).toContainText(name);
    await page.reload();
    for (const [index, name] of names.entries())
      await expect(entries.nth(index)).toContainText(name);
    await page
      .getByRole("button", { name: "Registrar venta de Por mandato" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByText("Precio público", { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByText("Precio acordado", { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByText("ARS 600.000", { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByText("ARS 500.000", { exact: true }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Cerrar" }).click();
    await page
      .locator(".record-entry")
      .filter({ hasText: "Por mandato" })
      .click();
    await expect(
      dialog.getByRole("heading", { name: /Vehículo:.*Por mandato/ }),
    ).toBeVisible();
    const radius = await dialog.evaluate(
      (el) => getComputedStyle(el).borderTopLeftRadius,
    );
    expect(parseFloat(radius)).toBeGreaterThan(0);
    await dialog.getByRole("button", { name: "Consultar mandato" }).click();
    await expect(
      dialog.getByRole("heading", { name: /Mandato:.*Titular sintético/ }),
    ).toBeVisible();
    const back = dialog.getByRole("button", {
      name: "Volver al registro anterior",
    });
    await dialog.locator(".inside").evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(back).toBeInViewport();
    await back.click();
    await expect(
      dialog.getByRole("heading", { name: /Vehículo:/ }),
    ).toBeVisible();
  });
}

test("Incidencias · reingreso y ciclo de baja de personas en Gestión", async ({
  page,
}) => {
  const { run, patente, hoy, email, password } = await commercialUser(page);
  const unit = await run("operar_stock", "ingresar", {
    tipo: "propio",
    marca: "Prueba",
    modelo: "Reingreso",
    patente,
    fecha_ingreso: hoy,
    costo_ingreso: "1000",
  });
  await run("operar_stock", "retirar", { ...unit, motivo: "Retiro de prueba" });
  const person = await run("guardar_persona", "crear", {
    tipo: "humana",
    nombre: "0000 Persona " + patente,
    roles: ["cliente"],
  });
  expect(
    (
      await page.request.post("/api/panel", {
        data: { action: "login", email, key: password },
      })
    ).ok(),
  ).toBeTruthy();
  const panel = async (): Promise<Store> =>
    await (await page.request.get("/api/panel")).json();
  const dialog = page.getByRole("dialog");
  await page.goto("/gestion#vehiculos");
  await page.getByPlaceholder("Buscar en esta sección").fill("#" + unit.id);
  await page.locator(".record-entry").click();
  await dialog.getByRole("button", { name: "Registrar reingreso" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Registrar reingreso" }),
  ).toBeVisible();
  await dialog.locator('[name="opening"]').fill("2500");
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/panel") && r.request().method() === "POST",
  );
  await dialog
    .getByRole("button", { name: "Guardar cambios", exact: true })
    .click();
  const saved = await response;
  expect(saved.status(), await saved.text()).toBe(200);
  const snapshot = await panel();
  const old = snapshot.rows.find((r) => r.id === unit.id)!;
  const current = snapshot.rows.find(
    (r) => r.v.vehicleId === old.v.vehicleId && r.id !== old.id,
  )!;
  expect(current.v.opening).toBe(2500);
  expect(old.v.opening).toBe(1000);
  expect(old.v.state).toBe("Fuera de stock");
  await page.goto("/gestion#clientes");
  await page.getByPlaceholder("Buscar en esta sección").fill("#" + person.id);
  await page.locator(".record-entry").click();
  await dialog
    .getByRole("button", { name: "Dar de baja", exact: true })
    .click();
  await dialog.getByLabel("Motivo de baja").fill("Baja de prueba");
  await dialog.getByRole("button", { name: "Confirmar baja" }).click();
  await expect(dialog).toHaveCount(0);
  expect((await panel()).rows.some((r) => r.id === person.id)).toBeFalsy();
  await page
    .getByRole("button", { name: "Administrar personas y papelera" })
    .click();
  await dialog.getByRole("button", { name: "Ver papelera" }).click();
  const deleted = dialog
    .locator(".relation")
    .filter({ hasText: "0000 Persona " + patente });
  await deleted.getByRole("button", { name: "Restaurar" }).click();
  await dialog.getByLabel("Motivo").fill("Restauración de prueba");
  const restoring = page.waitForResponse(
    (r) => r.url().endsWith("/api/panel") && r.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  const restored = await restoring;
  expect(restored.status(), await restored.text()).toBe(200);
  await expect(dialog.getByLabel("Motivo")).toHaveCount(0);
  await expect(deleted).toHaveCount(0);
  expect((await panel()).rows.some((r) => r.id === person.id)).toBeTruthy();
});

test("Incidencias · mensajes de cheque futuro y patente repetida desde API", async ({
  page,
}) => {
  const { run, patente, hoy, email, password } = await commercialUser(page);
  const bank = await run("operar_caja", "cuenta", {
    nombre: "Banco " + patente,
    tipo: "banco",
    banco: "Prueba",
  });
  const check = await run("operar_caja", "tercero", {
    numero: patente,
    banco: "Prueba",
    librador: "Librador",
    importe: "40000",
    vencimiento: "2099-01-01",
  });
  const unit = await run("operar_stock", "ingresar", {
    tipo: "propio",
    marca: "Prueba",
    modelo: "Patente",
    patente,
    fecha_ingreso: hoy,
  });
  expect(
    (
      await page.request.post("/api/panel", {
        data: { action: "login", email, key: password },
      })
    ).ok(),
  ).toBeTruthy();
  async function panel(): Promise<Store> {
    return (await page.request.get("/api/panel")).json();
  }
  const before = await panel();
  const request = (data: object) =>
    page.request.post("/api/panel", {
      headers: { "x-peticion": crypto.randomUUID() },
      data,
    });
  const duplicate = await request({
    kind: "vehiculos",
    v: {
      brand: "Prueba",
      model: "Duplicado",
      plate: patente,
      entryType: "Propio",
      state: "En preparación",
    },
  });
  expect(duplicate.status()).toBe(409);
  expect((await duplicate.json()).error).toContain(
    "Ya existe un vehículo con esa patente",
  );
  const cheque = before.rows.find((r) => r.id === check.id)!;
  const future = await request({
    kind: "cheques",
    id: check.id,
    rev: cheque.rev,
    v: {
      status: "Cobrado",
      settlementDate: "2099-01-01",
      settlementAccount: bank.id,
    },
  });
  expect(future.status()).toBe(409);
  expect((await future.json()).error).toContain("no puede ser futura");
  const after = await panel();
  expect(after.rows.find((r) => r.id === check.id)?.v.status).toBe(
    cheque.v.status,
  );
  expect(
    after.rows.filter((r) => r.kind === "cuentas" && r.v.accountId === bank.id),
  ).toHaveLength(0);
  expect(
    after.rows
      .filter((r) => r.kind === "vehiculos" && r.v.plate === patente)
      .map((r) => r.id),
  ).toEqual([unit.id]);
  await page.goto("/gestion#cheques");
  await page.getByPlaceholder("Buscar en esta sección").fill("#" + check.id);
  await page.locator(".record-entry").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('[name="status"]').selectOption("Cobrado");
  await expect(dialog.locator('[name="settlementDate"]')).toHaveAttribute(
    "max",
    hoy,
  );
});
