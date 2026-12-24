import { expect, test } from "@playwright/test";
import type { Store } from "../../app/business";
import { commercialUser } from "./commercial-user";
import { execFileSync } from "node:child_process";
import { localContainer } from "./local";

for (const width of [1280, 390]) {
  test(`Gestión · titular, cliente y taller en una persona a ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { run, patente, hoy, email, password } = await commercialUser(page);
    const persona = await run("guardar_persona", "crear", {
      tipo: "humana",
      nombre: "Persona " + patente,
      roles: ["cliente", "titular", "taller"],
      telefono: "1111111111",
      notas: "Anterior",
    });
    const unit = await run("operar_stock", "ingresar", {
      marca: "Marca",
      modelo: "Modelo",
      patente,
      fecha_ingreso: "2024-01-01",
      tipo: "mandato",
      titular_id: persona.id,
      desde: "2024-01-01",
      hasta: "2099-01-01",
      precio_acordado: "100000",
      tipo_comision: "porcentual",
      valor_comision: "12",
      referencia: "Anterior",
    });
    const login = await page.request.post("/api/panel", {
      data: { action: "login", email, key: password },
    });
    expect(login.status()).toBe(200);
    const panel: Store = await (await page.request.get("/api/panel")).json();
    const mandate = panel.rows.find(
      (r) => r.kind === "mandatos" && r.v.car === unit.id,
    )!;
    const dialog = page.getByRole("dialog");
    const field = (name: string) => dialog.locator('[name="' + name + '"]');
    const open = async (section: string, id: string) => {
      await page.goto("/gestion#" + section);
      await page.reload();
      await page.getByPlaceholder("Buscar en esta sección").fill("#" + id);
      await page.locator("button.record-entry").click();
    };
    const save = async () => {
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/panel") && r.request().method() === "POST",
      );
      await dialog
        .getByRole("button", { name: "Guardar cambios", exact: true })
        .click();
      const result = await response;
      expect(result.status(), result.ok() ? "" : await result.text()).toBe(200);
      await expect(dialog).toHaveCount(0);
    };
    await open("mandatos", mandate.id);
    await expect(field("commission")).toBeEditable();
    await field("commission").fill("10");
    await field("agreedPrice").fill("120000");
    await field("phone").fill("2222222222");
    await field("agreement").fill("Referencia nueva");
    await save();
    await open("mandatos", mandate.id);
    await expect(field("agreement")).toHaveValue("Referencia nueva");
    const edited: Store = await (await page.request.get("/api/panel")).json();
    expect(edited.rows.find(r => r.id === mandate.id)?.v).toMatchObject({
      agreedPrice: 120000, commission: 10,
    });
    if (width === 390) {
      const pdf = Buffer.from("%PDF-1.4\n% sintético\n%%EOF");
      await field("agreementFile").setInputFiles({
        name: "prueba.pdf",
        mimeType: "application/pdf",
        buffer: pdf,
      });
      const keys: string[] = [];
      await page.route("**/api/panel", async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        keys.push(route.request().headers()["x-peticion"]);
        if (keys.length === 1)
          return route.fulfill({
            status: 503,
            json: { error: "Storage no disponible" },
          });
        const committed = await route.fetch();
        expect(committed.status()).toBe(200);
        await route.abort("connectionreset");
      });
      const submit = dialog.getByRole("button", {
        name: "Guardar cambios",
        exact: true,
      });
      for (const message of [
        "No se recibió confirmación",
        "No se recibió confirmación",
        "ya se registró",
      ]) {
        await submit.click();
        await expect(dialog.getByRole("alert")).toContainText(message);
      }
      expect(keys).toHaveLength(2);
      expect(keys[1]).toBe(keys[0]);
      await page.unroute("**/api/panel");
      await open("mandatos", mandate.id);
      const url = await dialog
        .getByText("Descargar acuerdo guardado")
        .getAttribute("href");
      expect(await (await page.request.get(url!)).body()).toEqual(pdf);
    }
    await open("mecanicos", persona.id);
    await expect(field("phone")).toHaveValue("2222222222");
    await expect(field("note")).toHaveValue("Anterior");
    await field("note").fill("Actualizada");
    await save();
    await open("clientes", persona.id);
    await expect(field("note")).toHaveValue("Actualizada");
    await expect(field("phone")).toHaveValue("2222222222");
    if (width === 1280) {
      // Simular el paso del tiempo solo para el acuerdo de esta prueba.
      expect(hoy > "2024-01-02").toBeTruthy();
      const changed = execFileSync("docker", [
        "exec", localContainer, "psql", "-U", "postgres", "-XqAt", "-v", "ON_ERROR_STOP=1",
        "-c", `update negocio.mandatos set hasta='2024-01-02'
          where id='${mandate.id}' and ingreso_id='${unit.id}' and estado='activo' returning id`,
      ], { encoding: "utf8" }).trim();
      expect(changed).toBe(mandate.id);
      await page.goto("/gestion#vehiculos");
      await page.reload();
      await page.getByPlaceholder("Buscar en esta sección").fill("#" + unit.id);
      await expect(page.locator(".vehicleRow .reserveIcon")).toBeDisabled();
      await expect(page.locator(".vehicleRow .sellIcon")).toBeDisabled();
    }
    await open("vehiculos", unit.id);
    if (width === 1280) await expect(dialog.getByText(/Mandato vencido/)).toBeVisible();
    await field("state").selectOption("Fuera de stock");
    await field("withdrawalReason").fill("Devuelto al titular");
    await save();
    const closed: Store = await (await page.request.get("/api/panel")).json();
    expect(closed.rows.find(r => r.id === mandate.id)?.v.mandateState).toBe(
      width === 1280 ? "vencido" : "devuelto",
    );
    await open("mandatos", mandate.id);
    await expect(field("commission")).toHaveAttribute("type", "hidden");
    await expect(dialog.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    await open("vehiculos", unit.id);
    await dialog.getByText(/Cambios guardados/).click();
    await expect(
      dialog.getByText("Motivo · Devuelto al titular"),
    ).toBeVisible();
    await expect(dialog.locator(".change").first()).toContainText(
      "Comercio de prueba",
    );
  });
}

for (const width of [390, 1280]) {
  test(
    "Alta de mandato desde Gestión, cancelación y contraste en Stock y Personas a " +
      width +
      " px",
    async ({ page, request }) => {
      const { api, email, password, patente, hoy } = await commercialUser(page);
      await page.setViewportSize({ width, height: 900 });
      const login = await page.request.post("/api/panel", {
        data: { action: "login", email, key: password },
      });
      expect(login.status()).toBe(200);
      const tax =
        "20" + String(parseInt(patente, 16)).padStart(10, "0").slice(-9);
      const name = "000 Titular " + patente;
      const dialog = page.getByRole("dialog");
      const field = (name: string) => dialog.locator('[name="' + name + '"]');
      const start = async () => {
        await page
          .getByRole("button", { name: "Nuevo vehículo", exact: true })
          .click();
        await dialog
          .getByRole("button", { name: "Mandato de venta", exact: true })
          .press("Enter");
        await field("mandate_name").fill(name);
      };
      await page.goto("/gestion#vehiculos");
      await start();
      await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      const people = async () =>
        (await api.rpc("listar_personas", { papelera: false, pagina: 0 })).data
          .filas;
      expect(JSON.stringify(await people())).not.toContain(name);
      await start();
      for (const [key, value] of Object.entries({
        brand: "Ford",
        body: "Auto",
        gear: "Manual",
        state: "En preparación",
        mandate_commissionType: "Porcentaje",
      }))
        await field(key).selectOption({ label: value });
      for (const [key, value] of Object.entries({
        model: "Ka",
        plate: patente,
        mandate_phone: "1111111111",
        mandate_tax: tax,
        mandate_date: hoy,

        mandate_agreedPrice: "1000000",
        mandate_commission: "12",
        mandate_agreement: "Referencia " + patente,
      }))
        await field(key).fill(value);
      await expect(field("mandate_due")).not.toHaveAttribute("required", "");
      await expect(field("plate")).toHaveAttribute("required", "");
      const saved = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/panel") && r.request().method() === "POST",
        { timeout: 15000 },
      );
      await dialog
        .getByRole("button", { name: "Guardar cambios", exact: true })
        .click();
      const response = await saved;
      expect(
        response.status(),
        response.ok() ? "" : await response.text(),
      ).toBe(200);
      const car = (await response.json()).row;
      await page.reload();
      const snapshot: Store = await (
        await page.request.get("/api/panel")
      ).json();
      const mandate = snapshot.rows.find(
        (r) => r.kind === "mandatos" && r.v.car === car.id,
      )!;
      expect(mandate.v).toMatchObject({
        name,
        tax,
        agreement: "Referencia " + patente,
        commission: 12,
        agreedPrice: 1000000,
      });
      const stock = await api.rpc("listar_stock", {
        buscar: patente,
        vista: "actual",
        pagina: 0,
      });
      expect(stock.data.filas[0].mandato).toMatchObject({
        titular: name,
        referencia: "Referencia " + patente,
      });
      expect(await people()).toContainEqual(
        expect.objectContaining({ nombre: name, documento_fiscal: tax }),
      );
      const publicData = await (await request.get("/api/catalogo")).text();
      for (const value of [tax, patente, name])
        expect(publicData).not.toContain(value);
    },
  );
}
