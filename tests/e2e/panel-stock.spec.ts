import { expect, test } from "@playwright/test";
import { commercialUser } from "./commercial-user";

for (const width of [1280, 390]) {
  test(`Stock · editar sin pisar un anuncio en otra sesión a ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { run, patente, hoy, email, password } = await commercialUser(page);
    const unit = await run("operar_stock", "ingresar", {
      marca: "Ford",
      modelo: "Fiesta",
      patente,
      chasis: "TEST" + patente,
      version_modelo: "TEST LX",
      km: 100,
      costo_ingreso: "123456",
      tipo: "propio",
      fecha_ingreso: hoy,
    });
    const ad = await run("editar_publicacion", "guardar", {
      version: 0,
      ingreso_id: unit.id,
      descripcion: "Anterior",
      precio_ars: "5000000",
    });
    const login = await page.request.post("/api/panel", {
      data: { action: "login", email, key: password },
    });
    expect(login.status()).toBe(200);
    const dialog = page.getByRole("dialog");
    const field = (name: string) => dialog.locator(`[name="${name}"]`);
    const open = async () => {
      await page.goto("/gestion#vehiculos");
      await page.reload();
      await page.getByPlaceholder("Buscar en esta sección").fill("#" + unit.id);
      await page.locator("button.record-entry").click();
      await expect(field("modelVersion")).toHaveCount(0);
      await expect(field("chassis")).toHaveCount(0);
      const snapshot = await (await page.request.get("/api/panel")).json();
      const stored = snapshot.rows.find((r: {id:string}) => r.id === unit.id);
      expect(stored.v.modelVersion).toBe("TEST LX");
      expect(stored.v.chassis).toBe("TEST" + patente);
      await expect(
        dialog.getByRole("button", { name: "Mandato de venta" }),
      ).toBeDisabled();
      await expect(field("opening")).toHaveAttribute("type", "hidden");
    };
    const save = async (status: number) => {
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/panel") && r.request().method() === "POST",
      );
      await dialog
        .getByRole("button", { name: "Guardar cambios", exact: true })
        .click();
      const result = await response;
      expect(result.status(), await result.text()).toBe(status);
    };
    await open();
    await field("km").fill("220");
    const newer = await run("editar_publicacion", "guardar", {
      ...ad,
      ingreso_id: unit.id,
      descripcion: "Actual",
      precio_ars: "6200000",
    });
    await save(200);
    await open();
    await expect(field("km")).toHaveValue("220");
    await expect(field("note")).toHaveValue("Actual");
    await expect(field("price")).toHaveValue("6.200.000");
    await field("price").fill("6300000");
    await run("editar_publicacion", "guardar", {
      ...newer,
      ingreso_id: unit.id,
      descripcion: "Otra sesión",
      precio_ars: "6400000",
    });
    await save(409);
    await expect(dialog).toContainText("La publicación cambió");
    await expect(field("price")).toHaveValue("6.300.000");
    await open();
    await expect(field("price")).toHaveValue("6.400.000");
    await expect(field("note")).toHaveValue("Otra sesión");
  });
}
