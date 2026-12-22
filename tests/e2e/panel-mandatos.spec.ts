import { expect, test } from "@playwright/test";
import type { Store } from "../../app/business";
import { commercialUser } from "./commercial-user";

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
      fecha_ingreso: hoy,
      tipo: "mandato",
      titular_id: persona.id,
      desde: hoy,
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
    await expect(field("commission")).toHaveAttribute("type", "hidden");
    await field("phone").fill("2222222222");
    await field("agreement").fill("Referencia nueva");
    await save();
    await open("mandatos", mandate.id);
    await expect(field("agreement")).toHaveValue("Referencia nueva");
    await open("mecanicos", persona.id);
    await expect(field("phone")).toHaveValue("2222222222");
    await expect(field("note")).toHaveValue("Anterior");
    await field("note").fill("Actualizada");
    await save();
    await open("clientes", persona.id);
    await expect(field("note")).toHaveValue("Actualizada");
    await expect(field("phone")).toHaveValue("2222222222");
    await open("vehiculos", unit.id);
    await field("state").selectOption("Fuera de stock");
    await field("withdrawalReason").fill("Devuelto al titular");
    await save();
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
