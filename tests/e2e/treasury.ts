import { expect, test, type Page, type Locator } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { book } from "../../src/modules/treasury/application/contracts";

export function testApi() {
  return createClient(
    "http://127.0.0.1:54321",
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      db: { schema: "api" },
      auth: { persistSession: false },
    },
  );
}
type Api = ReturnType<typeof testApi>;
async function form(scope: Page | Locator, label: string) {
  const details = scope
    .locator("details")
    .filter({ hasText: "Confirmar " + label.toLowerCase() });
  await details.locator("summary").click();
  return details.locator("form");
}

export async function treasuryFlow(
  admin: Page,
  reader: Page,
  api: Api,
  other: Api,
  destino: string,
) {
  const list = async (client = api) => {
    const { data, error } = await client.rpc("listar_caja", {
      vista: "libro",
      pagina: 0,
    });
    expect(error).toBeNull();
    return book.parse(data);
  };
  const account = admin.getByRole("region", { name: "Caja salón" });
  const base = ["personas.ver", "stock.ver"];
  const grant = async (anteriores: string[], nuevos: string[]) => {
    expect(
      (await api.rpc("actualizar_permisos", { destino, anteriores, nuevos }))
        .error,
    ).toBeNull();
  };
  const read = [...base, "caja.ver"],
    write = [...read, "caja.ajustar"];
  await test.step("Autorización, apertura única y lectura sin ajustes", async () => {
    await reader.goto("/caja");
    await expect(reader.getByRole("main").getByRole("alert")).toContainText(
      "permiso",
    );
    expect((await other.rpc("listar_caja", {})).error?.code).toBe("42501");
    await admin.goto("/personas");
    await admin.getByText("Caja y cheques", { exact: true }).click();
    const create = await form(admin, "Nueva caja");
    await create.getByLabel("Nombre de cuenta").fill("Caja salón");
    await create.getByRole("button").click();
    const opening = await form(account, "Saldo de apertura");
    await opening.getByLabel("Sentido").selectOption("ingreso");
    await opening.getByLabel("Importe en ARS").fill("1000,75");
    await opening.getByLabel("Motivo o comprobante").fill("Arqueo inicial");
    await opening.getByRole("button").click();
    await expect(account.getByText("ARS 1.000,75")).toBeVisible();
    await expect(account.getByText("Saldo de apertura")).toHaveCount(0);
    const { cuentas, hoy, movimientos } = await list();
    expect(movimientos).toHaveLength(1);
    const open = {
      accion: "apertura",
      clave_peticion: randomUUID(),
      datos: {
        cuenta_id: cuentas[0].id,
        fecha: hoy,
        importe: "10.00",
        sentido: "ingreso",
        motivo: "Repetida",
      },
    };
    expect((await api.rpc("operar_caja", open)).error?.message).toBe(
      "apertura_tardia",
    );
    await grant(base, read);
    await reader.reload();
    await expect(
      reader.getByText("ARS 1.000,75", { exact: true }),
    ).toBeVisible();
    await expect(reader.getByText("Revertir movimiento")).toHaveCount(0);
    expect((await other.rpc("operar_caja", open)).error?.code).toBe("42501");
  });
  await test.step("Dos usuarios, una única reversión efectiva", async () => {
    await grant(read, write);
    const { hoy, movimientos } = await list();
    const reverse = (client: Api) =>
      client.rpc("operar_caja", {
        accion: "revertir",
        clave_peticion: randomUUID(),
        datos: { id: movimientos[0].id, fecha: hoy, motivo: "Corrección" },
      });
    const results = await Promise.all([reverse(api), reverse(other)]);
    expect(results.filter((r) => r.error === null)).toHaveLength(1);
    expect(
      results.filter((r) => r.error?.message === "conflicto"),
    ).toHaveLength(1);
    const after = await list(other);
    expect(after.movimientos).toHaveLength(2);
    expect(after.cuentas[0].saldo).toBe("0.00");
    expect(
      after.movimientos.find((m) => m.clase === "reversion")?.reversa_de_id,
    ).toBe(movimientos[0].id);
    await grant(write, base);
    expect((await reverse(other)).error?.code).toBe("42501");
    await admin.reload();
    await expect(account.getByText("ARS 0,00")).toBeVisible();
    await expect(admin.getByText("Revertir movimiento")).toHaveCount(0);
  });
  await test.step("Cartera y depósito sin acreditación", async () => {
    await admin.setViewportSize({ width: 390, height: 844 });
    await admin.getByRole("link", { name: "Cheques", exact: true }).click();
    const receive = await form(admin, "Cheque de tercero");
    await receive.getByLabel("Número de cheque").fill("00-12");
    await receive.getByLabel("Banco").fill("Banco de prueba");
    await receive.getByLabel("Librador").fill("Empresa sintética");
    await receive.getByLabel("Importe en ARS").fill("8500,01");
    await receive.getByLabel("Vencimiento").fill("2099-12-31");
    await receive.getByRole("button").click();
    const check = admin.getByRole("region", { name: "Cheque 0012" });
    await expect(check.getByText("En cartera")).toBeVisible();
    expect((await list()).cuentas[0].saldo).toBe("0.00");
    const deposit = await form(check, "Registrar depósito");
    await deposit.getByLabel("Motivo o comprobante").fill("Boleta 01");
    await deposit.getByRole("button").click();
    await expect(check.getByText("Depositado", { exact: true })).toBeVisible();
    await check.getByText("Historial del cheque").click();
    await expect(check.getByText(/Boleta 01/)).toBeVisible();
    expect((await list()).movimientos).toHaveLength(2);
    await admin.setViewportSize({ width: 1280, height: 720 });
  });
}
