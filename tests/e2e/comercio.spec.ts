import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { localUrl, localContainer } from "./local";
import { testApi } from "./treasury";

test("Anuncio, foto privada, venta con plan y cobro en caja", async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(6000);
  test.skip(
    !process.env.YENSEN_TEST_STACK,
    "Requiere una instancia local temporal",
  );
  expect(process.env.SUPABASE_URL).toBe(localUrl);
  const admin = createClient(localUrl, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const email = randomUUID() + "@example.com",
    password = randomUUID() + "!Aa2";
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  expect(error).toBeNull();
  const uid = data.user!.id;
  execFileSync("docker", [
    "exec",
    localContainer,
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    `do $$declare u uuid:=privado.alta_usuario('${uid}','Comercio de prueba');begin
 insert into privado.usuarios_permisos(usuario_id,permiso_id,otorgado_por) select u,id,u from privado.permisos on conflict do nothing;
 end $$;`,
  ]);
  const api = testApi();
  expect(
    (await api.auth.signInWithPassword({ email, password })).error,
  ).toBeNull();
  const patente = randomUUID().slice(0, 8).toUpperCase();
  const hoy = (await api.rpc("listar_caja", {})).data.hoy;
  const run = async (rpc: string, accion: string, datos: object) => {
    const { data, error } = await api.rpc(rpc, {
      accion,
      clave_peticion: randomUUID(),
      datos,
    });
    expect(error).toBeNull();
    return data;
  };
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
  await page.getByLabel("Importe en ARS").fill("300");
  await page
    .getByRole("combobox", { name: "Cuenta", exact: true })
    .selectOption(caja.id);
  await page.getByLabel("Cuotas mensuales").fill("2");
  await page.getByLabel("Primer vencimiento").fill(hoy);
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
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
        price: 100000,
      },
      mandate: {
        name: "Responsable de prueba",
        phone: "1111111111",
        date: hoy,
        due: "2099-01-01",
        agreedPrice: 100000,
        commissionType: "Porcentaje",
        commission: 10,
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
});
