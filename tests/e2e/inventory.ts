import { localUrl } from "./local";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const inventoryApi = () =>
  createClient(localUrl, "unused", { db: { schema: "api" } });
import { stock } from "../../src/modules/inventory/application/contracts";

export async function inventoryFlow(
  admin: Page,
  reader: Page,
  api: ReturnType<typeof inventoryApi>,
  expireMandate: (id: string) => void,
) {
  const units = async () =>
    stock.parse(
      (
        await api.rpc("listar_stock", {
          buscar: "",
          vista: "actual",
          pagina: 0,
        })
      ).data,
    );
  const record = admin.getByRole("region", { name: "Ford Ka" });
  await test.step("Ingreso, reserva simple y liberación", async () => {
    await admin.goto("/stock");
    const own = admin
      .locator("details")
      .filter({ has: admin.getByText("Nuevo ingreso propio", { exact: true }) })
      .first();
    await own.locator("summary").click();
    await own.getByLabel("Marca").fill("Ford");
    await own.getByLabel("Modelo", { exact: true }).fill("Ka");
    await own.getByLabel("Patente").fill("AB 123 CD");
    await own.getByLabel("Costo de ingreso").fill("7000000,50");
    await own.getByText("Registrar ingreso").click();
    await expect(record).toBeVisible();
    await record.getByText("Reservar", { exact: true }).click();
    await record.getByText("Confirmar reserva").click();
    await expect(
      record.getByText("Sin vencimiento", { exact: false }),
    ).toBeVisible();
    await record.getByText("Liberar reserva").click();
    await expect(
      record.getByText("En preparación", { exact: true }),
    ).toBeVisible();
    await record.getByText("Marcar disponible").click();
    await expect(record.getByText("Disponible", { exact: true })).toBeVisible();
    await reader.goto("/stock");
    await expect(reader.getByText("Ford Ka")).toBeVisible();
    await expect(reader.getByText(/7000000|AB123CD|Reservar/)).toHaveCount(0);
  });
  await test.step("Un solo ingreso y una sola reserva concurrente", async () => {
    const {
      filas: [p],
      hoy,
    } = await units();
    const intake = await api.rpc("operar_stock", {
      accion: "ingresar",
      clave_peticion: randomUUID(),
      datos: { vehiculo_id: p.vehiculo_id, fecha_ingreso: hoy, tipo: "propio" },
    });
    expect(intake.error?.message).toBe("conflicto");
    const reserve = () =>
      api.rpc("operar_stock", {
        accion: "reservar",
        clave_peticion: randomUUID(),
        datos: { id: p.id, version: p.version, vencimiento: hoy },
      });
    const both = await Promise.all([reserve(), reserve()]);
    expect(both.filter((x) => !x.error)).toHaveLength(1);
    expect(both.filter((x) => x.error?.message === "conflicto")).toHaveLength(
      1,
    );
    const updated = (await units()).filas[0];
    expect(updated.reserva?.hasta).toBe(hoy);
    await admin.reload();
    await record.getByText("Liberar reserva").click();
    await expect(record.getByText("Disponible", { exact: true })).toBeVisible();
    await record.getByText("Retirar del stock").click();
    await record.getByLabel("Motivo").fill("Salida de prueba");
    await record.getByText("Confirmar", { exact: true }).click();
    await expect(record).toHaveCount(0);
  });
  await test.step("Reingreso por mandato y PDF privado", async () => {
    await admin.getByText("Historial", { exact: true }).click();
    await record.getByText("Reingresar por mandato").click();
    const form = record
      .locator("form:visible")
      .filter({ has: admin.getByLabel("Precio acordado") });
    await form.getByLabel("Titular").selectOption({ index: 1 });
    await form.getByLabel("Hasta").fill("2099-12-31");
    await form.getByLabel("Precio acordado").fill("8900000");
    await form.getByLabel("Valor de comisión").fill("10");
    await form.getByText("Registrar ingreso").click();
    await expect(
      record.getByRole("paragraph").filter({ hasText: "Ficha sintética" }),
    ).toContainText("31/12/2099");
    await record.getByText(/Documentos privados/).click();
    await record.getByLabel("PDF de hasta").setInputFiles({
      name: "acuerdo.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% ejemplo\n%%EOF"),
    });
    await record.getByText("Adjuntar PDF").click();
    await expect(record.getByText("Documentos privados (1)")).toBeVisible();
    await record.getByText("Documentos privados (1)").click();
    const link = await record
      .getByRole("link", { name: /acuerdo.pdf/ })
      .getAttribute("href");
    expect((await admin.request.get(link!)).status()).toBe(200);
    expect((await reader.request.get(link!)).status()).toBe(404);
    const path = new URL(link!, "http://localhost").searchParams.get("ruta")!;
    expect(
      (
        await reader.request.get(
          localUrl + "/storage/v1/object/public/mandatos/" + path,
        )
      ).ok(),
    ).toBe(false);
    const documents = record.locator("details").filter({
      has: admin.getByText("Documentos privados (1)", { exact: true }),
    });
    await documents.getByText("Dar de baja documento").click();
    await documents.getByLabel("Motivo").fill("Reemplazo");
    await documents
      .getByRole("button", { name: "Confirmar", exact: true })
      .click();
    await expect
      .poll(async () => (await admin.request.get(link!)).status())
      .toBe(404);
    await record.getByText("Documentos privados (1)").click();
    await expect(documents.getByText("acuerdo.pdf · Baja")).toBeVisible();
    await documents.getByText("Restaurar documento").click();
    await documents.getByLabel("Motivo").fill("Corrección");
    await documents
      .getByRole("button", { name: "Confirmar", exact: true })
      .click();
    await expect
      .poll(async () => (await admin.request.get(link!)).status())
      .toBe(200);
    expect((await reader.request.get(link!)).status()).toBe(404);
  });
  await test.step("Vencimiento del mandato y retiro", async () => {
    const [unit] = (await units()).filas;
    expect(unit.mandato?.estado).toBe("activo");
    expireMandate(unit.mandato!.id);
    await admin.reload();
    await expect(record.getByText("Mandato vencido")).toBeVisible();
    await expect(record.getByText("Reservar", { exact: true })).toHaveCount(0);
    await expect(record.getByText("Marcar disponible")).toHaveCount(0);
    for (const accion of ["reservar", "disponible"]) {
      const { error } = await api.rpc("operar_stock", {
        accion,
        clave_peticion: randomUUID(),
        datos: { id: unit.id, version: unit.version },
      });
      expect(error?.message).toBe("sin_vigencia");
    }
    await record.getByText("Cerrar mandato y retirar").click();
    await record
      .getByRole("textbox", { name: "Motivo" })
      .fill("Fin del mandato");
    await record
      .getByRole("button", { name: "Confirmar", exact: true })
      .click();
    await expect(record).toHaveCount(0);
    await admin.getByText("Historial", { exact: true }).click();
    await expect(record).toHaveCount(2);
  });
}
